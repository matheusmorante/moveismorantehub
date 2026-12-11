-- Read each homologation format only after its required marker is present.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.is_nfe_hml_test_order(text,text,boolean,jsonb)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '04fd50f1b9da0375514d9fc01911a54a'
     OR (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
         WHERE p.oid = 'public.is_nfe_hml_technical_order(text,text,boolean,jsonb)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '4c93a07387d4b92eabbb63fed6fb69c9' THEN
    RAISE EXCEPTION 'The homologation order predicates changed since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.is_nfe_hml_test_order(p_id text, p_status text, p_deleted boolean, p_data jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT COALESCE(
    CASE
      -- HML_TECHNICAL_V1 requires a deleted draft.
      WHEN p_status = 'draft' AND p_deleted IS TRUE
        THEN public.is_nfe_hml_technical_order(p_id, p_status, p_deleted, p_data)
      ELSE false
    END
    OR CASE
      WHEN p_data->>'is_test' = 'true' THEN
        p_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND pg_catalog.lower(COALESCE(p_data->>'orderType', '')) IN ('sale', 'return')
        AND p_data->>'test_environment' = 'homologation'
        AND NULLIF(pg_catalog.btrim(p_data->>'testRunId'), '') ~*
          '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ELSE false
    END,
    false
  );
$function$;
