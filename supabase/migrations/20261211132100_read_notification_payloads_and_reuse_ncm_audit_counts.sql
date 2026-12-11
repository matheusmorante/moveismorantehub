-- Read notification markers from the stored order payload and reuse NCM audit insert counts.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.list_app_notification_summaries(integer)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '37efea336508e8bdcb289349ce5df040' THEN
    RAISE EXCEPTION 'list_app_notification_summaries changed since the plan review';
  END IF;
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.apply_ncm_catalog_sync(uuid)'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'bb02cf741fb3884a505970091adc9a79' THEN
    RAISE EXCEPTION 'apply_ncm_catalog_sync changed since the plan review';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.app_notifications'::pg_catalog.regclass
      AND NOT a.attisdropped AND a.attname IN ('is_test', 'isTest')
  ) THEN
    RAISE EXCEPTION 'Notification test marker columns changed since the plan review';
  END IF;
  IF (SELECT c.relhasrules FROM pg_catalog.pg_class AS c
      WHERE c.oid = 'public.ncm_change_events'::pg_catalog.regclass) IS DISTINCT FROM false
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_trigger AS t
      WHERE t.tgrelid = 'public.ncm_change_events'::pg_catalog.regclass
        AND NOT t.tgisinternal AND t.tgenabled <> 'D'
    ) THEN
    RAISE EXCEPTION 'NCM audit inserts may be rewritten since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.list_app_notification_summaries(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(n) ORDER BY n.created_at DESC,n.id),'[]'::jsonb) FROM (
    SELECT id,order_id,title,message,type,schedule_text,read,created_at FROM public.app_notifications a
    CROSS JOIN LATERAL (
      SELECT a.order_data #> '{}'::text[] AS data
      OFFSET 0
    ) AS payload
    WHERE NOT public.test_artifact_is_test(
      CASE WHEN payload.data->'order_data' IS NULL THEN payload.data
           ELSE pg_catalog.jsonb_build_object('order_data', payload.data) END
    )
    ORDER BY created_at DESC,id LIMIT LEAST(50,GREATEST(1,COALESCE(p_limit,50)))
  ) n;
$function$;

CREATE OR REPLACE FUNCTION public.apply_ncm_catalog_sync(p_sync_run_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_run public.ncm_sync_runs%ROWTYPE;
  v_source_count integer;
  v_added integer;
  v_retired integer;
  v_changed integer;
  v_now timestamptz := now();
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_administrator() THEN
    RAISE EXCEPTION 'Somente administradores podem aplicar a sincronização NCM.';
  END IF;

  SELECT * INTO v_run FROM public.ncm_sync_runs WHERE id = p_sync_run_id FOR UPDATE;
  IF NOT FOUND OR v_run.status <> 'preview' OR v_run.expires_at <= v_now THEN
    RAISE EXCEPTION 'Prévia de sincronização inexistente ou expirada.';
  END IF;

  SELECT count(*) INTO v_source_count FROM public.ncm_sync_staging WHERE sync_run_id = p_sync_run_id;
  IF v_source_count <> v_run.source_valid_count OR v_source_count < 9000 OR v_source_count < (SELECT count(*) FROM public.ncms WHERE active = true) * 0.80 THEN
    RAISE EXCEPTION 'A fonte está incompleta ou diverge da base atual; nenhuma alteração foi aplicada.';
  END IF;

  -- Reuse the rows reported by each audit insert for the sync summary.
  INSERT INTO public.ncm_change_events (sync_run_id, code, event_type, old_data, new_data)
  SELECT p_sync_run_id, s.code, 'inserted', NULL,
    jsonb_build_object('description', s.official_description, 'start_date', s.start_date, 'end_date', s.end_date, 'legal_act', s.legal_act)
  FROM public.ncm_sync_staging s LEFT JOIN public.ncms n ON n.code = s.code
  WHERE s.sync_run_id = p_sync_run_id AND n.code IS NULL;
  GET DIAGNOSTICS v_added = ROW_COUNT;

  INSERT INTO public.ncm_change_events (sync_run_id, code, event_type, old_data, new_data)
  SELECT p_sync_run_id, n.code, 'retired',
    jsonb_build_object('description', n.official_description, 'start_date', n.start_date, 'end_date', n.end_date, 'legal_act', n.legal_act), NULL
  FROM public.ncms n
  WHERE n.active = true
    AND NOT EXISTS (SELECT 1 FROM public.ncm_sync_staging s WHERE s.sync_run_id = p_sync_run_id AND s.code = n.code);
  GET DIAGNOSTICS v_retired = ROW_COUNT;

  INSERT INTO public.ncm_change_events (sync_run_id, code, event_type, old_data, new_data)
  SELECT p_sync_run_id, s.code,
    CASE
      WHEN n.active = false AND COALESCE(s.start_date, '-infinity'::date) <= current_date AND COALESCE(s.end_date, 'infinity'::date) >= current_date THEN 'reactivated'
      WHEN n.official_description IS DISTINCT FROM s.official_description THEN 'description_changed'
      WHEN n.start_date IS DISTINCT FROM s.start_date OR n.end_date IS DISTINCT FROM s.end_date THEN 'validity_changed'
      ELSE 'legal_act_changed'
    END,
    jsonb_build_object('description', n.official_description, 'start_date', n.start_date, 'end_date', n.end_date, 'legal_act', n.legal_act, 'active', n.active),
    jsonb_build_object('description', s.official_description, 'start_date', s.start_date, 'end_date', s.end_date, 'legal_act', s.legal_act,
      'active', COALESCE(s.start_date, '-infinity'::date) <= current_date AND COALESCE(s.end_date, 'infinity'::date) >= current_date)
  FROM public.ncm_sync_staging s JOIN public.ncms n ON n.code = s.code
  WHERE s.sync_run_id = p_sync_run_id
    AND (n.official_description IS DISTINCT FROM s.official_description
      OR n.start_date IS DISTINCT FROM s.start_date
      OR n.end_date IS DISTINCT FROM s.end_date
      OR n.legal_act IS DISTINCT FROM s.legal_act
      OR n.active IS DISTINCT FROM (COALESCE(s.start_date, '-infinity'::date) <= current_date AND COALESCE(s.end_date, 'infinity'::date) >= current_date));
  GET DIAGNOSTICS v_changed = ROW_COUNT;

  UPDATE public.ncms n SET active = false, changed_at = v_now, updated_at = v_now, last_sync_id = p_sync_run_id
  WHERE n.active = true
    AND NOT EXISTS (SELECT 1 FROM public.ncm_sync_staging s WHERE s.sync_run_id = p_sync_run_id AND s.code = n.code);

  INSERT INTO public.ncms (code, official_description, start_date, end_date, legal_act, active, created_at, updated_at, first_seen_at, last_seen_at, changed_at, last_sync_id)
  SELECT s.code, s.official_description, s.start_date, s.end_date, s.legal_act,
    COALESCE(s.start_date, '-infinity'::date) <= current_date AND COALESCE(s.end_date, 'infinity'::date) >= current_date,
    v_now, v_now, v_now, v_now, v_now, p_sync_run_id
  FROM public.ncm_sync_staging s WHERE s.sync_run_id = p_sync_run_id
  ON CONFLICT (code) DO UPDATE SET
    official_description = EXCLUDED.official_description,
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    legal_act = EXCLUDED.legal_act,
    active = EXCLUDED.active,
    updated_at = v_now,
    first_seen_at = COALESCE(public.ncms.first_seen_at, v_now),
    last_seen_at = v_now,
    changed_at = CASE WHEN public.ncms.official_description IS DISTINCT FROM EXCLUDED.official_description
      OR public.ncms.start_date IS DISTINCT FROM EXCLUDED.start_date
      OR public.ncms.end_date IS DISTINCT FROM EXCLUDED.end_date
      OR public.ncms.legal_act IS DISTINCT FROM EXCLUDED.legal_act
      OR public.ncms.active IS DISTINCT FROM EXCLUDED.active THEN v_now ELSE public.ncms.changed_at END,
    last_sync_id = p_sync_run_id;

  UPDATE public.ncm_sync_runs SET status = 'completed', completed_at = v_now,
    inserted_count = v_added, retired_count = v_retired, changed_count = v_changed
  WHERE id = p_sync_run_id;
  DELETE FROM public.ncm_sync_staging WHERE sync_run_id = p_sync_run_id;

  RETURN jsonb_build_object('success', true, 'sync_run_id', p_sync_run_id,
    'source_updated_at', v_run.source_updated_at, 'source_valid_count', v_source_count,
    'inserted_count', v_added, 'retired_count', v_retired, 'changed_count', v_changed);
END;
$function$;

DO $verify$
BEGIN
  IF pg_catalog.jsonb_typeof(public.list_app_notification_summaries(1)) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Unexpected app notification response shape';
  END IF;
END;
$verify$;
