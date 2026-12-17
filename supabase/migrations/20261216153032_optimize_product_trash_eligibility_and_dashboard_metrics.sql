BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

-- 1. Covering index for get_dashboard_metrics order_items scan (avoids reading item_snapshot TOAST/heap)
CREATE INDEX IF NOT EXISTS idx_order_items_dashboard_cover
  ON public.order_items (order_id)
  INCLUDE (id, item_index, product_id, variation_id, description, quantity, unit_price, unit_discount, cost_price, is_temporary_product, handling_type);

-- 2. Optimize get_dashboard_metrics items CTE to use Index-Only Scan with = ANY(ARRAY(...))
CREATE OR REPLACE FUNCTION public.get_dashboard_metrics(
  p_current_start timestamp with time zone,
  p_current_end timestamp with time zone,
  p_previous_start timestamp with time zone,
  p_previous_end timestamp with time zone,
  p_bucket text DEFAULT 'day'::text,
  p_timezone text DEFAULT 'America/Sao_Paulo'::text
)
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
        pg_catalog.replace((NULLIF((payload.data #>> '{shipping,distance}') COLLATE pg_catalog."C", '') COLLATE pg_catalog."default"), ',', '.'),
        '^[[:space:]]*([+-]?([0-9]+([.][0-9]*)?|[.][0-9]+))'))[1])::numeric, 0) AS distance
    FROM public.orders o
    CROSS JOIN LATERAL (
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
    FROM public.order_items i
    WHERE i.order_id = ANY(ARRAY(SELECT o.id FROM source o))
  ), item_totals AS (
    SELECT i.order_id,
      COALESCE(SUM(i.quantity * COALESCE(i.cost_price, 0)) FILTER (WHERE NOT i.temporary AND NULLIF(i.product_id, '') IS NOT NULL), 0) AS cmv,
      COUNT(*) FILTER (WHERE NOT i.temporary AND NULLIF(i.product_id, '') IS NOT NULL AND i.cost_price IS NULL) AS items_without_cost,
      pg_catalog.bool_or(i.handling_type = 'montagem') AS assembly
    FROM items i GROUP BY i.order_id
  ), orders AS MATERIALIZED (
    SELECT o.*, COALESCE(i.cmv, 0) AS cmv, COALESCE(i.items_without_cost, 0) AS items_without_cost,
      COALESCE(i.assembly, false) AS assembly,
      CASE WHEN o.status = 'scheduled' AND o.scheduled_for ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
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

-- 3. Eliminate duplicate full JSONB scans and heavy audit view join in get_products_trash_eligibility
CREATE OR REPLACE FUNCTION public.get_products_trash_eligibility(p_product_ids uuid[])
 RETURNS TABLE(product_id uuid, can_trash boolean, trash_block_reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_has_permission boolean := false;
  v_pending_ids uuid[] := ARRAY[]::uuid[];
  v_pending_text text[] := ARRAY[]::text[];
  v_var_ids_uuid uuid[] := ARRAY[]::uuid[];
  v_var_ids_text text[] := ARRAY[]::text[];
  v_reasons jsonb := '{}'::jsonb;
  v_matched_ids uuid[];
  v_deferred_order_var_hits uuid[] := ARRAY[]::uuid[];
  v_deferred_doc_var_hits uuid[] := ARRAY[]::uuid[];
  v_id uuid;
  v_reason text;
  v_combined_regex text;
  v_rx text;
  v_reference record;
BEGIN
  IF p_product_ids IS NULL OR pg_catalog.cardinality(p_product_ids) = 0 THEN
    RETURN;
  END IF;

  IF v_uid IS NOT NULL THEN
    v_has_permission := app_private.has_delete_products_permission();
  END IF;

  -- Passo 1: existência, rascunho, lixeira, permissão e estoque físico em uma única consulta
  FOR v_id, v_reason IN
    WITH distinct_input AS (
      SELECT DISTINCT u AS id
      FROM pg_catalog.unnest(p_product_ids) AS u
      WHERE u IS NOT NULL
    ),
    var_stock AS (
      SELECT DISTINCT v.product_id
      FROM public.product_variations AS v
      WHERE v.product_id IN (SELECT id FROM distinct_input)
        AND COALESCE(v.stock::numeric, 0) <> 0
    )
    SELECT
      d.id,
      CASE
        WHEN p.id IS NULL THEN 'Produto não encontrado'
        WHEN COALESCE(p.is_draft, false) IS TRUE OR p.status = 'draft' THEN 'Rascunhos devem ser descartados diretamente'
        WHEN COALESCE(p.deleted, false) IS TRUE THEN 'Produto já está na lixeira'
        WHEN NOT v_has_permission THEN 'Seu perfil não possui permissão para mover produtos para a lixeira.'
        WHEN COALESCE(p.stock::numeric, 0) <> 0 OR vs.product_id IS NOT NULL
          THEN 'Produto possui estoque físico que deve ser baixado antes de mover para a lixeira.'
        ELSE NULL
      END AS reason
    FROM distinct_input AS d
    LEFT JOIN public.products AS p ON p.id = d.id
    LEFT JOIN var_stock AS vs ON vs.product_id = d.id
  LOOP
    IF v_reason IS NOT NULL THEN
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, v_reason);
    ELSE
      v_pending_ids := pg_catalog.array_append(v_pending_ids, v_id);
    END IF;
  END LOOP;

  -- Passo 2: devoluções (order_items + orders) em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text
    FROM pg_catalog.unnest(v_pending_ids) AS u;

    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v
    WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.order_items AS item
      JOIN public.orders AS order_record ON order_record.id = item.order_id
      LEFT JOIN public.product_variations AS v
        ON item.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE (item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text))
        AND (
          order_record.return_order_id IS NOT NULL
          OR order_record.linked_order_id IS NOT NULL
          OR order_record.order_type = 'return'
          OR order_record.status = 'returned'
        )
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a uma devolução');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 3a: vendas normalizadas (order_items) em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_text FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.order_items AS item
      LEFT JOIN public.product_variations AS v
        ON item.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto possui variações vinculadas a vendas');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 3b: vendas legadas em JSON em varredura ÚNICA (cobre product_id para 3b e variation_id em cache para 6c!)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    WITH tracked_ids AS (
      SELECT u AS uid, u AS pid, true AS is_direct FROM pg_catalog.unnest(v_pending_ids) AS u
      UNION ALL
      SELECT v.id AS uid, v.product_id AS pid, false AS is_direct
      FROM public.product_variations AS v
      WHERE v.product_id = ANY(v_pending_ids)
    ),
    rx_build AS (
      SELECT '(' || pg_catalog.string_agg(DISTINCT uid::text, '|') || ')' AS rx FROM tracked_ids
    ),
    raw_hits AS (
      SELECT DISTINCT (rm[1])::uuid AS hit_uid
      FROM public.orders AS o
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (
        SELECT COALESCE(o.items::text, '') || ' ' || COALESCE(o.order_data::text, '') AS body
        OFFSET 0
      ) AS doc
      CROSS JOIN LATERAL pg_catalog.regexp_matches(doc.body, rb.rx, 'g') AS rm
      WHERE doc.body ~ rb.rx
    )
    SELECT
      COALESCE(pg_catalog.array_agg(DISTINCT t.pid) FILTER (WHERE t.is_direct), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(DISTINCT t.pid) FILTER (WHERE NOT t.is_direct), ARRAY[]::uuid[])
    INTO v_matched_ids, v_deferred_order_var_hits
    FROM raw_hits AS rh
    JOIN tracked_ids AS t ON t.uid = rh.hit_uid;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto possui variações vinculadas a vendas');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 4: movimentações de estoque em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_text FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN move.product_id = ANY(v_pending_text) THEN move.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.inventory_moves AS move
      LEFT JOIN public.product_variations AS v
        ON move.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE move.product_id = ANY(v_pending_text) OR move.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Produto com movimentação histórica de estoque que deve ser preservada'
      );
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 5a: documentos fiscais, recebimentos e compras normalizados em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT COALESCE(item.product_id, v.product_id) AS matched_pid
      FROM public.goods_receipt_items AS item
      LEFT JOIN public.product_variations AS v ON v.id = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_ids) OR item.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT COALESCE(item.product_id, v.product_id) AS matched_pid
      FROM public.inbound_invoice_items AS item
      LEFT JOIN public.product_variations AS v ON v.id = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_ids) OR item.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT CASE WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid ELSE v.product_id END AS matched_pid
      FROM public.purchase_items AS item
      LEFT JOIN public.product_variations AS v ON v.id::text = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid = ANY(v_pending_ids);

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a documento fiscal');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 5b: JSON legado de inbound_invoices, purchases e goods_receipts (varredura ÚNICA cobrindo variações em cache para 6c)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    WITH tracked_ids AS (
      SELECT u AS uid, u AS pid, true AS is_direct FROM pg_catalog.unnest(v_pending_ids) AS u
      UNION ALL
      SELECT v.id AS uid, v.product_id AS pid, false AS is_direct
      FROM public.product_variations AS v
      WHERE v.product_id = ANY(v_pending_ids)
    ),
    rx_build AS (
      SELECT '(' || pg_catalog.string_agg(DISTINCT uid::text, '|') || ')' AS rx FROM tracked_ids
    ),
    raw_hits AS (
      SELECT DISTINCT (rm[1])::uuid AS hit_uid
      FROM (
        SELECT pg_catalog.regexp_matches(doc.body, rb.rx, 'g') AS rm
        FROM public.inbound_invoices AS invoice
        CROSS JOIN rx_build AS rb
        CROSS JOIN LATERAL (SELECT COALESCE(invoice.itens::text, '') AS body OFFSET 0) AS doc
        WHERE doc.body ~ rb.rx
        UNION ALL
        SELECT pg_catalog.regexp_matches(doc.body, rb.rx, 'g') AS rm
        FROM public.purchases AS purchase
        CROSS JOIN rx_build AS rb
        CROSS JOIN LATERAL (SELECT COALESCE(purchase.items::text, '') AS body OFFSET 0) AS doc
        WHERE doc.body ~ rb.rx
        UNION ALL
        SELECT pg_catalog.regexp_matches(doc.body, rb.rx, 'g') AS rm
        FROM public.goods_receipts AS receipt
        CROSS JOIN rx_build AS rb
        CROSS JOIN LATERAL (SELECT COALESCE(receipt.items::text, '') AS body OFFSET 0) AS doc
        WHERE doc.body ~ rb.rx
      ) AS sub
    )
    SELECT
      COALESCE(pg_catalog.array_agg(DISTINCT t.pid) FILTER (WHERE t.is_direct), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(DISTINCT t.pid) FILTER (WHERE NOT t.is_direct), ARRAY[]::uuid[])
    INTO v_matched_ids, v_deferred_doc_var_hits
    FROM raw_hits AS rh
    JOIN tracked_ids AS t ON t.uid = rh.hit_uid;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a documento fiscal');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 6a: referências indexadas / FKs conhecidas de produtos e variações em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT l.product_id AS matched_pid FROM public.inventory_labels l WHERE l.product_id = ANY(v_pending_ids) OR l.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT s.product_id FROM public.product_code_sanitation_log s WHERE s.product_id = ANY(v_pending_ids) OR s.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT ph.product_id FROM public.product_price_history ph WHERE ph.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.product_price_history ph JOIN public.product_variations v ON v.id::text = ph.variation_id::text WHERE v.product_id = ANY(v_pending_ids) AND ph.variation_id::text = ANY(v_var_ids_text)
      UNION ALL
      SELECT sc.product_id FROM public.product_supplier_codes sc WHERE sc.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.product_supplier_codes sc JOIN public.product_variations v ON v.id = sc.product_variation_id WHERE v.product_id = ANY(v_pending_ids) AND sc.product_variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT su.product_id FROM public.stock_unavailabilities su WHERE su.product_id = ANY(v_pending_ids) OR su.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT pa.product_id FROM public.product_analytics pa WHERE pa.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT dm.product_id FROM public.desire_matches dm WHERE dm.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT nr.product_id FROM public.ncm_product_reviews nr WHERE nr.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT pi.product_id FROM public.promotion_items pi WHERE pi.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT im.product_id FROM public.inbound_supplier_item_mappings im WHERE im.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT imc.product_id FROM public.inbound_supplier_item_mapping_components imc WHERE imc.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.composition_variation_items cvi JOIN public.product_variations v ON v.id = cvi.variation_id OR v.id = cvi.composition_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (cvi.variation_id = ANY(v_var_ids_uuid) OR cvi.composition_variation_id = ANY(v_var_ids_uuid))
      UNION ALL
      SELECT v.product_id FROM public.product_variations pv JOIN public.product_variations v ON v.id = pv.merged_to_variation_id WHERE v.product_id = ANY(v_pending_ids) AND pv.merged_to_variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT v.product_id FROM public.inventory_move_identity_audit a JOIN public.product_variations v ON v.id::text = a.variation_id::text WHERE v.product_id = ANY(v_pending_ids) AND a.variation_id::text = ANY(v_var_ids_text)
      UNION ALL
      SELECT v.product_id FROM public.catalog_identity_repair_log r JOIN public.product_variations v ON v.id::text = r.old_variation_id OR v.id::text = r.new_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (r.old_variation_id = ANY(v_var_ids_text) OR r.new_variation_id = ANY(v_var_ids_text))
      UNION ALL
      SELECT v.product_id FROM public.catalog_variation_repair_map r JOIN public.product_variations v ON v.id::text = r.old_variation_id OR v.id = r.new_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (r.old_variation_id = ANY(v_var_ids_text) OR r.new_variation_id = ANY(v_var_ids_uuid))
      UNION ALL
      SELECT v.product_id FROM public.post_share_tokens t JOIN public.product_variations v ON v.id::text = t.variation_id WHERE v.product_id = ANY(v_pending_ids) AND t.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid = ANY(v_pending_ids);

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
      );
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 6b: FKs dinâmicas extras (caso haja tabela nova referenciando public.products)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    FOR v_reference IN
      SELECT
        source_namespace.nspname AS schema_name,
        source_table.relname AS table_name,
        source_column.attname AS column_name,
        pg_catalog.format_type(source_column.atttypid, source_column.atttypmod) AS column_type
      FROM pg_catalog.pg_constraint AS foreign_key
      JOIN pg_catalog.pg_class AS source_table ON source_table.oid = foreign_key.conrelid
      JOIN pg_catalog.pg_namespace AS source_namespace ON source_namespace.oid = source_table.relnamespace
      CROSS JOIN LATERAL ROWS FROM (pg_catalog.unnest(foreign_key.conkey), pg_catalog.unnest(foreign_key.confkey)) AS fkc(source_attnum, target_attnum)
      JOIN pg_catalog.pg_attribute AS source_column ON source_column.attrelid = foreign_key.conrelid AND source_column.attnum = fkc.source_attnum
      WHERE foreign_key.contype = 'f'
        AND foreign_key.confrelid = 'public.products'::regclass
        AND source_namespace.nspname = 'public'
        AND source_table.relname NOT IN (
          'product_variations', 'product_categories', 'product_images',
          'goods_receipt_items', 'product_analytics', 'desire_matches',
          'product_price_history', 'inbound_invoice_items', 'product_supplier_codes',
          'stock_unavailabilities', 'composition_variation_items', 'ncm_product_reviews',
          'promotion_items', 'inbound_supplier_item_mappings', 'inbound_supplier_item_mapping_components'
        )
        AND fkc.target_attnum = (
          SELECT id_col.attnum FROM pg_catalog.pg_attribute AS id_col
          WHERE id_col.attrelid = 'public.products'::regclass AND id_col.attname = 'id' AND NOT id_col.attisdropped
        )
    LOOP
      EXIT WHEN pg_catalog.cardinality(v_pending_ids) = 0;
      EXECUTE pg_catalog.format(
        'SELECT COALESCE(pg_catalog.array_agg(DISTINCT %1$I::uuid), ARRAY[]::uuid[]) FROM %2$I.%3$I WHERE %1$I = ANY($1::%4$s[])',
        v_reference.column_name, v_reference.schema_name, v_reference.table_name, v_reference.column_type
      )
      INTO v_matched_ids
      USING v_pending_ids;

      FOREACH v_id IN ARRAY v_matched_ids LOOP
        v_reasons := v_reasons || pg_catalog.jsonb_build_object(
          v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
        );
      END LOOP;
      IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
        v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
      END IF;
    END LOOP;
  END IF;

  -- Passo 6c-1: Aplica variação hits já encontrados em Passo 3b/5b (zero I/O adicional)
  IF pg_catalog.cardinality(v_pending_ids) > 0
     AND (pg_catalog.cardinality(v_deferred_order_var_hits) > 0 OR pg_catalog.cardinality(v_deferred_doc_var_hits) > 0) THEN
    SELECT COALESCE(pg_catalog.array_agg(u), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM pg_catalog.unnest(v_pending_ids) AS u
    WHERE u = ANY(v_deferred_order_var_hits) OR u = ANY(v_deferred_doc_var_hits);

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
      );
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 6c-2: Varredura enxuta nas tabelas/snapshots restantes (sem re-varrer orders/invoices/purchases/receipts nem view audit!)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    WITH remaining_ids AS (
      SELECT u AS uid, u AS pid FROM pg_catalog.unnest(v_pending_ids) AS u
      UNION ALL
      SELECT v.id AS uid, v.product_id AS pid FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids)
    ),
    rx_build AS (
      SELECT
        '(' || pg_catalog.string_agg(DISTINCT uid::text, '|') || ')' AS rx,
        pg_catalog.array_agg(DISTINCT uid) AS all_uids,
        pg_catalog.array_agg(DISTINCT uid::text) AS all_texts
      FROM remaining_ids
    ),
    raw_hits AS (
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid AS hit_uid
      FROM public.goods_receipt_items AS item
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(item.item_snapshot::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.purchase_items AS item
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(item.item_snapshot::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.catalog_identity_repair_log AS r
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(pg_catalog.to_jsonb(r)::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.catalog_variation_repair_map AS r
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(pg_catalog.to_jsonb(r)::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.post_share_tokens AS s
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(pg_catalog.to_jsonb(s)::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT move.id
      FROM public.inventory_moves AS move
      CROSS JOIN rx_build AS rb
      WHERE move.id = ANY(rb.all_uids)
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.inbound_invoice_items AS item
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(item.raw_item::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(doc.body, rb.rx, 'g'))[1]::uuid
      FROM public.order_items AS item
      CROSS JOIN rx_build AS rb
      CROSS JOIN LATERAL (SELECT COALESCE(item.item_snapshot::text, '') AS body OFFSET 0) AS doc
      WHERE doc.body ~ rb.rx
    )
    SELECT COALESCE(pg_catalog.array_agg(DISTINCT ri.pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM raw_hits AS rh
    JOIN remaining_ids AS ri ON ri.uid = rh.hit_uid;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
      );
    END LOOP;
  END IF;

  -- Retorna preservando exatamente a ordem dos IDs de entrada
  FOREACH v_id IN ARRAY p_product_ids LOOP
    IF v_id IS NULL THEN
      v_reason := 'ID do produto não informado.';
    ELSE
      v_reason := v_reasons ->> v_id::text;
    END IF;
    product_id := v_id;
    can_trash := (v_reason IS NULL);
    trash_block_reason := v_reason;
    RETURN NEXT;
  END LOOP;
END;
$function$;

COMMIT;
