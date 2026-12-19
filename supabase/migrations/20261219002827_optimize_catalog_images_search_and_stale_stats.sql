-- SCE-509: Covering index for LIMIT 1 main image lookup in catalog_product_card_page_compact
CREATE INDEX IF NOT EXISTS idx_product_images_main_cover
  ON public.product_images (product_id, is_main DESC NULLS LAST, created_at, id)
  INCLUDE (image_url);

-- SCE-511: Autovacuum tuning on tables with elevated dead tuples / null autovacuum stats
ALTER TABLE public.product_images SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.dashboard_sales_order_facts SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.inbound_invoices SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.inbound_invoice_items SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

-- Refresh planner statistics on stale tables (last_autoanalyze IS NULL or badly skewed)
ANALYZE public.product_images;
ANALYZE public.dashboard_sales_order_facts;
ANALYZE public.inbound_invoices;
ANALYZE public.inbound_invoice_items;
ANALYZE public.profiles;
ANALYZE public.opportunities;
ANALYZE public.purchases;
ANALYZE public.compositions;
ANALYZE public.composition_variations;
ANALYZE public.catalog_identity_repair_log;
ANALYZE public.catalog_variation_repair_map;
ANALYZE public.product_code_sanitation_log;

-- SCE-510: Fix row-count estimate on search_catalog_shallow (was defaulting to ROWS 1000)
ALTER FUNCTION public.search_catalog_shallow(text, integer) ROWS 20;

-- SCE-510: Avoid planning/expanding public.active_campaign_prices view on every call
-- and keep exact active_campaign_prices semantics when scheduled promotions are active.
CREATE OR REPLACE FUNCTION public.search_catalog_with_campaign_prices(p_query text, p_limit integer DEFAULT 15)
 RETURNS TABLE(
   key text,
   entity_type text,
   product_id uuid,
   variation_id uuid,
   composition_id uuid,
   composition_variation_id uuid,
   parent_name text,
   variation_name text,
   display_name text,
   code text,
   sku text,
   category text,
   unit_price numeric,
   cost_price numeric,
   match_score integer,
   product_item_type text,
   product_is_combo boolean,
   product_promo_price numeric,
   final_unit_price numeric,
   promotion_id uuid,
   promotion_name text,
   promotion_discount_percent numeric,
   promotion_discount_amount numeric
 )
 LANGUAGE plpgsql
 STABLE
 ROWS 15
 SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 15), 1), 15);
  v_has_active_promos boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.promotions AS promotion
    WHERE promotion.status = 'scheduled'
      AND promotion.starts_on IS NOT NULL
      AND promotion.ends_on IS NOT NULL
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
  )
  INTO v_has_active_promos;

  IF NOT v_has_active_promos THEN
    RETURN QUERY
    SELECT
      result.key, result.entity_type, result.product_id, result.variation_id,
      result.composition_id, result.composition_variation_id, result.parent_name,
      result.variation_name, result.display_name, result.code, result.sku, result.category,
      COALESCE(base.regular_price, result.unit_price) AS unit_price,
      result.cost_price, result.match_score,
      product.item_type AS product_item_type,
      COALESCE(product.is_combo, false) AS product_is_combo,
      CASE WHEN base.product_price < base.regular_price THEN base.product_price ELSE NULL END AS product_promo_price,
      COALESCE(base.product_price, result.unit_price) AS final_unit_price,
      NULL::uuid AS promotion_id,
      NULL::text AS promotion_name,
      NULL::numeric AS promotion_discount_percent,
      NULL::numeric AS promotion_discount_amount
    FROM public.search_catalog_shallow(p_query, v_limit) AS result
    LEFT JOIN public.products AS product ON product.id = result.product_id
    LEFT JOIN public.product_variations AS variation ON variation.id = result.variation_id
    LEFT JOIN LATERAL (
      SELECT
        CASE
          WHEN variation.id IS NOT NULL AND variation.use_parent_price IS FALSE
            THEN COALESCE(variation.price, product.unit_price, product.price, result.unit_price)
          ELSE COALESCE(product.unit_price, product.price, variation.price, result.unit_price)
        END::numeric AS regular_price,
        CASE
          WHEN variation.id IS NOT NULL AND variation.use_parent_promo_price IS FALSE
            THEN COALESCE(variation.promo_price, product.promo_price)
          ELSE product.promo_price
        END::numeric AS raw_promo_price
    ) AS source_price ON true
    LEFT JOIN LATERAL (
      SELECT source_price.regular_price,
        CASE WHEN source_price.raw_promo_price > 0 AND source_price.raw_promo_price < source_price.regular_price
          THEN source_price.raw_promo_price ELSE source_price.regular_price END::numeric AS product_price
    ) AS base ON true;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    result.key, result.entity_type, result.product_id, result.variation_id,
    result.composition_id, result.composition_variation_id, result.parent_name,
    result.variation_name, result.display_name, result.code, result.sku, result.category,
    COALESCE(base.regular_price, result.unit_price) AS unit_price,
    result.cost_price, result.match_score,
    product.item_type AS product_item_type,
    COALESCE(product.is_combo, false) AS product_is_combo,
    CASE WHEN base.product_price < base.regular_price THEN base.product_price ELSE NULL END AS product_promo_price,
    COALESCE(base.product_price, result.unit_price) AS final_unit_price,
    promo.promotion_id, promo.promotion_name, promo.promotion_discount_percent,
    promo.promotion_discount_amount
  FROM public.search_catalog_shallow(p_query, v_limit) AS result
  LEFT JOIN public.products AS product ON product.id = result.product_id
  LEFT JOIN public.product_variations AS variation ON variation.id = result.variation_id
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN variation.id IS NOT NULL AND variation.use_parent_price IS FALSE
          THEN COALESCE(variation.price, product.unit_price, product.price, result.unit_price)
        ELSE COALESCE(product.unit_price, product.price, variation.price, result.unit_price)
      END::numeric AS regular_price,
      CASE
        WHEN variation.id IS NOT NULL AND variation.use_parent_promo_price IS FALSE
          THEN COALESCE(variation.promo_price, product.promo_price)
        ELSE product.promo_price
      END::numeric AS raw_promo_price
  ) AS source_price ON true
  LEFT JOIN LATERAL (
    SELECT source_price.regular_price,
      CASE WHEN source_price.raw_promo_price > 0 AND source_price.raw_promo_price < source_price.regular_price
        THEN source_price.raw_promo_price ELSE source_price.regular_price END::numeric AS product_price
  ) AS base ON true
  LEFT JOIN LATERAL (
    SELECT
      promotion.id AS promotion_id,
      promotion.name AS promotion_name,
      COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent,
      pg_catalog.round(
        promo_prices.product_price * COALESCE(promotion.general_discount_percent, item.discount_percent) / 100::numeric,
        2
      ) AS promotion_discount_amount
    FROM public.promotion_items AS item
    JOIN public.promotions AS promotion ON promotion.id = item.promotion_id
    CROSS JOIN LATERAL (
      SELECT
        CASE
          WHEN variation.id IS NOT NULL AND variation.use_parent_price IS FALSE
            THEN COALESCE(variation.price, product.unit_price, product.price, 0::numeric)
          ELSE COALESCE(product.unit_price, product.price, variation.price, 0::numeric)
        END AS regular_price,
        CASE
          WHEN variation.id IS NOT NULL AND variation.use_parent_promo_price IS FALSE
            THEN COALESCE(variation.promo_price, product.promo_price)
          ELSE product.promo_price
        END AS raw_promo_price
    ) AS promo_raw
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN COALESCE(promo_raw.raw_promo_price, 0::numeric) > 0::numeric AND promo_raw.raw_promo_price < promo_raw.regular_price
          THEN promo_raw.raw_promo_price
        ELSE promo_raw.regular_price
      END AS product_price
    ) AS promo_prices
    WHERE result.product_id IS NOT NULL
      AND item.product_id = result.product_id
      AND item.variation_id IS NOT DISTINCT FROM result.variation_id
      AND promotion.status = 'scheduled'
      AND promotion.starts_on IS NOT NULL
      AND promotion.ends_on IS NOT NULL
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
      AND product.active IS TRUE
      AND product.deleted IS NOT TRUE
      AND product.deleted_at IS NULL
      AND product.is_draft IS NOT TRUE
      AND product.item_type IS DISTINCT FROM 'service'
      AND product.item_type IS DISTINCT FROM 'composition'
      AND product.is_combo IS NOT TRUE
      AND (
        variation.id IS NULL
        OR (variation.product_id = item.product_id AND variation.active IS TRUE AND variation.merged_to_variation_id IS NULL)
      )
  ) AS promo ON true;
END;
$function$;
