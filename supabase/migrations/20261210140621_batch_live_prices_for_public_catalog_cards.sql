BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261116172736'
  ) THEN
    RAISE EXCEPTION 'Required reviewed migration 20261116172736 is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261125135452'
  ) THEN
    RAISE EXCEPTION 'Required reviewed migration 20261125135452 is missing';
  END IF;
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.catalog_product_card_page_compact(text,uuid[],uuid[],text,numeric,numeric,integer,integer,text)'::pg_catalog.regprocedure)
     IS DISTINCT FROM '7b66c58a34854459e1fd5dfd0ac74902' THEN
    RAISE EXCEPTION 'catalog_product_card_page_compact changed since the reviewed definition';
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

CREATE OR REPLACE FUNCTION public.catalog_product_card_page_compact(p_search text DEFAULT ''::text, p_category_ids uuid[] DEFAULT NULL::uuid[], p_environment_category_ids uuid[] DEFAULT NULL::uuid[], p_type text DEFAULT 'all'::text, p_min_price numeric DEFAULT 0, p_max_price numeric DEFAULT 10000, p_page integer DEFAULT 1, p_page_size integer DEFAULT 15, p_sort_by text DEFAULT 'newest'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
DECLARE
  ids uuid[]; total bigint; cards jsonb;
  page_size integer := least(greatest(coalesce(p_page_size,15),1),30);
BEGIN
  IF nullif(btrim(p_search),'') IS NOT NULL THEN
    SELECT array_agg(s.product_id ORDER BY s.ordinality), coalesce(max(s.total_count),0)
    INTO ids,total
    FROM public.search_catalog_product_page(p_search,p_category_ids,p_environment_category_ids,
      p_type,p_min_price,p_max_price,p_page,page_size,'newest') WITH ORDINALITY s;
    IF ids IS NULL AND coalesce(p_page,1)>1 THEN
      SELECT coalesce(max(s.total_count),0) INTO total FROM public.search_catalog_product_page(
        p_search,p_category_ids,p_environment_category_ids,p_type,p_min_price,p_max_price,1,1,'newest') s;
    END IF;
  ELSE
    WITH candidates AS (
      SELECT p.id, p.name, p.created_at, p.updated_at, p.promo_price
      FROM public.products AS p
      WHERE p.status='published' AND p.deleted_at IS NULL
        AND (NOT EXISTS(SELECT 1 FROM public.product_variations v WHERE v.product_id=p.id)
          OR EXISTS(SELECT 1 FROM public.product_variations v WHERE v.product_id=p.id AND v.status='published'))
        AND (coalesce(cardinality(p_category_ids),0)=0 OR EXISTS(SELECT 1 FROM public.product_categories c WHERE c.product_id=p.id AND c.category_id=ANY(p_category_ids)))
        AND (coalesce(cardinality(p_environment_category_ids),0)=0 OR EXISTS(SELECT 1 FROM public.product_categories c WHERE c.product_id=p.id AND c.category_id=ANY(p_environment_category_ids)))
        AND (coalesce(p_type,'all')='all' OR (p_type='salvados' AND p.opportunity_id = '9d8bedae-b366-4f8c-ac49-74b85b882bde'::uuid)
          OR p_type='promotion'
          OR (p_type NOT IN ('salvados','promotion') AND p.opportunity_id::text=p_type))
    ), eligible AS (
      -- Rank by the minimum across all prices, even when only some meet the range.
      SELECT p.id, p.name, p.created_at, p.updated_at,
             min(prices.effective_price) AS effective_price
      FROM candidates AS p
      JOIN public.catalog_current_prices AS prices ON prices.product_id = p.id
      GROUP BY p.id, p.name, p.created_at, p.updated_at, p.promo_price
      HAVING bool_or(prices.effective_price BETWEEN coalesce(p_min_price,0) AND coalesce(p_max_price,10000))
         AND (p_type IS DISTINCT FROM 'promotion' OR p.promo_price IS NOT NULL
           OR bool_or(prices.promotion_id IS NOT NULL))
    ), ordered AS (
      SELECT e.*,row_number() OVER(ORDER BY
        CASE WHEN p_sort_by='price-asc' THEN effective_price END ASC NULLS LAST,
        CASE WHEN p_sort_by='price-desc' THEN effective_price END DESC NULLS LAST,
        CASE WHEN p_sort_by='title-asc' THEN name END ASC NULLS LAST,
        coalesce(updated_at,created_at) DESC NULLS LAST,created_at DESC,id) position
      FROM eligible e
    )
    SELECT array_agg(id ORDER BY position) FILTER(WHERE position>(greatest(coalesce(p_page,1),1)-1)::bigint*page_size AND position<=greatest(coalesce(p_page,1),1)::bigint*page_size),count(*)
    INTO ids,total FROM ordered;
  END IF;

  -- Read prices once for the selected page. The scalar lookups below retain the
  -- same single-row cardinality for each product or variation.
  WITH page_prices AS MATERIALIZED (
    SELECT price.product_id, price.variation_id, price.effective_price, price AS price_row
    FROM public.catalog_current_prices AS price
    WHERE price.product_id = ANY(ids)
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'slug',p.slug,'code',p.code,
    'price',coalesce((parent_price.price_row).regular_price,p.unit_price,p.price),
    'promo_price',CASE WHEN (parent_price.price_row).product_price < (parent_price.price_row).regular_price
      THEN (parent_price.price_row).product_price END,
    'promotion',CASE WHEN (parent_price.price_row).promotion_id IS NOT NULL THEN jsonb_build_object(
      'id',(parent_price.price_row).promotion_id,
      'name',(parent_price.price_row).promotion_name,
      'discount_percent',(parent_price.price_row).promotion_discount_percent,
      'final_price',NULL,'conditions',(parent_price.price_row).promotion_conditions
    ) END,
    'status',p.status,'is_salvado',p.is_salvado,'opportunity_id',p.opportunity_id,
    'product_images',coalesce((SELECT jsonb_agg(jsonb_build_object('image_url',i.image_url,'is_main',i.is_main)) FROM
      (SELECT image_url,is_main FROM public.product_images WHERE product_id=p.id ORDER BY is_main DESC NULLS LAST,created_at,id LIMIT 1) i),'[]'::jsonb),
    'product_variations',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',v.id,'name',v.name,'sku',v.sku,
      'price',(variation_price.price_row).regular_price,
      'promo_price',CASE WHEN (variation_price.price_row).product_price < (variation_price.price_row).regular_price
        THEN (variation_price.price_row).product_price END,
      'promotion',CASE WHEN (variation_price.price_row).promotion_id IS NOT NULL THEN jsonb_build_object(
        'id',(variation_price.price_row).promotion_id,
        'name',(variation_price.price_row).promotion_name,
        'discount_percent',(variation_price.price_row).promotion_discount_percent,
        'final_price',NULL,'conditions',(variation_price.price_row).promotion_conditions
      ) END,
      'image_url',split_part(v.image_url,',',1),'attributes',v.attributes,'use_parent_name',v.use_parent_name,
      'use_parent_price',v.use_parent_price,'use_parent_promo_price',v.use_parent_promo_price,'status',v.status
    ) ORDER BY v.created_at,v.id)
      FROM public.product_variations AS v
      CROSS JOIN LATERAL (
        SELECT (SELECT price.price_row FROM page_prices AS price
          WHERE price.product_id = p.id AND price.variation_id = v.id) AS price_row
        WHERE EXISTS (
          SELECT 1 FROM page_prices AS price
          WHERE price.product_id = p.id AND price.variation_id = v.id
            AND price.effective_price BETWEEN coalesce(p_min_price,0) AND coalesce(p_max_price,10000)
        )
        OFFSET 0
      ) AS variation_price
      WHERE v.product_id=p.id AND v.status='published'
    ),'[]'::jsonb),
    'opportunities',(SELECT jsonb_build_object('name',o.name,'slug',o.slug,'badge_color',o.badge_color,'border_color',o.border_color,'border_style',o.border_style,'badge_animation',o.badge_animation,'title_color',o.title_color) FROM public.opportunities o WHERE o.id=p.opportunity_id)
  ) ORDER BY array_position(ids,p.id)),'[]'::jsonb) INTO cards
  FROM public.products AS p
  CROSS JOIN LATERAL (
    SELECT (SELECT price.price_row FROM page_prices AS price
      WHERE price.product_id = p.id AND price.variation_id IS NULL) AS price_row
    OFFSET 0
  ) AS parent_price
  WHERE p.id=ANY(ids) AND p.status='published' AND p.deleted_at IS NULL;
  RETURN jsonb_build_object('products',cards,'total',total);
END;
$function$;

COMMIT;
