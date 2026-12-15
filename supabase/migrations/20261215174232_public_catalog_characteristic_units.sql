BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version = '20261215172324'
      AND name = 'restore_public_catalog_opportunity_notice'
  ) OR (SELECT pg_catalog.md5(pg_catalog.replace(prosrc, E'\r\n', E'\n'))
        FROM pg_catalog.pg_proc
        WHERE oid = 'public.public_catalog_product_detail_with_campaign_compact(text)'::pg_catalog.regprocedure)
       IS DISTINCT FROM '4ebb38de23ac4b089251cfbf4bc8d979' THEN
    RAISE EXCEPTION 'Public catalog detail function changed since the unit projection was reviewed';
  END IF;

  IF pg_catalog.to_regprocedure('public.public_catalog_product_characteristic_units(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'Public catalog characteristic unit function already exists';
  END IF;
END;
$preflight$;

-- The attribute catalog is private. Return only the units of values already
-- present in the public detail of the requested published product.
CREATE FUNCTION public.public_catalog_product_characteristic_units(p_product_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH visible_product AS MATERIALIZED (
    SELECT p.technical_specs -> 'technicalValues' AS technical_values
    FROM public.products AS p
    WHERE p.id = p_product_id
      AND p.status = 'published'
      AND p.deleted_at IS NULL
      AND (
        NOT EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id)
        OR EXISTS (
          SELECT 1 FROM public.product_variations AS v
          WHERE v.product_id = p.id AND v.status = 'published'
        )
      )
  ),
  product_fields AS (
    SELECT field.name,
      pg_catalog.translate(pg_catalog.lower(pg_catalog.btrim(field.name)),
        'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') AS normalized_name
    FROM visible_product AS p
    CROSS JOIN LATERAL pg_catalog.jsonb_object_keys(
      CASE WHEN pg_catalog.jsonb_typeof(p.technical_values) = 'object'
        THEN p.technical_values ELSE '{}'::jsonb END
    ) AS field(name)
  ),
  attribute_units AS MATERIALIZED (
    SELECT a.id, a.unit, a.active,
      pg_catalog.translate(pg_catalog.lower(pg_catalog.btrim(a.name)),
        'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') AS normalized_name
    FROM public.attributes AS a
    WHERE NULLIF(pg_catalog.btrim(a.unit), '') IS NOT NULL
  ),
  resolved_units AS (
    SELECT field.name, matched.unit
    FROM product_fields AS field
    CROSS JOIN LATERAL (
      SELECT attribute.unit
      FROM attribute_units AS attribute
      WHERE attribute.normalized_name = field.normalized_name
        OR attribute.normalized_name = CASE
          WHEN field.normalized_name IN ('espessura do tampo', 'espessura do tampo (mm)')
            THEN 'espessura do tampo da mesa'
          WHEN field.normalized_name = 'largura da mesa' THEN 'largura do tampo da mesa'
          WHEN field.normalized_name = 'profundidade da mesa' THEN 'profundidade do tampo da mesa'
          WHEN field.normalized_name = 'peso suportado por prateleiras'
            THEN 'peso suportado por prateleira'
          WHEN field.normalized_name = 'peso suportado por cadeiras'
            THEN 'peso suportado por cadeira'
          ELSE field.normalized_name
        END
      ORDER BY (attribute.normalized_name = field.normalized_name) DESC,
        attribute.active DESC NULLS LAST, attribute.id
      LIMIT 1
    ) AS matched
  )
  SELECT COALESCE(pg_catalog.jsonb_object_agg(name, unit), '{}'::jsonb)
  FROM resolved_units;
$function$;

REVOKE ALL ON FUNCTION public.public_catalog_product_characteristic_units(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.public_catalog_product_characteristic_units(uuid)
  TO anon, authenticated, service_role;

DO $projection$
DECLARE
  original_field constant text := $field$'technical_specs', p.technical_specs,$field$;
  original_definition text := pg_catalog.pg_get_functiondef(
    'public.public_catalog_product_detail_with_campaign_compact(text)'::pg_catalog.regprocedure
  );
BEGIN
  IF (pg_catalog.length(original_definition) - pg_catalog.length(
    pg_catalog.replace(original_definition, original_field, '')
  )) <> pg_catalog.length(original_field) THEN
    RAISE EXCEPTION 'Expected exactly one technical specification projection';
  END IF;

  EXECUTE pg_catalog.replace(
    original_definition,
    original_field,
    original_field || E'\n  ' ||
      $field$'characteristic_units', public.public_catalog_product_characteristic_units(p.id),$field$
  );
END;
$projection$;

COMMIT;
