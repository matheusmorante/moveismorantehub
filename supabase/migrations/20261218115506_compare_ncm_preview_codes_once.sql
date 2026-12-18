-- Compare the staged NCM catalog only once. The two primary keys identify
-- additions, retirements and changed matches without carrying descriptions.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.preview_ncm_catalog_sync(uuid)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = 'c48de156ae0479272e95d765bef94cb1'
      AND p.prosecdef AND p.provolatile = 'v' AND NOT p.proisstrict AND NOT p.proretset
      AND p.proconfig = ARRAY['search_path=public']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.ncms'::pg_catalog.regclass AND c.contype = 'p'
      AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (code)'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.ncm_sync_staging'::pg_catalog.regclass AND c.contype = 'p'
      AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (sync_run_id, code)'
  ) THEN
    RAISE EXCEPTION 'Recheck NCM preview definition, permissions and catalog keys';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.preview_ncm_catalog_sync(p_sync_run_id uuid)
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
  v_affected_products integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_administrator() THEN
    RAISE EXCEPTION 'Somente administradores podem sincronizar a tabela NCM.';
  END IF;

  SELECT * INTO v_run FROM public.ncm_sync_runs WHERE id = p_sync_run_id FOR UPDATE;
  IF NOT FOUND OR v_run.status <> 'preview' OR v_run.expires_at <= now() THEN
    RAISE EXCEPTION 'Prévia de sincronização inexistente ou expirada.';
  END IF;

  SELECT count(*) INTO v_source_count
  FROM public.ncm_sync_staging WHERE sync_run_id = p_sync_run_id;
  IF v_source_count <> v_run.source_valid_count OR v_source_count < 9000 THEN
    RAISE EXCEPTION 'A amostra não passou pela validação de integridade.';
  END IF;

  -- Both code columns are non-null keys. Keep only the two keys of
  -- differences so product matching shares the exact same retirements.
  WITH differences AS MATERIALIZED (
    SELECT n.code AS catalog_code, s.code AS source_code
    FROM public.ncms n
    FULL JOIN (
      SELECT code, official_description, start_date, end_date, legal_act
      FROM public.ncm_sync_staging
      WHERE sync_run_id = p_sync_run_id
    ) s ON s.code = n.code
    WHERE n.code IS NULL
      OR (s.code IS NULL AND n.active = true)
      OR (s.code IS NOT NULL AND (n.official_description IS DISTINCT FROM s.official_description
        OR n.start_date IS DISTINCT FROM s.start_date
        OR n.end_date IS DISTINCT FROM s.end_date
        OR n.legal_act IS DISTINCT FROM s.legal_act
        OR n.active IS DISTINCT FROM (COALESCE(s.start_date, '-infinity'::date) <= current_date AND COALESCE(s.end_date, 'infinity'::date) >= current_date)))
  )
  SELECT count(*) FILTER (WHERE catalog_code IS NULL),
    count(*) FILTER (WHERE source_code IS NULL),
    count(*) FILTER (WHERE catalog_code IS NOT NULL AND source_code IS NOT NULL),
    CASE WHEN count(*) FILTER (WHERE source_code IS NULL) = 0 THEN 0 ELSE (
      SELECT count(DISTINCT p.id)
      FROM differences d
      JOIN public.products p
        ON regexp_replace(COALESCE(p.fiscal->>'ncm', ''), '[^0-9]', '', 'g') = d.catalog_code
      WHERE d.source_code IS NULL AND COALESCE(p.deleted, false) = false
    ) END
  INTO v_added, v_retired, v_changed, v_affected_products
  FROM differences;

  RETURN jsonb_build_object(
    'sync_run_id', p_sync_run_id,
    'source_updated_at', v_run.source_updated_at,
    'source_total_count', v_run.source_total_count,
    'source_valid_count', v_source_count,
    'inserted_count', v_added,
    'retired_count', v_retired,
    'changed_count', v_changed,
    'affected_products_count', v_affected_products,
    'expires_at', v_run.expires_at
  );
END;
$function$;
