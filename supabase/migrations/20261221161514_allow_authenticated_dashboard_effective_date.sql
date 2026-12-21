SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
DECLARE
  v_function_oid oid;
BEGIN
  SELECT p.oid
  INTO v_function_oid
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = 'public.dashboard_order_effective_at(jsonb,timestamptz)'::pg_catalog.regprocedure
    AND p.prokind = 'f'
    AND p.provolatile = 'i'
    AND NOT p.prosecdef
    AND p.proconfig = ARRAY['search_path=""']::text[]
    AND pg_catalog.md5(p.prosrc) = '6aca6e06af3d1cb92996a983e680e81a'
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
    AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');

  IF v_function_oid IS NULL THEN
    RAISE EXCEPTION 'Recheck dashboard_order_effective_at definition and permissions';
  END IF;
END;
$preflight$;

GRANT EXECUTE ON FUNCTION public.dashboard_order_effective_at(jsonb, timestamptz)
  TO authenticated;

DO $verification$
BEGIN
  IF NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.dashboard_order_effective_at(jsonb,timestamptz)'::pg_catalog.regprocedure,
    'EXECUTE'
  ) OR pg_catalog.has_function_privilege(
    'anon',
    'public.dashboard_order_effective_at(jsonb,timestamptz)'::pg_catalog.regprocedure,
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Unexpected dashboard_order_effective_at permissions after grant';
  END IF;
END;
$verification$;
