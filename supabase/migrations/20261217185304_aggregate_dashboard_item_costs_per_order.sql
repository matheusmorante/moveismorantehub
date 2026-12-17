-- Recalculate a single day without retaining all documents and then
-- joining a second daily aggregate to the same orders.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.refresh_dashboard_metric_day(date)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = 'a82c9d79a3b88f857d91436bfed5f665'
      AND p.prosecdef AND p.provolatile = 'v' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=public']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.orders'::pg_catalog.regclass AND c.contype = 'p'
      AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (id)'
  ) THEN
    RAISE EXCEPTION 'Recheck daily metric calculation and order identity';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.refresh_dashboard_metric_day(p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_revenue numeric(14,2) := 0;
  v_cost numeric(14,2) := 0;
  v_orders integer := 0;
  v_without_cost integer := 0;
BEGIN
  -- Keep date equality on the indexed expression, then decode the JSON
  -- only once for each active order in that day.
  WITH normalized AS (
    SELECT
      o.id,
      o.status,
      pg_catalog.lower(COALESCE(payload.body->>'orderType', o.order_type, 'sale')) AS order_type,
      COALESCE(
        NULLIF(payload.body #>> '{paymentsSummary,totalOrderValue}', '')::numeric,
        COALESCE(o.total_amount, 0)
      ) AS order_value,
      COALESCE(payload.body->'items', '[]'::jsonb) AS items,
      COALESCE(o.deleted, false) AS deleted,
      payload.body AS order_data
    FROM public.orders AS o
    CROSS JOIN LATERAL (
      SELECT o.order_data #> '{}'::text[] AS body
      OFFSET 0
    ) AS payload
    WHERE NOT COALESCE(o.deleted, false)
      AND public.parse_order_metric_date(o.order_data->>'date', o.created_at) = p_day
  ), eligible AS (
    SELECT order_value, items,
      CASE
        WHEN pg_catalog.lower(COALESCE(status, order_data->>'status', '')) IN ('scheduled', 'fulfilled')
          AND order_type IN ('sale', 'showroom') THEN 1
        WHEN pg_catalog.lower(COALESCE(status, order_data->>'status', '')) = 'fulfilled'
          AND order_type = 'return' THEN -1
        ELSE 0
      END AS revenue_factor
    FROM normalized
    WHERE NOT public.is_nfe_hml_test_order(id, status, deleted, order_data)
      AND NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', order_data))
    OFFSET 0
  )
  SELECT
    COALESCE(SUM(e.order_value * e.revenue_factor), 0),
    COALESCE(SUM(c.order_cost * e.revenue_factor), 0),
    COUNT(*) FILTER (WHERE e.revenue_factor = 1),
    COALESCE(SUM(c.missing_cost), 0)
  INTO v_revenue, v_cost, v_orders, v_without_cost
  FROM eligible AS e
  -- Each order contributes one cost row, including orders without items.
  -- No daily set of expanded items needs to be grouped or joined back.
  CROSS JOIN LATERAL (
    SELECT
      COALESCE(SUM(
        COALESCE(NULLIF(item->>'quantity', '')::numeric, 0) *
        COALESCE(NULLIF(COALESCE(item->>'unitCost', item->>'costPrice'), '')::numeric, 0)
      ) FILTER (WHERE COALESCE(item->>'isTemporaryProduct', 'false') <> 'true'
          AND item->>'productId' IS NOT NULL), 0) AS order_cost,
      COUNT(*) FILTER (
        WHERE COALESCE(item->>'isTemporaryProduct', 'false') <> 'true'
          AND item->>'productId' IS NOT NULL
          AND COALESCE(item->>'unitCost', item->>'costPrice') IS NULL
      ) AS missing_cost
    FROM pg_catalog.jsonb_array_elements(e.items) AS item
  ) AS c
  WHERE e.revenue_factor <> 0;

  INSERT INTO public.dashboard_daily_metrics(metric_date, revenue, orders, cost, profit, items_without_cost, updated_at)
  VALUES (p_day, v_revenue, v_orders, v_cost, v_revenue - v_cost, v_without_cost, now())
  ON CONFLICT (metric_date) DO UPDATE SET
    revenue = EXCLUDED.revenue,
    orders = EXCLUDED.orders,
    cost = EXCLUDED.cost,
    profit = EXCLUDED.profit,
    items_without_cost = EXCLUDED.items_without_cost,
    updated_at = now();
END;
$function$;
