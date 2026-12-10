-- Filter stock alert candidates before opening product test metadata.
-- Reuse the dashboard's existing exclusion set and count catalog items in one pass.
DO $guard$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.notification_product_summaries(text[])'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'faae8fab9c01f9ddc5d5ee0fc9e801e7' THEN
    RAISE EXCEPTION 'notification_product_summaries changed since the query plan review';
  END IF;

  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.get_dashboard_digital_catalog_metrics()'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'b85d21e0354aea8d656e13774f594c7f' THEN
    RAISE EXCEPTION 'get_dashboard_digital_catalog_metrics changed since the query plan review';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.notification_product_summaries(p_conditions text[] DEFAULT ARRAY['novo'::text])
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
          AND p.notification_config->'notifyZeroStock' IS DISTINCT FROM 'false'::jsonb AS needs_variation_check,
        p.stock_alerts_enabled AND p.has_variations IS NOT TRUE AND (
          (p.notification_config->'notifyZeroStock' IS DISTINCT FROM 'false'::jsonb AND COALESCE(p.stock, 0) = 0)
          OR (p.notification_config->'notifyMinStock' IS DISTINCT FROM 'false'::jsonb
            AND p.min_stock > 0 AND p.stock > 0 AND p.stock <= p.min_stock)
        ) AS has_stock_alert
    ) AS alerts
    WHERE CASE
      WHEN p.has_unnotified_match OR alerts.has_stock_alert OR alerts.needs_variation_check THEN
        CASE
          WHEN pg_catalog.jsonb_typeof(p.technical_specs -> 'testArtifact') = 'object' THEN
            NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object(
              'technical_specs', pg_catalog.jsonb_build_object('testArtifact', p.technical_specs -> 'testArtifact')
            ))
          ELSE true
        END
      ELSE false
    END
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
      AND (p.qual = 'true' OR p.qual = '(auth.role() = ''authenticated''::text)')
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
    SELECT a.product_id, a.visitor_id, a.event_type, a.created_at
    FROM public.product_analytics a
    CROSS JOIN today d
    WHERE a.created_at >= ((d.utc_today - 29)::timestamp AT TIME ZONE 'UTC')
      AND a.created_at < ((d.utc_today + 1)::timestamp AT TIME ZONE 'UTC')
      AND ((a.event_type = 'catalog_visit' AND a.product_id IS NULL)
        OR (a.event_type IN ('product_view', 'product_click') AND a.product_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = a.product_id)))
  ), recent_totals AS (
    SELECT
      COUNT(*) FILTER (WHERE a.event_type = 'catalog_visit') AS catalog_visits_30d,
      COUNT(DISTINCT a.visitor_id) AS unique_visitors_30d,
      COUNT(*) FILTER (WHERE a.event_type = 'product_view') AS product_views_30d,
      COUNT(*) FILTER (WHERE a.event_type = 'product_click') AS product_clicks_30d
    FROM recent_events a
  ), daily_counts AS (
    SELECT (a.created_at AT TIME ZONE 'UTC')::date AS event_day,
      COUNT(*) FILTER (WHERE a.event_type = 'catalog_visit') AS catalog_visits,
      COUNT(*) FILTER (WHERE a.event_type = 'product_view') AS product_views,
      COUNT(*) FILTER (WHERE a.event_type = 'product_click') AS product_clicks
    FROM recent_events a
    GROUP BY (a.created_at AT TIME ZONE 'UTC')::date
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
  ), product_rankings AS (
    SELECT a.product_id,
      COUNT(*) FILTER (WHERE a.event_type = 'product_view') AS views,
      COUNT(*) FILTER (WHERE a.event_type = 'product_click') AS clicks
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
    'daily', (
      SELECT COALESCE(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'date', pg_catalog.to_char(d.event_day, 'YYYY-MM-DD'),
          'catalogVisits', d.catalog_visits,
          'productViews', d.product_views,
          'productClicks', d.product_clicks
        ) ORDER BY d.event_day
      ), '[]'::jsonb)
      FROM daily_series d
    ),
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
