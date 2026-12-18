-- Daily runs only. Compare all five official fields and today's validity
-- before skipping the staged copy. Keep per-code observation timestamps.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF pg_catalog.to_regproc('public.confirm_unchanged_ncm_sync') IS NOT NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.apply_ncm_catalog_sync(uuid)'::pg_catalog.regprocedure
        AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '91aa8017b8827f6871a6a84fbec39b83'
        AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint AS c
      WHERE c.conrelid = 'public.ncms'::regclass AND c.contype = 'p'
        AND c.convalidated AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (code)'
    )
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_trigger AS t
      WHERE t.tgrelid IN ('public.ncms'::regclass, 'public.ncm_sync_runs'::regclass)
        AND NOT t.tgisinternal
    )
    OR NOT pg_catalog.has_table_privilege('service_role', 'public.ncms', 'UPDATE')
    OR NOT pg_catalog.has_table_privilege('service_role', 'public.ncm_sync_runs', 'UPDATE')
  THEN
    RAISE EXCEPTION 'Review NCM catalog synchronization and permissions before installing';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.confirm_unchanged_ncm_sync(p_sync_run_id uuid, p_source_sha256 text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
SET lock_timeout = '1s'
AS $function$
DECLARE
  v_run public.ncm_sync_runs%ROWTYPE;
  v_now timestamptz := pg_catalog.now();
  v_total integer;
  v_current boolean;
  v_fingerprint text;
  v_updated integer;
  v_fallback constant jsonb := '{"unchanged":false}'::jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Acesso restrito à sincronização agendada.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_run FROM public.ncm_sync_runs WHERE id = p_sync_run_id FOR UPDATE;
  IF NOT FOUND OR v_run.status <> 'preview' OR v_run.expires_at <= v_now
     OR v_run.requested_by IS NOT NULL OR v_run.source_valid_count < 9000
     OR v_run.source_valid_count > v_run.source_total_count
     OR COALESCE(p_source_sha256, '') !~ '^[0-9a-f]{64}$'
     OR EXISTS (SELECT 1 FROM public.ncm_sync_staging WHERE sync_run_id = p_sync_run_id)
  THEN
    RETURN v_fallback;
  END IF;

  -- Do not wait behind a catalog writer. Ordinary reads can continue.
  -- Only this RPC holds the lock, never the download or a second request.
  LOCK TABLE public.ncms IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  -- Ordered JSON arrays, one per 8-digit code, LF between rows, no final LF.
  -- to_json(date) uses ISO dates. A null remains distinct from an empty string.
  SELECT count(*),
    bool_and(n.active IS NOT DISTINCT FROM (
      COALESCE(n.start_date, '-infinity'::date) <= current_date
      AND COALESCE(n.end_date, 'infinity'::date) >= current_date
    )),
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.string_agg(
      '[' || pg_catalog.to_json(n.code)::text || ',' || pg_catalog.to_json(n.official_description)::text || ',' ||
      COALESCE(pg_catalog.to_json(n.start_date)::text, 'null') || ',' ||
      COALESCE(pg_catalog.to_json(n.end_date)::text, 'null') || ',' ||
      COALESCE(pg_catalog.to_json(n.legal_act)::text, 'null') || ']', E'\n' ORDER BY n.code
    ), 'UTF8')), 'hex')
  INTO v_total, v_current, v_fingerprint
  FROM public.ncms AS n;

  -- Equality to the full catalog also implies >= 80% of the active rows.
  IF v_total <> v_run.source_valid_count OR v_current IS NOT TRUE
     OR v_fingerprint IS DISTINCT FROM p_source_sha256 THEN
    RETURN v_fallback;
  END IF;

  UPDATE public.ncms AS n
  SET first_seen_at = COALESCE(n.first_seen_at, v_now), last_seen_at = v_now,
      updated_at = v_now, last_sync_id = p_sync_run_id
  WHERE n.active IS NOT DISTINCT FROM (
    COALESCE(n.start_date, '-infinity'::date) <= current_date
    AND COALESCE(n.end_date, 'infinity'::date) >= current_date
  );
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> v_total THEN
    RAISE EXCEPTION 'A conferência do catálogo NCM ficou incompleta.';
  END IF;

  UPDATE public.ncm_sync_runs
  SET status = 'completed', completed_at = v_now, inserted_count = 0,
      retired_count = 0, changed_count = 0
  WHERE id = p_sync_run_id AND status = 'preview';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi possível concluir a sincronização NCM.';
  END IF;

  RETURN pg_catalog.jsonb_build_object('success', true, 'sync_run_id', p_sync_run_id,
    'source_updated_at', v_run.source_updated_at, 'source_valid_count', v_total,
    'inserted_count', 0, 'retired_count', 0, 'changed_count', 0);
EXCEPTION WHEN lock_not_available THEN
  -- PL/pgSQL rolls back this entire block before returning the staged path.
  RETURN v_fallback;
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_unchanged_ncm_sync(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_unchanged_ncm_sync(uuid, text) TO service_role;
