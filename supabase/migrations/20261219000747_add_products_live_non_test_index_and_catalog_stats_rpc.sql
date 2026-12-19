-- SCE-501: Indice parcial para evitar detoasting repetido de technical_specs
-- nos 129+ produtos com JSONB em TOAST durante listagens e contagens nao-teste.
CREATE INDEX IF NOT EXISTS idx_products_live_non_test
  ON public.products (id)
  INCLUDE (status, active, is_draft, item_type)
  WHERE deleted = false
    AND (
      (technical_specs ->> 'is_test' IS NULL OR technical_specs ->> 'is_test' <> 'true')
      AND (technical_specs ->> 'isTest' IS NULL OR technical_specs ->> 'isTest' <> 'true')
      AND ((technical_specs -> 'testArtifact') ->> 'is_test' IS NULL OR (technical_specs -> 'testArtifact') ->> 'is_test' <> 'true')
      AND ((technical_specs -> 'testArtifact') ->> 'isTest' IS NULL OR (technical_specs -> 'testArtifact') ->> 'isTest' <> 'true')
    );

-- SCE-501: RPC SECURITY INVOKER que calcula as estatisticas de variacoes do catalogo
-- diretamente no PostgreSQL (mesma semantica de calculateVariationCatalogStats).
CREATE OR REPLACE FUNCTION public.get_product_catalog_stats(
  p_show_test_products boolean DEFAULT false,
  p_mode text DEFAULT 'standard'
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  WITH filtered_products AS (
    SELECT
      p.id,
      p.status,
      p.active,
      (COALESCE(p.is_draft, false) OR p.status = 'draft') AS is_parent_draft
    FROM public.products p
    WHERE p.deleted = false
      AND (COALESCE(p_mode, 'standard') <> 'composition' OR p.item_type = 'composition')
      AND (
        COALESCE(p_show_test_products, false)
        OR (
          (p.technical_specs ->> 'is_test' IS NULL OR p.technical_specs ->> 'is_test' <> 'true')
          AND (p.technical_specs ->> 'isTest' IS NULL OR p.technical_specs ->> 'isTest' <> 'true')
          AND ((p.technical_specs -> 'testArtifact') ->> 'is_test' IS NULL OR (p.technical_specs -> 'testArtifact') ->> 'is_test' <> 'true')
          AND ((p.technical_specs -> 'testArtifact') ->> 'isTest' IS NULL OR (p.technical_specs -> 'testArtifact') ->> 'isTest' <> 'true')
        )
      )
  ),
  draft_totals AS (
    SELECT pg_catalog.count(*)::integer AS drafts
    FROM filtered_products
    WHERE is_parent_draft
  ),
  variation_totals AS (
    SELECT
      pg_catalog.count(*)::integer AS total,
      pg_catalog.count(*) FILTER (
        WHERE (fp.status = 'published' OR fp.status IS NULL OR fp.status = '')
          AND v.status IS DISTINCT FROM 'hidden'
      )::integer AS published,
      pg_catalog.count(*) FILTER (
        WHERE NOT ((fp.status = 'published' OR fp.status IS NULL OR fp.status = '')
          AND v.status IS DISTINCT FROM 'hidden')
      )::integer AS hidden,
      pg_catalog.count(*) FILTER (
        WHERE fp.active IS DISTINCT FROM false
          AND v.active IS DISTINCT FROM false
      )::integer AS active,
      pg_catalog.count(*) FILTER (
        WHERE NOT (fp.active IS DISTINCT FROM false
          AND v.active IS DISTINCT FROM false)
      )::integer AS disabled
    FROM filtered_products fp
    JOIN public.product_variations v
      ON v.product_id = fp.id
    WHERE NOT fp.is_parent_draft
      AND pg_catalog.btrim(COALESCE(v.sku, '')) ~ '^[0-9]{6}-[0-9]{2}$'
  )
  SELECT pg_catalog.jsonb_build_object(
    'total', vt.total,
    'published', vt.published,
    'hidden', vt.hidden,
    'active', vt.active,
    'disabled', vt.disabled,
    'drafts', dt.drafts
  )
  FROM variation_totals vt
  CROSS JOIN draft_totals dt;
$function$;

REVOKE ALL ON FUNCTION public.get_product_catalog_stats(boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_product_catalog_stats(boolean, text) TO authenticated, service_role;
