-- Prune telemetry time ranges and keep histogram processing off ordinary rows.
SET LOCAL lock_timeout = '750ms';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.get_aggregated_telemetry_v4(timestamptz)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '97eb594e1935d17900202f1ca0a0611a'
     OR (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
         WHERE p.oid = 'public.flush_supabase_telemetry(jsonb)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '1af2e5e5a2547bc178d486254a4ad29b' THEN
    RAISE EXCEPTION 'The telemetry functions changed since the plan review';
  END IF;
END;
$preflight$;

CREATE INDEX idx_supabase_telemetry_recorded_at_brin
  ON public.supabase_telemetry USING brin (recorded_at)
  WITH (pages_per_range = 32, autosummarize = on);

CREATE OR REPLACE FUNCTION public.get_aggregated_telemetry_v4(p_start_date timestamp with time zone)
 RETURNS TABLE(metric_kind text, module text, screen text, action text, table_name text, operation_type text, execution_count bigint, total_duration_ms bigint, rows_returned bigint, unknown_rows_count bigint, response_bytes numeric, measured_response_count bigint, app_version text, network_class text, result text, duration_buckets jsonb, viewport_class text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH raw AS NOT MATERIALIZED (
    SELECT
      st.metric_kind,
      COALESCE(st.module, 'Global') AS module,
      COALESCE(st.screen, 'N/A') AS screen,
      COALESCE(st.action, 'N/A') AS action,
      st.table_name,
      st.operation_type,
      st.execution_count::bigint AS execution_count,
      st.total_duration_ms::bigint AS total_duration_ms,
      st.rows_returned::bigint AS rows_returned,
      COALESCE(st.unknown_rows_count, st.execution_count)::bigint AS unknown_rows_count,
      COALESCE(st.response_bytes, 0)::numeric AS response_bytes,
      COALESCE(st.measured_response_count, 0)::bigint AS measured_response_count,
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
      pt.execution_count::bigint,
      pt.total_duration_ms::bigint,
      0::bigint,
      0::bigint,
      0::numeric,
      0::bigint,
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
      raw.app_version, raw.network_class, raw.result, raw.viewport_class
    FROM raw
    GROUP BY raw.metric_kind, raw.module, raw.screen, raw.action, raw.table_name,
      raw.operation_type, raw.app_version, raw.network_class, raw.result, raw.viewport_class
  ), bucket_totals AS (
    SELECT
      raw.metric_kind, raw.module, raw.screen, raw.action, raw.table_name,
      raw.operation_type, raw.app_version, raw.network_class, raw.result,
      raw.viewport_class, bucket.key AS bucket_key,
      SUM(bucket.value::bigint)::bigint AS bucket_count
    FROM raw
    CROSS JOIN LATERAL pg_catalog.jsonb_each_text(
      raw.duration_buckets
    ) AS bucket(key, value)
    WHERE raw.duration_buckets IS NOT NULL
    GROUP BY raw.metric_kind, raw.module, raw.screen, raw.action, raw.table_name,
      raw.operation_type, raw.app_version, raw.network_class, raw.result,
      raw.viewport_class, bucket.key
  ), bucket_json AS (
    SELECT
      metric_kind, module, screen, action, table_name, operation_type,
      app_version, network_class, result, viewport_class,
      pg_catalog.jsonb_object_agg(bucket_key, bucket_count) AS duration_buckets
    FROM bucket_totals
    GROUP BY metric_kind, module, screen, action, table_name, operation_type,
      app_version, network_class, result, viewport_class
  )
  SELECT
    grouped.metric_kind, grouped.module, grouped.screen, grouped.action,
    grouped.table_name, grouped.operation_type, grouped.execution_count,
    grouped.total_duration_ms, grouped.rows_returned, grouped.unknown_rows_count,
    grouped.response_bytes, grouped.measured_response_count, grouped.app_version,
    grouped.network_class, grouped.result, bucket_json.duration_buckets,
    grouped.viewport_class
  FROM grouped
  LEFT JOIN bucket_json
    ON bucket_json.metric_kind = grouped.metric_kind
    AND bucket_json.module = grouped.module
    AND bucket_json.screen = grouped.screen
    AND bucket_json.action = grouped.action
    AND bucket_json.table_name IS NOT DISTINCT FROM grouped.table_name
    AND bucket_json.operation_type IS NOT DISTINCT FROM grouped.operation_type
    AND bucket_json.app_version IS NOT DISTINCT FROM grouped.app_version
    AND bucket_json.network_class IS NOT DISTINCT FROM grouped.network_class
    AND bucket_json.result IS NOT DISTINCT FROM grouped.result
    AND bucket_json.viewport_class IS NOT DISTINCT FROM grouped.viewport_class
  WHERE grouped.metric_kind NOT IN ('interaction_timing', 'product_interaction_timing')
     OR grouped.execution_count >= 5;
$function$;

CREATE OR REPLACE FUNCTION public.flush_supabase_telemetry(payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF payload IS NULL OR pg_catalog.jsonb_typeof(payload) <> 'array' THEN
    RAISE EXCEPTION 'Telemetry payload must be an array' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.jsonb_path_exists(
    payload, 'strict $[*] ? (@.metric_kind == "product_interaction_timing")', '{}'::jsonb, true
  ) THEN
    INSERT INTO public.supabase_product_preview_telemetry (
      module, screen, action, execution_count, total_duration_ms, user_id,
      app_version, network_class, viewport_class, result, duration_buckets
    )
    SELECT
      x->>'module', x->>'screen', x->>'action',
      COALESCE((x->>'execution_count')::integer, 1),
      COALESCE((x->>'total_duration_ms')::integer, 0),
      v_user_id, x->>'app_version', x->>'network_class',
      x->>'viewport_class', x->>'result', x->'duration_buckets'
    FROM pg_catalog.jsonb_array_elements(payload) AS x
    WHERE x->>'metric_kind' = 'product_interaction_timing';
  END IF;

  INSERT INTO public.supabase_telemetry (
    module, screen, action, table_name, operation_type,
    execution_count, total_duration_ms, rows_returned, user_id,
    unknown_rows_count, response_bytes, measured_response_count,
    metric_kind, app_version, network_class, result, duration_buckets
  )
  SELECT
    x->>'module', x->>'screen', x->>'action', x->>'table_name', x->>'operation_type',
    COALESCE((x->>'execution_count')::integer, 1),
    COALESCE((x->>'total_duration_ms')::integer, 0),
    COALESCE((x->>'rows_returned')::integer, 0),
    v_user_id,
    (x->>'unknown_rows_count')::integer,
    (x->>'response_bytes')::bigint,
    (x->>'measured_response_count')::integer,
    COALESCE(x->>'metric_kind', 'supabase_request'),
    x->>'app_version', x->>'network_class', x->>'result', x->'duration_buckets'
  FROM pg_catalog.jsonb_array_elements(payload) AS x
  WHERE COALESCE(x->>'metric_kind', 'supabase_request') <> 'product_interaction_timing';
END;
$function$;
