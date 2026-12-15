BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE OR REPLACE FUNCTION public.notification_product_summaries(
  p_conditions text[] DEFAULT ARRAY['novo'::text]
)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH active_products AS NOT MATERIALIZED (
    SELECT p.id, p.description, p.stock, p.min_stock, p.unit, p.active, p.deleted,
      p.has_variations, p.item_type, p.condition, p.notification_config, p.technical_specs,
      p.deleted IS NOT TRUE AND COALESCE(NULLIF(p.item_type, ''), 'product') = 'product'
        AND COALESCE(NULLIF(p.condition, ''), 'novo') = ANY(COALESCE(p_conditions, ARRAY['novo']))
        AND p.notification_config->'enabled' IS DISTINCT FROM 'false'::jsonb AS stock_alerts_enabled,
      matches.product_id IS NOT NULL AS has_unnotified_match
    FROM public.products AS p
    LEFT JOIN (
      SELECT DISTINCT m.product_id
      FROM public.desire_matches AS m
      WHERE m.notified IS FALSE
    ) AS matches ON matches.product_id = p.id
    WHERE p.active IS TRUE AND p.deleted_at IS NULL
  ), candidates AS MATERIALIZED (
    SELECT p.id, p.description, p.stock, p.min_stock, p.unit, p.active, p.deleted,
      p.has_variations, p.item_type, p.condition, p.notification_config,
      p.has_unnotified_match, alerts.has_stock_alert
    FROM active_products AS p
    CROSS JOIN LATERAL (
      SELECT
        p.stock_alerts_enabled AND p.has_variations IS TRUE
          AND p.notification_config->'notifyZeroStock' IS DISTINCT FROM 'false'::jsonb
          AND EXISTS (
            SELECT 1
            FROM public.product_variations AS v
            WHERE v.product_id = p.id
              AND (v.stock = 0 OR v.stock IS NULL)
          ) AS has_zero_variation_alert,
        p.stock_alerts_enabled AND p.has_variations IS NOT TRUE AND (
          (p.notification_config->'notifyZeroStock' IS DISTINCT FROM 'false'::jsonb AND COALESCE(p.stock, 0) = 0)
          OR (p.notification_config->'notifyMinStock' IS DISTINCT FROM 'false'::jsonb
            AND p.min_stock > 0 AND p.stock > 0 AND p.stock <= p.min_stock)
        ) AS has_stock_alert
    ) AS alerts
    WHERE (p.has_unnotified_match OR alerts.has_stock_alert OR alerts.has_zero_variation_alert)
      AND (
        pg_catalog.jsonb_typeof(p.technical_specs -> 'testArtifact') IS DISTINCT FROM 'object'
        OR NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object(
          'technical_specs', pg_catalog.jsonb_build_object('testArtifact', p.technical_specs -> 'testArtifact')
        ))
      )
  ), zero_stock_by_product AS (
    SELECT v.product_id, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', v.id, 'name', v.name, 'stock', v.stock
    ) ORDER BY v.id) AS zero_stock
    FROM public.product_variations AS v
    WHERE (v.stock = 0 OR v.stock IS NULL)
      AND v.product_id = ANY(ARRAY(
        SELECT p.id FROM candidates AS p
      ))
    GROUP BY v.product_id
  )
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', p.id, 'description', p.description, 'stock', p.stock, 'min_stock', p.min_stock, 'unit', p.unit,
    'active', p.active, 'deleted', p.deleted, 'has_variations', p.has_variations, 'item_type', p.item_type,
    'condition', p.condition, 'notification_config', p.notification_config,
    'variations', COALESCE(v.zero_stock, '[]'::jsonb)
  ) ORDER BY p.id), '[]'::jsonb)
  FROM candidates AS p
  LEFT JOIN zero_stock_by_product AS v ON v.product_id = p.id
  WHERE p.has_unnotified_match OR p.has_stock_alert OR v.zero_stock IS NOT NULL;
$function$;

COMMIT;
