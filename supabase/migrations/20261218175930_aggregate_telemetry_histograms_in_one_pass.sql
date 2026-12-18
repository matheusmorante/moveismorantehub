-- The two validated histogram formats have 10 and 13 fixed keys.
-- Aggregate only populated bins in the same scan as the request counters.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.get_aggregated_telemetry_v4(timestamptz)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = 'a2c9d630f72392924b456760389fe7b4'
      AND NOT p.prosecdef AND p.provolatile = 's' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""', 'plan_cache_mode=force_custom_plan']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) OR 4 <> (
    SELECT count(*) FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid IN ('public.supabase_telemetry'::regclass, 'public.supabase_product_preview_telemetry'::regclass)
      AND c.convalidated AND (c.conname, pg_catalog.md5(pg_catalog.pg_get_constraintdef(c.oid))) IN (
        ('supabase_product_preview_telemetry_histogram_check', 'ea2f4c99d6c3d2653991438670667457'),
        ('supabase_telemetry_interaction_dimensions_check', '84b59f44858b221fb5eeea57c3b532df'),
        ('supabase_telemetry_interaction_histogram_check', '7fa31362279867b519fa9ab3349ba83f'),
        ('supabase_telemetry_metric_kind_check', '6f5686646a22c537f27a3586cc064fdf')
      )
  ) THEN
    RAISE EXCEPTION 'Review telemetry permissions, histogram keys and metric kinds before installing';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.get_aggregated_telemetry_v4(p_start_date timestamp with time zone)
 RETURNS TABLE(metric_kind text, module text, screen text, action text, table_name text, operation_type text, execution_count bigint, total_duration_ms bigint, rows_returned bigint, unknown_rows_count bigint, response_bytes numeric, measured_response_count bigint, app_version text, network_class text, result text, duration_buckets jsonb, viewport_class text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
BEGIN
  RETURN QUERY
  WITH raw AS NOT MATERIALIZED (
    SELECT
      st.metric_kind,
      COALESCE(st.module, 'Global') AS module,
      COALESCE(st.screen, 'N/A') AS screen,
      COALESCE(st.action, 'N/A') AS action,
      st.table_name,
      st.operation_type,
      st.execution_count,
      st.total_duration_ms,
      st.rows_returned,
      COALESCE(st.unknown_rows_count, st.execution_count) AS unknown_rows_count,
      COALESCE(st.response_bytes, 0) AS response_bytes,
      COALESCE(st.measured_response_count, 0) AS measured_response_count,
      st.app_version,
      st.network_class,
      st.result,
      st.duration_buckets,
      NULL::text AS viewport_class
    FROM public.supabase_telemetry AS st
    WHERE st.recorded_at >= p_start_date

    UNION ALL

    SELECT
      'product_interaction_timing'::text,
      pt.module,
      pt.screen,
      pt.action,
      pt.table_name,
      pt.operation_type,
      pt.execution_count,
      pt.total_duration_ms,
      0,
      0,
      0::bigint,
      0,
      pt.app_version,
      pt.network_class,
      pt.result,
      pt.duration_buckets,
      pt.viewport_class
    FROM public.supabase_product_preview_telemetry AS pt
    WHERE pt.recorded_at >= p_start_date
  ), grouped AS (
    SELECT
      raw.metric_kind, raw.module, raw.screen, raw.action, raw.table_name,
      raw.operation_type,
      SUM(raw.execution_count)::bigint AS execution_count,
      SUM(raw.total_duration_ms)::bigint AS total_duration_ms,
      SUM(raw.rows_returned)::bigint AS rows_returned,
      SUM(raw.unknown_rows_count)::bigint AS unknown_rows_count,
      SUM(raw.response_bytes)::numeric AS response_bytes,
      SUM(raw.measured_response_count)::bigint AS measured_response_count,
      raw.app_version, raw.network_class, raw.result, raw.viewport_class,
      CASE
        WHEN count(raw.duration_buckets) = 0 THEN NULL
        WHEN raw.metric_kind = 'product_interaction_timing' THEN pg_catalog.jsonb_build_object(
          'b_0_50_ms', SUM((raw.duration_buckets->>'b_0_50_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_51_100_ms', SUM((raw.duration_buckets->>'b_51_100_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_101_200_ms', SUM((raw.duration_buckets->>'b_101_200_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_201_250_ms', SUM((raw.duration_buckets->>'b_201_250_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_251_500_ms', SUM((raw.duration_buckets->>'b_251_500_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_501_1000_ms', SUM((raw.duration_buckets->>'b_501_1000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_1001_2000_ms', SUM((raw.duration_buckets->>'b_1001_2000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_2001_2500_ms', SUM((raw.duration_buckets->>'b_2001_2500_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_2501_4000_ms', SUM((raw.duration_buckets->>'b_2501_4000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_4001_5000_ms', SUM((raw.duration_buckets->>'b_4001_5000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_5001_10000_ms', SUM((raw.duration_buckets->>'b_5001_10000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_10001_30000_ms', SUM((raw.duration_buckets->>'b_10001_30000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_gt_30000_ms', SUM((raw.duration_buckets->>'b_gt_30000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint
        )
        ELSE pg_catalog.jsonb_build_object(
          'b_0_50_ms', SUM((raw.duration_buckets->>'b_0_50_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_51_100_ms', SUM((raw.duration_buckets->>'b_51_100_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_101_250_ms', SUM((raw.duration_buckets->>'b_101_250_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_251_500_ms', SUM((raw.duration_buckets->>'b_251_500_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_501_1000_ms', SUM((raw.duration_buckets->>'b_501_1000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_1001_2000_ms', SUM((raw.duration_buckets->>'b_1001_2000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_2001_5000_ms', SUM((raw.duration_buckets->>'b_2001_5000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_5001_10000_ms', SUM((raw.duration_buckets->>'b_5001_10000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_10001_30000_ms', SUM((raw.duration_buckets->>'b_10001_30000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint,
          'b_gt_30000_ms', SUM((raw.duration_buckets->>'b_gt_30000_ms')::bigint) FILTER (WHERE raw.duration_buckets IS NOT NULL)::bigint
        )
      END AS duration_buckets
    FROM raw
    GROUP BY raw.metric_kind, raw.module, raw.screen, raw.action, raw.table_name,
      raw.operation_type, raw.app_version, raw.network_class, raw.result, raw.viewport_class
  )
  SELECT
    grouped.metric_kind, grouped.module, grouped.screen, grouped.action,
    grouped.table_name, grouped.operation_type, grouped.execution_count,
    grouped.total_duration_ms, grouped.rows_returned, grouped.unknown_rows_count,
    grouped.response_bytes, grouped.measured_response_count, grouped.app_version,
    grouped.network_class, grouped.result,
    grouped.duration_buckets,
    grouped.viewport_class
  FROM grouped
  WHERE grouped.metric_kind NOT IN ('interaction_timing', 'product_interaction_timing')
     OR grouped.execution_count >= 5;
END;
$function$;
