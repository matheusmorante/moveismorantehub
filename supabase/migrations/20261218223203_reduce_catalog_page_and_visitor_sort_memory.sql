-- Reduce working memory in the storefront and the 30-day catalog dashboard.
-- No policy or privilege changes. The dashboard also recognizes the exact
-- initplan spelling of the existing product_analytics read policy.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '12s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.catalog_product_card_page_compact(text,uuid[],uuid[],text,numeric,numeric,integer,integer,text)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = 'bb4d5b7af1c9cdb103558ee83c3d70da'
      AND NOT p.prosecdef AND p.provolatile = 's' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND p.proacl::text = '{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'
  ) THEN
    RAISE EXCEPTION 'catalog_product_card_page_compact changed since review';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.get_dashboard_digital_catalog_metrics()'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = 'd153244bf2bce5caa634edff2cff507d'
      AND p.prosecdef AND p.provolatile = 's' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND p.proacl::text = '{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'
  ) THEN
    RAISE EXCEPTION 'get_dashboard_digital_catalog_metrics changed since review';
  END IF;

  IF (SELECT pg_catalog.count(*) FROM pg_catalog.pg_index AS i
      JOIN pg_catalog.pg_attribute AS a ON a.attrelid = i.indrelid AND a.attname = 'id'
      WHERE i.indrelid IN ('public.products'::regclass, 'public.product_variations'::regclass)
        AND i.indisprimary AND i.indisvalid AND i.indnkeyatts = 1
        AND i.indkey[0] = a.attnum AND a.attnotnull) <> 2
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename = 'product_analytics'
        AND policyname = 'Permitir leitura para administradores autenticados'
        AND cmd = 'SELECT' AND permissive = 'PERMISSIVE' AND roles = ARRAY['public']::name[]
        AND qual = '(( SELECT auth.role() AS role) = ''authenticated''::text)'
    ) THEN
    RAISE EXCEPTION 'Catalog keys or analytics read policy changed since review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.catalog_product_card_page_compact(p_search text DEFAULT ''::text, p_category_ids uuid[] DEFAULT NULL::uuid[], p_environment_category_ids uuid[] DEFAULT NULL::uuid[], p_type text DEFAULT 'all'::text, p_min_price numeric DEFAULT 0, p_max_price numeric DEFAULT 10000, p_page integer DEFAULT 1, p_page_size integer DEFAULT 15, p_sort_by text DEFAULT 'newest'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
DECLARE
  ids uuid[];
  total bigint;
  cards jsonb;
  page_size integer := least(greatest(coalesce(p_page_size, 15), 1), 30);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_min_price numeric := coalesce(p_min_price, 0);
  v_max_price numeric := coalesce(p_max_price, 10000);
BEGIN
  IF nullif(pg_catalog.btrim(p_search), '') IS NOT NULL THEN
    SELECT pg_catalog.array_agg(s.product_id ORDER BY s.ordinality), coalesce(pg_catalog.max(s.total_count), 0)
    INTO ids, total
    FROM public.search_catalog_product_page(
      p_search, p_category_ids, p_environment_category_ids,
      p_type, p_min_price, p_max_price, p_page, page_size, 'newest'
    ) WITH ORDINALITY AS s;

    IF ids IS NULL AND v_page > 1 THEN
      SELECT coalesce(pg_catalog.max(s.total_count), 0) INTO total
      FROM public.search_catalog_product_page(
        p_search, p_category_ids, p_environment_category_ids,
        p_type, p_min_price, p_max_price, 1, 1, 'newest'
      ) AS s;
    END IF;
  ELSE
    WITH active_promos AS MATERIALIZED (
      SELECT promotion.id AS promotion_id
      FROM public.promotions AS promotion
      WHERE promotion.status = 'scheduled'
        AND promotion.starts_on IS NOT NULL
        AND promotion.ends_on IS NOT NULL
        AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
        AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
    ),
    -- Keep only the keys needed for this page order and its exact total.
    eligible AS MATERIALIZED (
      SELECT
        p.id,
        p.created_at,
        coalesce(p.updated_at, p.created_at) AS freshness,
        CASE WHEN p_sort_by = 'title-asc' THEN p.name END AS sort_title,
        CASE WHEN p_sort_by IN ('price-asc', 'price-desc') THEN pg_catalog.min(vp.effective_price) END AS sort_price
      FROM public.products AS p
      -- Filter after the join. A hidden child must not produce a parent-only card.
      LEFT JOIN public.product_variations AS v ON v.product_id = p.id
      CROSS JOIN LATERAL (
        SELECT
          CASE
            WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
            ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
          END AS regular_price,
          CASE
            WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
            ELSE p.promo_price
          END AS raw_promo_price
      ) AS vraw
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price
          THEN vraw.raw_promo_price
          ELSE vraw.regular_price
        END AS effective_price
      ) AS vp
      WHERE p.status = 'published'
        AND p.deleted_at IS NULL
        AND (
          coalesce(pg_catalog.cardinality(p_category_ids), 0) = 0
          OR EXISTS (
            SELECT 1 FROM public.product_categories AS c
            WHERE c.product_id = p.id AND c.category_id = ANY(p_category_ids)
          )
        )
        AND (
          coalesce(pg_catalog.cardinality(p_environment_category_ids), 0) = 0
          OR EXISTS (
            SELECT 1 FROM public.product_categories AS c
            WHERE c.product_id = p.id AND c.category_id = ANY(p_environment_category_ids)
          )
        )
        AND (
          coalesce(p_type, 'all') = 'all'
          OR (p_type = 'salvados' AND p.opportunity_id = '9d8bedae-b366-4f8c-ac49-74b85b882bde'::uuid)
          OR p_type = 'promotion'
          OR (p_type NOT IN ('salvados', 'promotion') AND p.opportunity_id::text = p_type)
        )
        AND (v.id IS NULL OR v.status = 'published')
      GROUP BY p.id
      HAVING pg_catalog.bool_or(vp.effective_price BETWEEN v_min_price AND v_max_price)
        AND (p_type IS DISTINCT FROM 'promotion' OR p.promo_price IS NOT NULL OR pg_catalog.bool_or(
          p.active IS TRUE
          AND p.deleted IS NOT TRUE
          AND p.is_draft IS NOT TRUE
          AND p.item_type IS DISTINCT FROM 'service'
          AND p.item_type IS DISTINCT FROM 'composition'
          AND p.is_combo IS NOT TRUE
          AND (v.id IS NULL OR (v.active IS TRUE AND v.merged_to_variation_id IS NULL))
          AND EXISTS (
            SELECT 1
            FROM active_promos AS promo
            JOIN public.promotion_items AS item ON item.promotion_id = promo.promotion_id
            WHERE item.product_id = p.id
              AND item.variation_id IS NOT DISTINCT FROM v.id
          )
        ))
    )
    SELECT ARRAY(
      SELECT e.id
      FROM eligible AS e
      ORDER BY
        CASE WHEN p_sort_by = 'price-asc' THEN e.sort_price END ASC NULLS LAST,
        CASE WHEN p_sort_by = 'price-desc' THEN e.sort_price END DESC NULLS LAST,
        e.sort_title ASC NULLS LAST,
        e.freshness DESC NULLS LAST,
        e.created_at DESC,
        e.id
      LIMIT page_size OFFSET (v_page - 1)::bigint * page_size
    ), count(*)
    INTO ids, total
    FROM eligible;
  END IF;

  IF COALESCE(pg_catalog.cardinality(ids), 0) = 0 THEN
    RETURN pg_catalog.jsonb_build_object('products', '[]'::jsonb, 'total', COALESCE(total, 0));
  END IF;

  WITH page_promos AS MATERIALIZED (
    SELECT
      item.product_id,
      item.variation_id,
      promotion.id AS promotion_id,
      promotion.name AS promotion_name,
      promotion.conditions AS promotion_conditions,
      COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent
    FROM public.promotions AS promotion
    JOIN public.promotion_items AS item
      ON item.promotion_id = promotion.id
     AND item.product_id = ANY(ids)
    WHERE promotion.status = 'scheduled'
      AND promotion.starts_on IS NOT NULL
      AND promotion.ends_on IS NOT NULL
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
  ),
  page_products AS (
    SELECT
      p.id, p.name, p.slug, p.code, p.unit_price, p.price, p.promo_price,
      p.status, p.is_salvado, p.opportunity_id,
      (
        p.active IS TRUE
        AND p.deleted IS NOT TRUE
        AND p.deleted_at IS NULL
        AND p.is_draft IS NOT TRUE
        AND p.item_type IS DISTINCT FROM 'service'
        AND p.item_type IS DISTINCT FROM 'composition'
        AND p.is_combo IS NOT TRUE
      ) AS campaign_eligible,
      EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id) AS has_any_variation
    FROM public.products AS p
    WHERE p.id = ANY(ids)
      AND p.status = 'published'
      AND p.deleted_at IS NULL
  )
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'slug', p.slug,
    'code', p.code,
    'price', COALESCE(pp.regular_price, p.unit_price, p.price),
    'promo_price', CASE WHEN pp.product_price < pp.regular_price THEN pp.product_price END,
    'promotion', CASE WHEN pp.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
      'id', pp.promotion_id,
      'name', pp.promotion_name,
      'discount_percent', pp.promotion_discount_percent,
      'final_price', NULL,
      'conditions', pp.promotion_conditions
    ) END,
    'status', p.status,
    'is_salvado', p.is_salvado,
    'opportunity_id', p.opportunity_id,
    'product_images', coalesce((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('image_url', i.image_url, 'is_main', i.is_main))
      FROM (
        SELECT image_url, is_main
        FROM public.product_images
        WHERE product_id = p.id
        ORDER BY is_main DESC NULLS LAST, created_at, id
        LIMIT 1
      ) AS i
    ), '[]'::jsonb),
    'product_variations', coalesce((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', v.id,
        'name', v.name,
        'sku', v.sku,
        'price', CASE WHEN v_in_range THEN vp.regular_price END,
        'promo_price', CASE WHEN v_in_range AND vp.product_price < vp.regular_price THEN vp.product_price END,
        'promotion', CASE WHEN v_in_range AND promo.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
          'id', promo.promotion_id,
          'name', promo.promotion_name,
          'discount_percent', promo.promotion_discount_percent,
          'final_price', NULL,
          'conditions', promo.promotion_conditions
        ) END,
        'image_url', pg_catalog.split_part(v.image_url, ',', 1),
        'attributes', v.attributes,
        'use_parent_name', v.use_parent_name,
        'use_parent_price', v.use_parent_price,
        'use_parent_promo_price', v.use_parent_promo_price,
        'status', v.status
      ) ORDER BY v.created_at, v.id)
      FROM public.product_variations AS v
      CROSS JOIN LATERAL (
        SELECT
          CASE
            WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
            ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
          END AS regular_price,
          CASE
            WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
            ELSE p.promo_price
          END AS raw_promo_price
      ) AS vraw
      CROSS JOIN LATERAL (
        SELECT
          vraw.regular_price,
          CASE
            WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price THEN vraw.raw_promo_price
            ELSE vraw.regular_price
          END AS product_price
      ) AS vp
      CROSS JOIN LATERAL (
        SELECT vp.product_price BETWEEN v_min_price AND v_max_price AS v_in_range
      ) AS vr
      LEFT JOIN page_promos AS promo
        ON promo.product_id = p.id
       AND promo.variation_id = v.id
       AND p.campaign_eligible
       AND v.active IS TRUE
       AND v.merged_to_variation_id IS NULL
      WHERE v.product_id = p.id
        AND v.status = 'published'
    ), '[]'::jsonb),
    'opportunities', (
      SELECT pg_catalog.jsonb_build_object(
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
    )
  ) ORDER BY pg_catalog.array_position(ids, p.id)), '[]'::jsonb)
  INTO cards
  FROM page_products AS p
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(p.unit_price, p.price, 0::numeric) AS regular_price,
      CASE
        WHEN p.promo_price > 0 AND p.promo_price < COALESCE(p.unit_price, p.price, 0::numeric)
        THEN p.promo_price
        ELSE COALESCE(p.unit_price, p.price, 0::numeric)
      END AS product_price,
      promo.promotion_id,
      promo.promotion_name,
      promo.promotion_discount_percent,
      promo.promotion_conditions
    FROM (SELECT 1) AS dummy
    LEFT JOIN page_promos AS promo
      ON promo.product_id = p.id
     AND promo.variation_id IS NULL
     AND p.campaign_eligible
    WHERE NOT p.has_any_variation
  ) AS pp ON true;

  RETURN pg_catalog.jsonb_build_object('products', cards, 'total', COALESCE(total, 0));
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_dashboard_digital_catalog_metrics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_allowed boolean; v_result jsonb;
BEGIN
  SELECT CASE WHEN COALESCE(pg_catalog.cardinality(p.roles), 0) > 0
    THEN p.roles && ARRAY['administrator', 'manager']::text[]
    ELSE p.role IN ('administrator', 'manager') END INTO v_allowed
  FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid IN ('public.products'::pg_catalog.regclass, 'public.product_variations'::pg_catalog.regclass,
      'public.categories'::pg_catalog.regclass, 'public.product_analytics'::pg_catalog.regclass)
      AND NOT a.attisdropped
      AND a.attname IN ('company_id', 'tenant_id', 'organization_id', 'establishment_id', 'unit_id')
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename IN ('products', 'product_variations', 'categories', 'product_analytics')
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'RESTRICTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'products' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'product_variations' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'categories' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'product_analytics' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE'
      AND ('authenticated' = ANY(p.roles) OR 'public' = ANY(p.roles))
      AND (
        p.qual = 'true' OR p.qual = '(auth.role() = ''authenticated''::text)'
        -- The installed policy evaluates the same request role once per statement.
        OR (p.cmd = 'SELECT' AND p.roles = ARRAY['public']::name[]
          AND p.policyname = 'Permitir leitura para administradores autenticados'
          AND p.qual = '(( SELECT auth.role() AS role) = ''authenticated''::text)')
      )
  ) THEN
    RAISE EXCEPTION 'Escopo do catálogo mudou; revisar isolamento do Dashboard' USING ERRCODE = '55000';
  END IF;

  WITH today AS (
    SELECT pg_catalog.timezone('UTC', pg_catalog.now())::date AS utc_today
  ), test_products AS (
    SELECT p.id
    FROM public.products p
    WHERE COALESCE(pg_catalog.lower(p.technical_specs ->> 'is_test'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs ->> 'isTest'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs #>> '{testArtifact,is_test}'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs #>> '{testArtifact,isTest}'), 'false') = 'true'
      OR COALESCE(p.observations, '') ~* '(HMLNFTEST|NFE_HML_MATRIX_2026_10)'
      OR COALESCE(p.code, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
      OR COALESCE(p.name, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
  ), eligible_products AS (
    SELECT p.id, p.name, p.slug, p.status
    FROM public.products p
    WHERE p.deleted_at IS NULL AND NOT COALESCE(p.deleted, false)
      AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = p.id)
      AND NOT EXISTS (
        SELECT 1 FROM public.product_variations v
        WHERE v.product_id = p.id AND (
          COALESCE(pg_catalog.lower(v.attributes ->> 'is_test'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes ->> 'isTest'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes #>> '{testArtifact,is_test}'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes #>> '{testArtifact,isTest}'), 'false') = 'true'
          OR COALESCE(v.sku, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
          OR COALESCE(v.name, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
        )
      )
  ), catalog_items AS (
    SELECT CASE WHEN v.product_id IS NULL THEN p.status ELSE v.status END AS status
    FROM eligible_products p
    LEFT JOIN public.product_variations v ON v.product_id = p.id
  ), catalog_counts AS (
    SELECT
      COUNT(*) AS products,
      COUNT(*) FILTER (WHERE status = 'published') AS published,
      COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'published') AS draft
    FROM catalog_items
  ), historical_totals AS (
    SELECT COUNT(*) AS views, COUNT(DISTINCT a.visitor_id) AS unique_product_viewers
    FROM public.product_analytics a
    WHERE a.event_type = 'product_view' AND a.product_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = a.product_id)
  ), recent_events AS MATERIALIZED (
    SELECT a.product_id, a.visitor_id, (a.created_at AT TIME ZONE 'UTC')::date AS event_day,
      a.event_type = 'catalog_visit' AS is_visit, a.event_type = 'product_view' AS is_view,
      a.event_type = 'product_click' AS is_click
    FROM public.product_analytics a
    CROSS JOIN today d
    WHERE a.created_at >= ((d.utc_today - 29)::timestamp AT TIME ZONE 'UTC')
      AND a.created_at < ((d.utc_today + 1)::timestamp AT TIME ZONE 'UTC')
      AND ((a.event_type = 'catalog_visit' AND a.product_id IS NULL)
        OR (a.event_type IN ('product_view', 'product_click') AND a.product_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = a.product_id)))
  ), daily_counts AS (
    SELECT a.event_day,
      COUNT(*) FILTER (WHERE a.is_visit) AS catalog_visits,
      COUNT(*) FILTER (WHERE a.is_view) AS product_views,
      COUNT(*) FILTER (WHERE a.is_click) AS product_clicks
    FROM recent_events a
    GROUP BY a.event_day
  ), daily_series AS (
    SELECT g.event_day::date AS event_day,
      COALESCE(d.catalog_visits, 0) AS catalog_visits,
      COALESCE(d.product_views, 0) AS product_views,
      COALESCE(d.product_clicks, 0) AS product_clicks
    FROM today t
    CROSS JOIN LATERAL pg_catalog.generate_series(
      (t.utc_today - 29)::timestamp,
      t.utc_today::timestamp,
      INTERVAL '1 day'
    ) AS g(event_day)
    LEFT JOIN daily_counts d ON d.event_day = g.event_day::date
  ), recent_totals AS (
    -- Only visitor IDs need a distinct sort. Each event belongs to one UTC day.
    SELECT
      COALESCE(SUM(d.catalog_visits), 0)::bigint AS catalog_visits_30d,
      (SELECT COUNT(DISTINCT a.visitor_id) FROM recent_events a) AS unique_visitors_30d,
      COALESCE(SUM(d.product_views), 0)::bigint AS product_views_30d,
      COALESCE(SUM(d.product_clicks), 0)::bigint AS product_clicks_30d,
      COALESCE(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'date', pg_catalog.to_char(d.event_day, 'YYYY-MM-DD'),
          'catalogVisits', d.catalog_visits,
          'productViews', d.product_views,
          'productClicks', d.product_clicks
        ) ORDER BY d.event_day
      ), '[]'::jsonb) AS daily
    FROM daily_series d
  ), product_rankings AS (
    SELECT a.product_id,
      COUNT(*) FILTER (WHERE a.is_view) AS views,
      COUNT(*) FILTER (WHERE a.is_click) AS clicks
    FROM recent_events a
    WHERE a.product_id IS NOT NULL
    GROUP BY a.product_id
  ), published_product_rankings AS (
    SELECT r.product_id, p.name, p.slug, r.views, r.clicks
    FROM product_rankings r
    JOIN eligible_products p ON p.id = r.product_id AND p.status = 'published'
  )
  SELECT pg_catalog.jsonb_build_object(
    'products', catalog_counts.products,
    'published', catalog_counts.published,
    'draft', catalog_counts.draft,
    'categories', (SELECT COUNT(*) FROM public.categories),
    'views', historical_totals.views,
    'uniqueVisitors', historical_totals.unique_product_viewers,
    'catalogVisits30Days', recent_totals.catalog_visits_30d,
    'uniqueVisitors30Days', recent_totals.unique_visitors_30d,
    'productViews30Days', recent_totals.product_views_30d,
    'productClicks30Days', recent_totals.product_clicks_30d,
    'daily', recent_totals.daily,
    'topViewedProducts', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', r.product_id, 'name', r.name, 'slug', r.slug, 'count', r.views)
        ORDER BY r.views DESC, r.name ASC
      )
      FROM (
        SELECT p.product_id, p.name, p.slug, p.views
        FROM published_product_rankings p
        WHERE p.views > 0
        ORDER BY p.views DESC, p.name ASC
        LIMIT 5
      ) r
    ), '[]'::jsonb),
    'topClickedProducts', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', r.product_id, 'name', r.name, 'slug', r.slug, 'count', r.clicks)
        ORDER BY r.clicks DESC, r.name ASC
      )
      FROM (
        SELECT p.product_id, p.name, p.slug, p.clicks
        FROM published_product_rankings p
        WHERE p.clicks > 0
        ORDER BY p.clicks DESC, p.name ASC
        LIMIT 5
      ) r
    ), '[]'::jsonb)
  ) INTO v_result
  FROM historical_totals
  CROSS JOIN recent_totals
  CROSS JOIN catalog_counts;
  RETURN v_result;
END;
$function$;
