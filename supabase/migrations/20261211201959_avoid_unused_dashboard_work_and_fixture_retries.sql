-- Skip the dashboard's time zone catalog scan for its known São Paulo time zone.
-- Build ranking JSON only after limiting each list and keep unauthorized fixtures out of the cron's update path.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '8s';

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.get_dashboard_metrics(timestamptz,timestamptz,timestamptz,timestamptz,text,text)'::pg_catalog.regprocedure, 'c642e6de2dcc9342b3847bb5af7641a2'),
      ('public.auto_fulfill_scheduled_orders()'::pg_catalog.regprocedure, 'a9a9ca45b6e098c549baaadd93d0781e'),
      ('public.guard_test_artifact_record()'::pg_catalog.regprocedure, '35c516f49fea21fce8f3951d2db58b0f'),
      ('public.assert_test_artifact_identity(jsonb)'::pg_catalog.regprocedure, 'e74449ea82414e5b29203f5f74deaf5a'),
      ('public.test_artifact_is_test(jsonb)'::pg_catalog.regprocedure, 'c740954521912d40c939bfb8036edc42'),
      ('public.test_artifact_data(jsonb)'::pg_catalog.regprocedure, '0e34246a9fd4aa055ef93826b71f6fe2')
    ) AS expected(fn, body_hash)
    JOIN pg_catalog.pg_proc p ON p.oid = expected.fn
    WHERE pg_catalog.md5(p.prosrc) IS DISTINCT FROM expected.body_hash
  ) THEN
    RAISE EXCEPTION 'Dashboard or scheduled fulfillment definitions changed since review';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = 'America/Sao_Paulo') THEN
    RAISE EXCEPTION 'Dashboard time zone is missing from the PostgreSQL catalog';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE t.tgrelid = 'public.orders'::pg_catalog.regclass
      AND t.tgname = 'test_artifact_record_guard'
      AND t.tgfoid = 'public.guard_test_artifact_record()'::pg_catalog.regprocedure
      AND t.tgenabled IN ('O', 'A')
      AND (t.tgtype & 16) = 16
  ) THEN
    RAISE EXCEPTION 'Order artifact write guard changed since review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.get_dashboard_metrics(p_current_start timestamp with time zone, p_current_end timestamp with time zone, p_previous_start timestamp with time zone, p_previous_end timestamp with time zone, p_bucket text DEFAULT 'day'::text, p_timezone text DEFAULT 'America/Sao_Paulo'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_allowed boolean;
  v_sales jsonb;
  v_result jsonb;
BEGIN
  SELECT CASE WHEN COALESCE(pg_catalog.cardinality(p.roles), 0) > 0
    THEN p.roles && ARRAY['administrator', 'manager']::text[]
    ELSE p.role IN ('administrator', 'manager') END INTO v_allowed
  FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501'; END IF;
  IF p_current_start IS NULL OR p_current_end IS NULL OR p_previous_start IS NULL OR p_previous_end IS NULL
    OR NOT pg_catalog.isfinite(p_current_start) OR NOT pg_catalog.isfinite(p_current_end)
    OR NOT pg_catalog.isfinite(p_previous_start) OR NOT pg_catalog.isfinite(p_previous_end)
    OR p_current_start > p_current_end OR p_previous_start > p_previous_end
    OR p_previous_start > p_current_start OR p_previous_end > p_current_end
    OR p_bucket IS NULL OR p_bucket NOT IN ('hour', 'day', 'month')
    OR p_timezone IS NULL
  THEN RAISE EXCEPTION 'Período ou agrupamento inválido'; END IF;
  IF p_timezone <> 'America/Sao_Paulo' THEN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = p_timezone) THEN
      RAISE EXCEPTION 'Período ou agrupamento inválido';
    END IF;
  END IF;

  -- Preserve the isolation guards of the detailed RPC, including item visibility.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid IN ('public.orders'::pg_catalog.regclass, 'public.order_items'::pg_catalog.regclass)
      AND NOT a.attisdropped
      AND a.attname IN ('company_id', 'tenant_id', 'organization_id', 'establishment_id', 'unit_id')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'orders' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename IN ('orders', 'order_items')
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'RESTRICTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'order_items' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'authenticated' = ANY(p.roles) AND p.qual = 'true'
  ) THEN
    RAISE EXCEPTION 'Escopo de pedidos mudou; revisar isolamento do Dashboard' USING ERRCODE = '55000';
  END IF;

  v_sales := public.get_dashboard_sales_summary(p_current_start, p_current_end, p_previous_start, p_previous_end);

  WITH source AS MATERIALIZED (
    SELECT o.id, o.created_at,
      pg_catalog.btrim(COALESCE(NULLIF(o.status, ''), 'draft')) AS status,
      COALESCE(NULLIF(o.order_type, ''), 'sale') AS order_type,
      public.dashboard_order_effective_at(payload.data, o.created_at) AS occurred_at,
      CASE WHEN o.total_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN 0
        ELSE COALESCE(o.total_amount, 0) END AS amount,
      pg_catalog.lower(pg_catalog.btrim(COALESCE(o.marketing_origin, ''))) AS origin,
      COALESCE(NULLIF(o.scheduled_date::text, ''), payload.data #>> '{shipping,scheduling,date}', '') AS scheduled_for,
      COALESCE(((pg_catalog.regexp_match(
        pg_catalog.replace(COALESCE(payload.data #>> '{shipping,distance}', ''), ',', '.'),
        '^[[:space:]]*([+-]?([0-9]+([.][0-9]*)?|[.][0-9]+))'))[1])::numeric, 0) AS distance
    FROM public.orders o
    CROSS JOIN LATERAL (
      -- Reuse the decoded payload across the dashboard fields and test guards.
      SELECT o.order_data #> '{}'::text[] AS data
      OFFSET 0
    ) AS payload
    WHERE NOT COALESCE(o.deleted, false)
      AND (o.order_number IS NOT NULL OR o.status IS NOT NULL
        OR (pg_catalog.jsonb_typeof(payload.data) = 'object' AND payload.data <> '{}'::jsonb))
      AND (public.dashboard_order_effective_at(o.order_data, o.created_at) BETWEEN p_previous_start AND p_current_end
        OR o.status IN ('scheduled', 'draft'))
      AND NOT public.test_artifact_is_test(
         CASE WHEN payload.data->'order_data' IS NULL THEN payload.data
              ELSE pg_catalog.jsonb_build_object('order_data', payload.data) END)
      AND NOT public.is_nfe_hml_test_order(o.id, o.status, o.deleted, payload.data)
      AND COALESCE(payload.data #>> '{testArtifact,isTest}', 'false') <> 'true'
      AND COALESCE(o.id, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
      AND COALESCE(o.order_number, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
      AND COALESCE(o.customer_name, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
  ), items AS MATERIALIZED (
    SELECT i.order_id, i.id, i.item_index, i.product_id, i.variation_id, i.description,
      COALESCE(i.quantity, 1) AS quantity, COALESCE(i.unit_price, 0) AS unit_price,
      COALESCE(i.unit_discount, 0) AS unit_discount, i.cost_price,
      COALESCE(i.is_temporary_product, false) AS temporary,
      COALESCE(i.handling_type, '') AS handling_type
    FROM public.order_items i JOIN source o ON o.id = i.order_id
  ), item_totals AS (
    SELECT i.order_id,
      COALESCE(SUM(i.quantity * COALESCE(i.cost_price, 0)) FILTER (WHERE NOT i.temporary AND NULLIF(i.product_id, '') IS NOT NULL), 0) AS cmv,
      COUNT(*) FILTER (WHERE NOT i.temporary AND NULLIF(i.product_id, '') IS NOT NULL AND i.cost_price IS NULL) AS items_without_cost,
      pg_catalog.bool_or(i.handling_type = 'montagem') AS assembly
    FROM items i GROUP BY i.order_id
  ), orders AS MATERIALIZED (
    SELECT o.*, COALESCE(i.cmv, 0) AS cmv, COALESCE(i.items_without_cost, 0) AS items_without_cost,
      COALESCE(i.assembly, false) AS assembly,
      CASE WHEN o.scheduled_for ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        THEN (public.dashboard_order_effective_at(pg_catalog.jsonb_build_object('date', o.scheduled_for), NULL)
          AT TIME ZONE 'America/Sao_Paulo')::date END AS schedule_date,
      CASE WHEN pg_catalog.lower(pg_catalog.btrim(o.status)) IN ('scheduled', 'fulfilled') AND o.order_type IN ('sale', 'showroom') THEN 1
        WHEN pg_catalog.lower(pg_catalog.btrim(o.status)) = 'fulfilled' AND o.order_type = 'return' THEN -1 ELSE 0 END AS factor,
      CASE WHEN o.occurred_at BETWEEN p_current_start AND p_current_end THEN 'current'
        WHEN o.occurred_at >= p_previous_start
          AND o.occurred_at < LEAST(p_previous_end + interval '1 millisecond', p_current_start, p_current_end + interval '1 microsecond')
          THEN 'previous' END AS period
    FROM source o LEFT JOIN item_totals i ON i.order_id = o.id
  ), totals AS (
    SELECT r.period,
      COALESCE((v_sales #>> ARRAY[r.period, 'totalSales'])::numeric, SUM(o.factor * o.amount), 0) AS sales,
      COALESCE((v_sales #>> ARRAY[r.period, 'saleCount'])::bigint, COUNT(o.id) FILTER (WHERE o.factor = 1)) AS sales_count,
      COALESCE((v_sales #>> ARRAY[r.period, 'paidTrafficSalesValue'])::numeric,
        SUM(o.factor * o.amount) FILTER (WHERE o.origin = 'paid' OR o.origin ~ '(trafego|tráfego|ads|facebook|instagram|google)'), 0) AS paid_sales,
      COUNT(o.id) AS orders_count, COALESCE(SUM(o.factor * o.cmv), 0) AS cmv,
      COALESCE(SUM(o.items_without_cost) FILTER (WHERE o.factor <> 0), 0) AS items_without_cost,
      COUNT(o.id) FILTER (WHERE o.status IN ('scheduled', 'draft')) AS pending,
      COUNT(o.id) FILTER (WHERE o.status = 'scheduled' AND o.scheduled_for <> '') AS scheduled,
      COALESCE(SUM(o.distance) FILTER (WHERE o.factor = 1), 0) AS km
    FROM (VALUES ('current'), ('previous')) r(period)
    LEFT JOIN orders o ON o.period = r.period GROUP BY r.period
  ), stats AS (
    SELECT pg_catalog.jsonb_object_agg(t.period, pg_catalog.jsonb_build_object(
      'totalSales', t.sales, 'saleCount', t.sales_count, 'totalOrdersCount', t.orders_count,
      'totalCmv', t.cmv, 'totalProfit', t.sales - t.cmv,
      'grossMargin', CASE WHEN t.sales > 0 THEN (t.sales - t.cmv) / t.sales * 100 ELSE 0 END,
      'cmvPartial', t.items_without_cost > 0, 'itemsWithoutCost', t.items_without_cost,
      'avgTicket', CASE WHEN t.sales_count > 0 THEN t.sales / t.sales_count ELSE 0 END,
      'pendingOrders', t.pending, 'activeSchedules', t.scheduled, 'totalKmDriven', t.km,
      'paidTrafficSalesValue', t.paid_sales)) AS data FROM totals t
  ), series AS (
    SELECT pg_catalog.to_char(pg_catalog.date_trunc(p_bucket, o.occurred_at AT TIME ZONE p_timezone),
      'YYYY-MM-DD"T"HH24:MI:SS') AS bucket,
      SUM(o.factor * o.amount) AS valor, SUM(o.factor * (o.amount - o.cmv)) AS lucro,
      COUNT(*) FILTER (WHERE o.factor = 1) AS orders
    FROM orders o WHERE o.period = 'current' AND o.factor <> 0 GROUP BY 1
  ), product_totals AS (
    SELECT COALESCE(NULLIF(i.variation_id, ''), i.product_id) AS key,
      (pg_catalog.array_agg(i.product_id ORDER BY o.created_at DESC, o.id, i.item_index, i.id))[1] AS product_id,
      (pg_catalog.array_agg(i.variation_id ORDER BY o.created_at DESC, o.id, i.item_index, i.id))[1] AS variation_id,
      (pg_catalog.array_agg(COALESCE(i.description, '') ORDER BY o.created_at DESC, o.id, i.item_index, i.id))[1] AS name,
      SUM(o.factor * i.quantity) AS quantity,
      SUM(o.factor * (i.unit_price - i.unit_discount) * i.quantity) AS revenue,
      SUM(o.factor * (i.unit_price - i.unit_discount - COALESCE(i.cost_price, 0)) * i.quantity) AS profit,
      MAX(o.created_at) AS latest_order
    FROM items i JOIN orders o ON o.id = i.order_id
    WHERE o.period = 'current' AND o.factor <> 0 AND NOT i.temporary AND NULLIF(i.product_id, '') IS NOT NULL
    GROUP BY 1
  ), top_products AS (
    SELECT 'topByQuantity'::text AS list_name, p.quantity AS rank_value, p.*
    FROM (SELECT * FROM product_totals ORDER BY quantity DESC, latest_order DESC, key LIMIT 5) p
    UNION ALL
    SELECT 'topByRevenue', p.revenue, p.*
    FROM (SELECT * FROM product_totals ORDER BY revenue DESC, latest_order DESC, key LIMIT 5) p
    UNION ALL
    SELECT 'topByProfit', p.profit, p.*
    FROM (SELECT * FROM product_totals ORDER BY profit DESC, latest_order DESC, key LIMIT 5) p
  ), product_lists AS (
    SELECT p.list_name,
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'productId', p.product_id, 'variationId', NULLIF(p.variation_id, ''),
        'name', p.name, 'quantity', p.quantity, 'revenue', p.revenue, 'profit', p.profit,
        'margin', CASE WHEN p.revenue > 0 THEN p.profit / p.revenue * 100 ELSE 0 END
      ) ORDER BY p.rank_value DESC, p.latest_order DESC, p.key) AS data
    FROM top_products p
    GROUP BY p.list_name
  )
  SELECT stats.data || pg_catalog.jsonb_build_object(
    'series', COALESCE((SELECT pg_catalog.jsonb_agg(s ORDER BY s.bucket) FROM series s), '[]'::jsonb),
    'products', pg_catalog.jsonb_build_object(
      'topByQuantity', COALESCE((SELECT p.data FROM product_lists p WHERE p.list_name = 'topByQuantity'), '[]'::jsonb),
      'topByRevenue', COALESCE((SELECT p.data FROM product_lists p WHERE p.list_name = 'topByRevenue'), '[]'::jsonb),
      'topByProfit', COALESCE((SELECT p.data FROM product_lists p WHERE p.list_name = 'topByProfit'), '[]'::jsonb)),
    'operational', (SELECT pg_catalog.jsonb_build_object(
      'openOrders', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.order_type NOT IN ('return', 'assistance')),
      'scheduledOrders', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.order_type NOT IN ('return', 'assistance') AND o.scheduled_for <> ''),
      'deliveriesToday', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.order_type NOT IN ('return', 'assistance') AND o.schedule_date = (CURRENT_TIMESTAMP AT TIME ZONE p_timezone)::date),
      'lateDeliveries', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.order_type NOT IN ('return', 'assistance') AND o.schedule_date < (CURRENT_TIMESTAMP AT TIME ZONE p_timezone)::date),
      'pendingAssemblies', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.assembly)) FROM orders o),
    'logistics', (SELECT pg_catalog.jsonb_build_object(
      'fulfilled', COUNT(*) FILTER (WHERE o.period = 'current' AND o.status = 'fulfilled' AND o.order_type <> 'return'),
      'pending', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.order_type <> 'return' AND o.scheduled_for <> ''),
      'late', COUNT(*) FILTER (WHERE o.status = 'scheduled' AND o.schedule_date < (CURRENT_TIMESTAMP AT TIME ZONE p_timezone)::date),
      'totalKm', COALESCE(SUM(o.distance) FILTER (WHERE o.period = 'current' AND o.status IN ('scheduled', 'fulfilled') AND o.order_type <> 'return'), 0)) FROM orders o)
  ) INTO v_result FROM stats;
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_fulfill_scheduled_orders()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_now_sp timestamp := (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo');
  v_business_date date := v_now_sp::date;
  v_without_operator_identity boolean := auth.uid() IS NULL;
  v_sales_only boolean := COALESCE(
    pg_catalog.current_setting('morante.auto_fulfill_sales_only', true) = 'true',
    false
  );
  v_candidate record;
  v_order public.orders%ROWTYPE;
  v_due_timestamp timestamp;
  v_payload jsonb;
  v_processed integer := 0;
  v_version_conflicts integer := 0;
  v_failed integer := 0;
BEGIN
  PERFORM pg_catalog.set_config('morante.auto_fulfill_scheduled_sales', 'true', true);
  PERFORM pg_catalog.set_config('morante.delivery_summary_refresh_enqueued', 'false', true);

  FOR v_candidate IN
    SELECT o.id,
           o.updated_at,
           due_at.deadline AS due_timestamp
      FROM public.orders AS o
      CROSS JOIN LATERAL (
        SELECT payload.order_data
        FROM (
          -- Decode once for the test guard and the scheduling fields.
          SELECT o.order_data #> '{}'::text[] AS order_data
          OFFSET 0
        ) AS payload
        WHERE NOT public.is_nfe_hml_test_order(o.id, o.status, o.deleted, payload.order_data)
        OFFSET 0
      ) AS eligible_order
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          eligible_order.order_data #> '{shipping,scheduling}',
          '{}'::jsonb
        ) AS data
        -- Keep the extracted schedule available to all of this row's checks.
        OFFSET 0
      ) AS schedule
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN (
            pg_catalog.lower(COALESCE(schedule.data ->> 'dateType', '')) = 'range'
            OR pg_catalog.lower(COALESCE(schedule.data ->> 'type', '')) = 'range'
          ) AND NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '') IS NOT NULL
            THEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '')
          ELSE COALESCE(
            o.scheduled_date::text,
            NULLIF(pg_catalog.btrim(schedule.data ->> 'date'), ''),
            NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
          )
        END AS raw_date
      ) AS raw_schedule_date
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN raw_schedule_date.raw_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            THEN pg_catalog.left(raw_schedule_date.raw_date, 10)
          WHEN raw_schedule_date.raw_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
            THEN pg_catalog.substr(raw_schedule_date.raw_date, 7, 4) || '-' ||
                 pg_catalog.substr(raw_schedule_date.raw_date, 4, 2) || '-' ||
                 pg_catalog.substr(raw_schedule_date.raw_date, 1, 2)
          ELSE NULL
        END AS iso_date
      ) AS due_date
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'assistance' THEN '00:00:00'
          WHEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(schedule.data ->> 'endTime'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(o.scheduled_end_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_end_time::text))::time, 'HH24:MI:SS')
          WHEN (schedule.data ->> 'time') ~ '[0-9]{1,2}:[0-9]{2}.*([0-9]{1,2}:[0-9]{2})'
            THEN pg_catalog.to_char((regexp_replace(schedule.data ->> 'time', '^.*([0-9]{2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
          WHEN (schedule.data ->> 'time') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((regexp_replace(schedule.data ->> 'time', '^([0-9]{2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(schedule.data ->> 'startTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(schedule.data ->> 'startTime'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(o.scheduled_start_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_start_time::text))::time, 'HH24:MI:SS')
          ELSE '23:59:59'
        END AS iso_time
      ) AS due_time
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale'
            AND pg_catalog.jsonb_typeof(schedule.data -> 'appointments') = 'array'
            AND pg_catalog.jsonb_array_length(schedule.data -> 'appointments') > 0
            THEN schedule.data -> 'appointments'
          -- A sale without appointments uses the parent schedule and delivery method.
          WHEN o.order_type = 'sale' THEN '[null]'::jsonb
          ELSE '[]'::jsonb
        END AS operations
      ) AS sale_operations
      CROSS JOIN LATERAL (
        SELECT pg_catalog.count(*) AS operation_count,
               pg_catalog.count(operation_due.deadline) AS valid_operation_count,
               pg_catalog.bool_or(operation_due.pending) AS has_pending,
               pg_catalog.max(operation_due.deadline) AS deadline
          FROM (
            SELECT operation_state.pending,
                   CASE
                     WHEN operation_date.iso_date IS NULL OR operation_state.pending THEN NULL
                     WHEN operation_method.delivery_method IN ('pickup', 'retirada', 'retirar', 'pick-up')
                       AND pg_catalog.lower(COALESCE(operation_schedule.data ->> 'immediatePickup', 'false')) = 'true'
                       THEN (operation_date.iso_date || ' ' || operation_time.iso_time)::timestamp
                     ELSE (operation_date.iso_date::date + 1)::timestamp
                   END AS deadline
              FROM pg_catalog.jsonb_array_elements(sale_operations.operations) AS appointment(value)
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN pg_catalog.jsonb_typeof(appointment.value -> 'scheduling') = 'object'
                    THEN appointment.value -> 'scheduling'
                  ELSE schedule.data
                END AS data
              ) AS operation_schedule
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN (
                    pg_catalog.lower(COALESCE(operation_schedule.data ->> 'dateType', '')) = 'range'
                    OR pg_catalog.lower(COALESCE(operation_schedule.data ->> 'type', '')) = 'range'
                  ) AND NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'endDate'), '') IS NOT NULL
                    THEN NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'endDate'), '')
                  ELSE COALESCE(
                    NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'date'), ''),
                    o.scheduled_date::text,
                    NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
                  )
                END AS raw_date
              ) AS operation_raw_date
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN operation_raw_date.raw_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                    THEN pg_catalog.left(operation_raw_date.raw_date, 10)
                  WHEN operation_raw_date.raw_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
                    THEN pg_catalog.substr(operation_raw_date.raw_date, 7, 4) || '-' ||
                         pg_catalog.substr(operation_raw_date.raw_date, 4, 2) || '-' ||
                         pg_catalog.substr(operation_raw_date.raw_date, 1, 2)
                  ELSE NULL
                END AS iso_date
              ) AS operation_date
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'startTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((pg_catalog.btrim(operation_schedule.data ->> 'startTime'))::time, 'HH24:MI:SS')
                  WHEN (operation_schedule.data ->> 'time') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((regexp_replace(operation_schedule.data ->> 'time', '^([0-9]{1,2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
                  WHEN NULLIF(pg_catalog.btrim(o.scheduled_start_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_start_time::text))::time, 'HH24:MI:SS')
                  ELSE '00:00:00'
                END AS iso_time
              ) AS operation_time
              CROSS JOIN LATERAL (
                SELECT pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'pendingScheduling'), ''), 'false')) = 'true' AS pending
              ) AS operation_state
              CROSS JOIN LATERAL (
                SELECT pg_catalog.lower(pg_catalog.btrim(COALESCE(
                  NULLIF(appointment.value ->> 'deliveryMethod', ''),
                  NULLIF(o.delivery_method, ''),
                  eligible_order.order_data #>> '{shipping,deliveryMethod}',
                  eligible_order.order_data ->> 'deliveryMethod',
                  'delivery'
                ))) AS delivery_method
              ) AS operation_method
            -- Compute each deadline once for count and max.
            OFFSET 0
          ) AS operation_due
      ) AS sale_due
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale' AND sale_due.operation_count > 0
            THEN sale_due.deadline
          WHEN o.order_type IN ('sale', 'assistance')
            THEN (due_date.iso_date::date + 1)::timestamp
          ELSE (due_date.iso_date || ' ' || due_time.iso_time)::timestamp
        END AS deadline
        -- Reuse the same computed deadline for filtering, sorting, and processing.
        OFFSET 0
      ) AS due_at
     WHERE o.order_type IN ('sale', 'return', 'assistance')
       AND (NOT v_sales_only OR o.order_type = 'sale')
       AND o.status = 'scheduled'
       AND COALESCE(o.deleted, false) = false
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(schedule.data ->> 'pendingScheduling'), ''), 'false')) <> 'true'
       AND (o.order_type <> 'sale' OR NOT COALESCE(sale_due.has_pending, false))
       AND (o.order_type <> 'sale' OR sale_due.operation_count = sale_due.valid_operation_count)
       AND (
         (
           o.order_type = 'sale'
           AND pg_catalog.lower(pg_catalog.btrim(COALESCE(
             NULLIF(o.delivery_method, ''),
             eligible_order.order_data #>> '{shipping,deliveryMethod}',
             eligible_order.order_data ->> 'deliveryMethod',
             'delivery'
           ))) IN ('delivery', 'entrega', 'deliver', 'pickup', 'retirada', 'retirar', 'pick-up')
         )
         OR (
           o.order_type = 'return'
           AND pg_catalog.lower(pg_catalog.btrim(COALESCE(
             eligible_order.order_data ->> 'returnMethod',
             eligible_order.order_data ->> 'return_method',
             ''
           ))) = 'store_collection'
         )
         OR o.order_type = 'assistance'
       )
       AND CASE
         WHEN due_at.deadline <= v_now_sp THEN
           CASE WHEN v_without_operator_identity
             THEN NOT public.test_artifact_is_test(
               pg_catalog.jsonb_build_object('order_data', eligible_order.order_data)
             )
             ELSE true
           END
         ELSE false
       END
     ORDER BY due_at.deadline, o.id
  LOOP
    v_due_timestamp := v_candidate.due_timestamp;
    IF v_due_timestamp > (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo') THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = v_candidate.id;
    IF NOT FOUND
       OR v_order.updated_at IS DISTINCT FROM v_candidate.updated_at
       OR v_order.status IS DISTINCT FROM 'scheduled'
       OR v_order.order_type NOT IN ('sale', 'return', 'assistance')
       OR (v_sales_only AND v_order.order_type <> 'sale')
       OR COALESCE(v_order.deleted, false) THEN
      CONTINUE;
    END IF;

    v_payload := pg_catalog.to_jsonb(v_order) || pg_catalog.jsonb_build_object('status', 'fulfilled');
    BEGIN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', v_order.id, true);
      PERFORM public.update_order_with_inventory_transaction_if_version(
        v_order.id,
        v_candidate.updated_at,
        v_payload,
        COALESCE(v_order.items, '[]'::jsonb),
        COALESCE(v_order.order_data -> 'payments', '[]'::jsonb)
      );
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      v_processed := v_processed + 1;
    EXCEPTION WHEN SQLSTATE '40001' THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      v_version_conflicts := v_version_conflicts + 1;
    WHEN SQLSTATE 'P0001' THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      IF SQLERRM = 'ORDER_VERSION_CONFLICT' THEN
        v_version_conflicts := v_version_conflicts + 1;
      ELSE
        RAISE WARNING 'Automatic order fulfillment skipped order_id=% SQLSTATE=%', v_order.id, SQLSTATE;
        v_failed := v_failed + 1;
      END IF;
    WHEN OTHERS THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      RAISE WARNING 'Automatic order fulfillment skipped order_id=% SQLSTATE=%', v_order.id, SQLSTATE;
      v_failed := v_failed + 1;
    END;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'processed', v_processed,
    'version_conflicts', v_version_conflicts,
    'failed', v_failed,
    'brazil_date', v_business_date
  );
END;
$function$;
