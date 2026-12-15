BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version = '20261215174232'
      AND name = 'public_catalog_characteristic_units'
  ) OR (SELECT pg_catalog.md5(pg_catalog.replace(prosrc, E'\r\n', E'\n'))
        FROM pg_catalog.pg_proc
        WHERE oid = 'public.public_catalog_product_detail_with_campaign_compact(text)'::pg_catalog.regprocedure)
       IS DISTINCT FROM 'ff704915724e7260007c770c198d5299' THEN
    RAISE EXCEPTION 'Public catalog detail function changed since the payload review';
  END IF;

  IF pg_catalog.to_regprocedure('public.public_catalog_product_detail_page_compact(text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Compact catalog page function already exists';
  END IF;
END;
$preflight$;

-- The product page already receives published variations separately. Its
-- consumers do not read the internal variationDetails copy on the parent.
CREATE FUNCTION public.public_catalog_product_detail_page_compact(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  WITH detail AS MATERIALIZED (
    SELECT public.public_catalog_product_detail_with_campaign_compact(p_slug) AS payload
  )
  SELECT CASE
    WHEN pg_catalog.jsonb_typeof(payload -> 'technical_specs') = 'object'
      AND (payload -> 'technical_specs') ? 'variationDetails'
    THEN pg_catalog.jsonb_set(
      payload,
      '{technical_specs}',
      (payload -> 'technical_specs') - 'variationDetails',
      false
    )
    ELSE payload
  END
  FROM detail;
$function$;

REVOKE ALL ON FUNCTION public.public_catalog_product_detail_page_compact(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.public_catalog_product_detail_page_compact(text)
  TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.public_catalog_product_detail_page_compact(text) IS
  'Public product page payload using current product detail and omitting the unused nested variationDetails copy.';

COMMIT;
