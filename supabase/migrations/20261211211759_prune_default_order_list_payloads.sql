-- Skip JSON decoding for orders already excluded from the default sales page.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '6s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.list_order_page_ids(jsonb,integer,integer,text)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '47e23a1451605be773f447ea067f38ba' THEN
    RAISE EXCEPTION 'Order list definition changed since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.list_order_page_ids(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 15, p_mode text DEFAULT 'erp'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
DECLARE
  v_filters jsonb := COALESCE(p_filters, '{}'::jsonb);
  v_rules jsonb;
  v_rule jsonb;
  v_column text;
  v_order text := '';
  v_columns text[] := ARRAY['id', 'created_at', 'x_total'];
  v_projection text;
  v_order_data text := 'o.order_data';
  v_orders_source text := 'public.orders AS o';
  v_default_list_filters constant jsonb := '{
    "orderType": "sale",
    "dateRange": {"start": "", "end": ""},
    "dateType": "personalizado",
    "customerName": "",
    "productName": "",
    "status": "",
    "isBudgetView": false,
    "isAssistanceView": false,
    "isReturnView": false,
    "seller": "",
    "valueRange": {"min": 0, "max": 1000000},
    "sortBy": "date",
    "sortOrder": "desc",
    "multiSort": [{"key": "date", "order": "desc"}],
    "searchId": "",
    "showTrash": false,
    "isDraft": false,
    "showTestOrders": false,
    "mobileSearch": "",
    "mobileStatus": "all"
  }'::jsonb;
  v_limit integer := LEAST(15, GREATEST(1, COALESCE(p_page_size, 15)));
  v_offset bigint := (GREATEST(1, COALESCE(p_page, 1))::bigint - 1) * LEAST(15, GREATEST(1, COALESCE(p_page_size, 15)));
  v_result jsonb;
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('erp', 'mobile') THEN
    RAISE EXCEPTION 'Modo de listagem de pedidos inválido' USING ERRCODE = '22023';
  END IF;

  IF p_mode = 'mobile' THEN
    v_order := 'r.created_at DESC, r.id ASC';
  ELSE
    v_rules := v_filters->'multiSort';
    IF pg_catalog.jsonb_typeof(v_rules) IS DISTINCT FROM 'array' OR v_rules = '[]'::jsonb THEN
      v_rules := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'key', COALESCE(NULLIF(v_filters->>'sortBy', ''), 'date'),
        'order', COALESCE(NULLIF(v_filters->>'sortOrder', ''), 'desc')
      ));
    END IF;
    FOR v_rule IN
      SELECT value FROM pg_catalog.jsonb_array_elements(v_rules) WITH ORDINALITY AS rules(value, ordinal)
      WHERE ordinal <= 6 ORDER BY ordinal
    LOOP
      v_column := CASE v_rule->>'key'
        WHEN 'customer' THEN 'x_customer'
        WHEN 'totalValue' THEN 'x_total'
        WHEN 'status' THEN 'x_status'
        WHEN 'deliveryDate' THEN 'x_delivery_date'
        WHEN 'id' THEN 'id'
        WHEN 'createdAt' THEN 'created_at'
        ELSE 'x_date'
      END;
      v_order := v_order || pg_catalog.format('r.%I', v_column)
        || CASE WHEN v_rule->>'order' = 'asc' THEN ' ASC, ' ELSE ' DESC, ' END;
      IF NOT (v_column = ANY(v_columns)) THEN
        v_columns := pg_catalog.array_append(v_columns, v_column);
      END IF;
    END LOOP;
    v_order := v_order || 'r.created_at DESC, r.id ASC';
  END IF;

  -- Keep only the columns needed for totals and the requested ordering in the filtered set.
  SELECT pg_catalog.string_agg(pg_catalog.format('n.%I', col.name), ', ' ORDER BY col.ordinal)
  INTO v_projection
  FROM pg_catalog.unnest(v_columns) WITH ORDINALITY AS col(name, ordinal);

  -- Reuse the decoded JSONB on broad sales lists. Selective filters keep their original plan
  -- so they can reject rows before reading the larger JSONB document.
  IF v_filters <@ v_default_list_filters THEN
    v_order_data := 'payload.order_data';
    v_orders_source := $source$
      public.orders AS o
      CROSS JOIN LATERAL (
        -- An empty path returns the complete JSONB value. OFFSET keeps it from being expanded into each expression.
        SELECT o.order_data #> '{}'::text[] AS order_data
        -- Reject known exclusions before decoding the document. Missing columns
        -- still use the JSON fallbacks in the full filter below.
        WHERE o.deleted IS NOT TRUE
          AND (NULLIF(o.order_type, '') IS NULL OR CASE
            WHEN $4 = 'erp' AND $1->>'orderType' = 'sale' THEN o.order_type = 'sale'
            ELSE o.order_type NOT IN ('budget', 'assistance', 'return')
          END)
        OFFSET 0
      ) AS payload
    $source$;
  END IF;

  EXECUTE pg_catalog.format($query$
    WITH normalized AS NOT MATERIALIZED (
      SELECT o.id, o.created_at, %3$s AS order_data, o.order_number, o.customer_name, o.notes, o.order_index, o.items,
        COALESCE(NULLIF(o.customer_name, ''), %3$s#>>'{customerData,fullName}', '') AS x_customer,
        COALESCE(NULLIF(o.seller_name, ''), %3$s->>'seller', '') AS x_seller,
        COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(%3$s->>'status', ''), 'draft') AS x_status,
        COALESCE(NULLIF(o.order_type, ''), NULLIF(%3$s->>'orderType', ''), 'sale') AS x_type,
        COALESCE(NULLIF(o.order_type, ''), NULLIF(%3$s->>'orderType', ''), NULLIF(%3$s->>'order_type', ''), 'sale') AS x_mobile_type,
        COALESCE(o.deleted, pg_catalog.lower(COALESCE(%3$s->>'deleted', 'false')) = 'true') AS x_deleted,
        COALESCE(o.total_amount,
          CASE WHEN COALESCE(%3$s->>'totalAmount', %3$s->>'total', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
            THEN COALESCE(%3$s->>'totalAmount', %3$s->>'total')::numeric ELSE 0 END) AS x_total,
        public.order_list_date_key(%3$s->>'date', o.created_at) AS x_date,
        COALESCE(o.scheduled_date::text, %3$s#>>'{shipping,scheduling,date}', '') AS x_delivery_date,
        COALESCE(NULLIF(o.delivery_method, ''), %3$s#>>'{shipping,deliveryMethod}', %3$s#>>'{shipping,deliveryType}', '') AS x_delivery_method
      FROM %4$s
      WHERE o.id IS NOT NULL
        AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
          (pg_catalog.jsonb_typeof(%3$s) = 'object' AND %3$s <> '{}'::jsonb))
    ), filtered AS MATERIALIZED (
      SELECT %2$s
      FROM normalized AS n
      WHERE
        CASE WHEN $4 = 'mobile' THEN NOT n.x_deleted AND pg_catalog.lower(COALESCE(n.order_data->>'deleted', 'false')) <> 'true'
             WHEN $1->>'showTrash' = 'true' THEN n.x_deleted
             ELSE NOT n.x_deleted AND ($1->>'isDraft' IS DISTINCT FROM 'true' OR n.x_status = 'draft') END
        AND ($1->>'showTestOrders' = 'true' OR NOT public.order_list_is_test(n.id, n.order_number, n.customer_name, n.notes, n.order_data))
        AND CASE
          WHEN $4 = 'mobile' AND $1->>'mobileStatus' = 'assistencias' THEN n.x_mobile_type = 'assistance'
          WHEN $4 = 'mobile' AND COALESCE(NULLIF($1->>'orderType', ''), 'sale') = 'sale'
            THEN n.x_mobile_type NOT IN ('budget', 'assistance', 'return')
          WHEN $4 = 'mobile' THEN n.x_mobile_type = $1->>'orderType'
          WHEN $1->>'includeAllTypes' = 'true' THEN true
          WHEN $1->>'isBudgetView' = 'true' THEN n.x_type = 'budget'
          WHEN $1->>'isAssistanceView' = 'true' THEN n.x_type = 'assistance'
          WHEN $1->>'isReturnView' = 'true' THEN n.x_type = 'return'
          WHEN COALESCE($1->>'orderType', '') <> '' THEN n.x_type = $1->>'orderType'
          ELSE n.x_type NOT IN ('budget', 'assistance', 'return') END
        AND CASE WHEN $4 = 'mobile' THEN
          CASE COALESCE($1->>'mobileStatus', 'all')
            WHEN 'agendados' THEN pg_catalog.lower(n.x_status) LIKE ANY (ARRAY['%%scheduled%%','%%agendad%%'])
            WHEN 'concluidos' THEN pg_catalog.lower(public.immutable_unaccent(n.x_status)) LIKE ANY (ARRAY['%%fulfilled%%','%%atendid%%','%%concluid%%','%%entreg%%','%%finaliz%%','%%completed%%'])
            WHEN 'cancelados' THEN pg_catalog.lower(n.x_status) LIKE ANY (ARRAY['%%cancelled%%','%%canceled%%','%%cancelad%%'])
            WHEN 'rascunhos' THEN pg_catalog.lower(n.x_status) LIKE ANY (ARRAY['%%draft%%','%%rascunh%%'])
            WHEN 'retiradas' THEN pg_catalog.lower(n.x_delivery_method) LIKE ANY (ARRAY['%%pickup%%','%%retirada%%'])
            ELSE true END
          ELSE CASE WHEN pg_catalog.jsonb_typeof($1->'statuses') = 'array'
              AND $1->'statuses' <> '[]'::jsonb THEN
                n.x_status IN (SELECT pg_catalog.jsonb_array_elements_text($1->'statuses'))
              ELSE COALESCE($1->>'status', '') = '' OR n.x_status = $1->>'status' END END
        AND (COALESCE($1->>'searchId', '') = '' OR n.id = $1->>'searchId')
        AND ($4 = 'mobile' OR COALESCE($1->>'customerName', '') = ''
          OR public.order_list_matches_words(n.x_customer, $1->>'customerName'))
        AND ($4 = 'mobile' OR COALESCE($1->>'seller', '') = ''
          OR public.order_list_matches_words(n.x_seller, $1->>'seller'))
        AND CASE $1->>'customerContactMode'
          WHEN 'strict' THEN
            (COALESCE($1->>'customerExactName', '') = '' OR
              public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim(n.x_customer))) =
              public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim($1->>'customerExactName'))))
            AND (COALESCE($1->>'customerPhone', '') = '' OR COALESCE(n.order_data#>>'{customerData,phone}', '') = $1->>'customerPhone')
            AND (COALESCE($1->>'customerEmail', '') = '' OR COALESCE(n.order_data#>>'{customerData,email}', '') = $1->>'customerEmail')
          WHEN 'any' THEN
            (COALESCE($1->>'customerExactName', '') <> '' AND
              public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim(n.x_customer))) =
              public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim($1->>'customerExactName'))))
            OR (COALESCE($1->>'customerPhone', '') <> '' AND n.order_data#>>'{customerData,phone}' = $1->>'customerPhone')
            OR (COALESCE($1->>'customerEmail', '') <> '' AND n.order_data#>>'{customerData,email}' = $1->>'customerEmail')
          ELSE true END
        AND ($4 = 'mobile' OR COALESCE($1->>'generalSearch', '') = ''
          OR public.order_list_matches_words(
          pg_catalog.concat_ws(' ', n.x_customer, n.order_number, n.order_index::text, n.id), $1->>'generalSearch')
          OR (pg_catalog.btrim(COALESCE($1->>'generalSearch', '')) ~ '^[0-9]+$'
            AND (n.order_index::text = COALESCE(NULLIF(pg_catalog.ltrim(pg_catalog.btrim($1->>'generalSearch'), '0'), ''), '0')
              OR (COALESCE(n.order_number, '') ~ '^[0-9]+$'
                AND COALESCE(NULLIF(pg_catalog.ltrim(n.order_number, '0'), ''), '0') =
                  COALESCE(NULLIF(pg_catalog.ltrim(pg_catalog.btrim($1->>'generalSearch'), '0'), ''), '0')))))
        AND ($4 <> 'mobile' OR COALESCE($1->>'mobileSearch', '') = ''
          OR public.order_list_matches_words(
          pg_catalog.concat_ws(' ', n.x_customer, n.order_number, n.order_index::text, n.id), $1->>'mobileSearch')
          OR (pg_catalog.btrim(COALESCE($1->>'mobileSearch', '')) ~ '^[0-9]+$'
            AND (n.order_index::text = COALESCE(NULLIF(pg_catalog.ltrim(pg_catalog.btrim($1->>'mobileSearch'), '0'), ''), '0')
              OR (COALESCE(n.order_number, '') ~ '^[0-9]+$'
                AND COALESCE(NULLIF(pg_catalog.ltrim(n.order_number, '0'), ''), '0') =
                  COALESCE(NULLIF(pg_catalog.ltrim(pg_catalog.btrim($1->>'mobileSearch'), '0'), ''), '0')))))
        AND ($4 = 'mobile' OR COALESCE($1#>>'{dateRange,start}', '') = '' OR COALESCE($1#>>'{dateRange,end}', '') = ''
          OR pg_catalog.left(n.x_date, 10) BETWEEN $1#>>'{dateRange,start}' AND $1#>>'{dateRange,end}')
        AND CASE WHEN $4 <> 'mobile' AND COALESCE($1#>>'{valueRange,min}', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
          THEN n.x_total >= ($1#>>'{valueRange,min}')::numeric ELSE true END
        AND CASE WHEN $4 <> 'mobile' AND COALESCE($1#>>'{valueRange,max}', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
          THEN n.x_total <= ($1#>>'{valueRange,max}')::numeric ELSE true END
        AND (COALESCE($1->>'productId', '') = ''
          OR EXISTS (SELECT 1 FROM public.order_items AS i WHERE i.order_id = n.id AND i.product_id::text = $1->>'productId')
          OR (NOT EXISTS (SELECT 1 FROM public.order_items AS i WHERE i.order_id = n.id)
            AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(
              CASE WHEN pg_catalog.jsonb_typeof(n.items) = 'array' AND n.items <> '[]'::jsonb THEN n.items
                   WHEN pg_catalog.jsonb_typeof(n.order_data->'items') = 'array' THEN n.order_data->'items'
                   ELSE '[]'::jsonb END) AS item(value)
              WHERE COALESCE(item.value->>'productId', item.value->>'product_id', '') = $1->>'productId')))
        AND ($4 = 'mobile' OR COALESCE($1->>'productName', '') = ''
          OR public.order_list_matches_words(n.order_data->>'assistanceDescription', $1->>'productName')
          OR EXISTS (SELECT 1 FROM public.order_items AS i WHERE i.order_id = n.id
            AND public.order_list_matches_words(COALESCE(NULLIF(i.description, ''), i.item_snapshot->>'description', ''), $1->>'productName'))
          OR (NOT EXISTS (SELECT 1 FROM public.order_items AS i WHERE i.order_id = n.id)
            AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(
              CASE WHEN pg_catalog.jsonb_typeof(n.items) = 'array' AND n.items <> '[]'::jsonb THEN n.items
                   WHEN pg_catalog.jsonb_typeof(n.order_data->'items') = 'array' THEN n.order_data->'items'
                   ELSE '[]'::jsonb END) AS item(value)
              WHERE public.order_list_matches_words(item.value->>'description', $1->>'productName'))))
    -- Select the page before ordering the JSON aggregate to avoid ranking the full set.
    ), selected AS (
      SELECT r.*
      FROM filtered AS r ORDER BY %1$s LIMIT $2 OFFSET $3
    ), totals AS (
      SELECT pg_catalog.count(*) AS total, COALESCE(pg_catalog.sum(x_total), 0) AS amount
      FROM filtered
    )
    SELECT pg_catalog.jsonb_build_object(
      'ids', COALESCE((SELECT pg_catalog.jsonb_agg(r.id ORDER BY %1$s) FROM selected AS r), '[]'::jsonb),
      'total', totals.total,
      'totalAmount', totals.amount
    )
    FROM totals
  $query$, v_order, v_projection, v_order_data, v_orders_source)
  INTO v_result USING v_filters, v_limit, v_offset, p_mode;

  RETURN v_result;
END;
$function$
