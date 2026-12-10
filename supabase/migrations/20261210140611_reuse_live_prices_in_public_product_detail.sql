BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261116174016'
  ) THEN
    RAISE EXCEPTION 'Required reviewed migration 20261116174016 is missing';
  END IF;
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.public_catalog_product_detail_with_campaign_compact(text)'::pg_catalog.regprocedure)
     IS DISTINCT FROM 'fe59ff109f773d2bc19a834a38918c21' THEN
    RAISE EXCEPTION 'public_catalog_product_detail_with_campaign_compact changed since the reviewed definition';
  END IF;
  IF pg_catalog.md5(pg_catalog.pg_get_viewdef('public.active_campaign_prices'::pg_catalog.regclass, true))
     IS DISTINCT FROM 'b2d18007ee5841603f30e410cff5439e' THEN
    RAISE EXCEPTION 'active_campaign_prices changed since the price plan review';
  END IF;
  IF pg_catalog.md5(pg_catalog.pg_get_viewdef('public.catalog_current_prices'::pg_catalog.regclass, true))
     IS DISTINCT FROM '2a149eb82c08d65726dc2874e9dfe04d' THEN
    RAISE EXCEPTION 'catalog_current_prices changed since the price plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail_with_campaign_compact(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
WITH selected_product AS MATERIALIZED (
  SELECT
    p.id,
    p.name,
    p.slug,
    p.description,
    p.code,
    p.status,
    p.is_salvado,
    p.opportunity_id,
    p.width,
    p.depth,
    p.height,
    p.depth_use_length,
    p.technical_specs,
    COALESCE(p.unit_price, p.price, 0)::numeric AS regular_price
  FROM public.products AS p
  WHERE p.slug = p_slug
    AND p.status = 'published'
    AND p.deleted_at IS NULL
    AND (
      NOT EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
      )
      OR EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
          AND v.status = 'published'
      )
    )
  LIMIT 1
),
-- Fetch current prices for this product once, before constructing the response.
current_prices AS MATERIALIZED (
  SELECT prices.variation_id, prices.regular_price, prices.product_price,
         prices.promotion_id, prices.promotion_name, prices.promotion_discount_percent,
         prices.promotion_conditions
  FROM public.catalog_current_prices AS prices
  WHERE prices.product_id = (SELECT p.id FROM selected_product AS p)
)
SELECT jsonb_build_object(
  'id', p.id,
  'name', p.name,
  'slug', p.slug,
  'description', p.description,
  'price', COALESCE(parent_price.regular_price, p.regular_price),
  'promo_price', CASE WHEN parent_price.product_price < parent_price.regular_price
    THEN parent_price.product_price ELSE NULL END,
  'promotion', CASE WHEN parent_price.promotion_id IS NOT NULL THEN jsonb_build_object(
    'id', parent_price.promotion_id,
    'name', parent_price.promotion_name,
    'discount_percent', parent_price.promotion_discount_percent,
    'final_price', NULL,
    'conditions', parent_price.promotion_conditions
  ) ELSE NULL END,
  'code', p.code,
  'status', p.status,
  'is_salvado', p.is_salvado,
  'opportunity_id', p.opportunity_id,
  'width', p.width,
  'depth', p.depth,
  'height', p.height,
  'depth_use_length', p.depth_use_length,
  'technical_specs', p.technical_specs,
  'has_chair_count_category', EXISTS (
    SELECT 1
    FROM public.product_categories AS pc
    JOIN public.categories AS c ON c.id = pc.category_id
    WHERE pc.product_id = p.id
      AND c.type = 'category'
      AND c.name = 'Conjunto Mesa e Cadeiras'
  ),
  'product_images', COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_main', i.is_main)
      ORDER BY i.is_main DESC NULLS LAST, i.created_at, i.id
    )
    FROM public.product_images AS i
    WHERE i.product_id = p.id
  ), '[]'::jsonb),
  'opportunities', (
    SELECT jsonb_build_object(
      'id', o.id,
      'name', o.name,
      'slug', o.slug,
      'badge_color', o.badge_color,
      'border_color', o.border_color,
      'border_style', o.border_style,
      'badge_animation', o.badge_animation,
      'title_color', o.title_color
    )
    FROM public.opportunities AS o
    WHERE o.id = p.opportunity_id
  ),
  'product_variations', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', v.id,
      'name', v.name,
      'attributes', v.attributes,
      'image_url', v.image_url,
      'price', COALESCE(variation_price.regular_price, v.price::numeric),
      'promo_price', CASE WHEN variation_price.product_price < variation_price.regular_price
        THEN variation_price.product_price ELSE NULL END,
      'promotion', CASE WHEN variation_price.promotion_id IS NOT NULL THEN jsonb_build_object(
        'id', variation_price.promotion_id,
        'name', variation_price.promotion_name,
        'discount_percent', variation_price.promotion_discount_percent,
        'final_price', NULL,
        'conditions', variation_price.promotion_conditions
      ) ELSE NULL END,
      'description', v.description,
      'width', v.width,
      'depth', v.depth,
      'height', v.height,
      'use_parent_name', v.use_parent_name,
      'use_parent_price', v.use_parent_price,
      'use_parent_promo_price', v.use_parent_promo_price,
      'use_parent_description', v.use_parent_description,
      'use_parent_dimensions', v.use_parent_dimensions,
      'status', v.status
    ) ORDER BY v.created_at, v.id)
    FROM public.product_variations AS v
    LEFT JOIN current_prices AS variation_price ON variation_price.variation_id = v.id
    WHERE v.product_id = p.id
      AND v.status = 'published'
  ), '[]'::jsonb)
)
FROM selected_product AS p
LEFT JOIN current_prices AS parent_price ON parent_price.variation_id IS NULL;
$function$;

COMMIT;
