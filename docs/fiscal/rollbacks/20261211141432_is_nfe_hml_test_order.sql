-- Definition recorded before migration 20261211141432.
CREATE OR REPLACE FUNCTION public.is_nfe_hml_test_order(p_id text, p_status text, p_deleted boolean, p_data jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    public.is_nfe_hml_technical_order(p_id, p_status, p_deleted, p_data)
    OR (
      p_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND lower(COALESCE(p_data->>'orderType', '')) IN ('sale', 'return')
      AND p_data->>'is_test' = 'true'
      AND p_data->>'test_environment' = 'homologation'
      AND NULLIF(btrim(p_data->>'testRunId'), '') ~*
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ),
    false
  );
$function$;
