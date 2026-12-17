BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

-- 1. IMMUTABLE helper + partial covering index for app_notifications feed
CREATE OR REPLACE FUNCTION public.test_artifact_data_unwrapped(p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_data jsonb := p_data;
  v_text text;
  v_note jsonb;
BEGIN
  IF pg_catalog.jsonb_typeof(v_data->'testArtifact') = 'object' THEN
    RETURN public.test_artifact_project(v_data->'testArtifact');
  END IF;
  IF pg_catalog.jsonb_typeof(v_data#>'{technical_specs,testArtifact}') = 'object' THEN
    RETURN public.test_artifact_project(v_data#>'{technical_specs,testArtifact}');
  END IF;
  IF pg_catalog.jsonb_typeof(v_data#>'{full_address,testArtifact}') = 'object' THEN
    RETURN public.test_artifact_project(v_data#>'{full_address,testArtifact}');
  END IF;
  IF pg_catalog.jsonb_typeof(v_data#>'{address,testArtifact}') = 'object' THEN
    RETURN public.test_artifact_project(v_data#>'{address,testArtifact}');
  END IF;
  IF pg_catalog.jsonb_typeof(v_data#>'{attributes,testArtifact}') = 'object' THEN
    RETURN public.test_artifact_project(v_data#>'{attributes,testArtifact}');
  END IF;

  FOREACH v_text IN ARRAY ARRAY[v_data->>'notes', v_data->>'observation'] LOOP
    IF v_text IS NULL OR pg_catalog.left(pg_catalog.ltrim(v_text, E' \t\n\r'), 1) <> '{' THEN
      CONTINUE;
    END IF;
    BEGIN
      v_note := v_text::jsonb;
      IF pg_catalog.jsonb_typeof(v_note->'testArtifact') = 'object' THEN
        RETURN public.test_artifact_project(v_note->'testArtifact');
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN NULL;
    END;
  END LOOP;
  RETURN public.test_artifact_project(v_data);
END;
$function$;

CREATE OR REPLACE FUNCTION public.test_artifact_payload_is_test(p_data jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT COALESCE(p_data ->> 'is_test', 'false') = 'true'
    OR COALESCE(p_data ->> 'isTest', 'false') = 'true'
    OR COALESCE(public.test_artifact_data_unwrapped(p_data) ->> 'is_test', 'false') = 'true';
$function$;

CREATE INDEX IF NOT EXISTS idx_app_notifications_visible_feed
  ON public.app_notifications (created_at DESC, id ASC)
  INCLUDE (order_id, title, message, type, schedule_text, read)
  WHERE NOT public.test_artifact_payload_is_test(order_data);

-- Tiny partial fallback index for rare orders without order_number and without status (0 rows currently)
CREATE INDEX IF NOT EXISTS idx_orders_live_legacy_empty_cols
  ON public.orders (id)
  WHERE deleted IS NOT TRUE
    AND order_number IS NULL
    AND status IS NULL;

CREATE OR REPLACE FUNCTION public.list_app_notification_summaries(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(n) ORDER BY n.created_at DESC, n.id), '[]'::jsonb)
  FROM (
    SELECT a.id, a.order_id, a.title, a.message, a.type, a.schedule_text, a.read, a.created_at
    FROM public.app_notifications AS a
    WHERE NOT public.test_artifact_payload_is_test(a.order_data)
    ORDER BY a.created_at DESC, a.id
    LIMIT LEAST(50, GREATEST(1, COALESCE(p_limit, 50)))
  ) AS n;
$function$;

-- 2. Index-Only Scan draft counter
CREATE OR REPLACE FUNCTION public.notification_draft_order_count()
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
  SELECT (
    (
      SELECT pg_catalog.count(*)
      FROM public.orders AS o
      WHERE o.deleted IS NOT TRUE
        AND (o.status IS NULL OR pg_catalog.btrim(o.status) IN ('', 'draft'))
        AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data)
        AND o.deleted IS FALSE
        AND o.status = 'draft'
        AND o.id IS NOT NULL
        AND o.order_number IS NOT NULL
    ) +
    (
      SELECT pg_catalog.count(*)
      FROM public.orders AS o
      WHERE o.id IN (
        SELECT d.id
        FROM public.orders AS d
        WHERE d.deleted IS NOT TRUE
          AND (d.status IS NULL OR pg_catalog.btrim(d.status) IN ('', 'draft'))
          AND NOT public.order_list_is_test(d.id, d.order_number, d.customer_name, d.notes, d.order_data)
          AND (d.deleted IS NOT FALSE OR d.status IS DISTINCT FROM 'draft' OR d.order_number IS NULL)
      )
        AND o.id IS NOT NULL
        AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
          (pg_catalog.jsonb_typeof(o.order_data) = 'object' AND o.order_data <> '{}'::jsonb))
        AND NOT COALESCE(o.deleted, pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true')
        AND COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(o.order_data->>'status', ''), 'draft') = 'draft'
    )
  )::bigint;
$function$;

-- 3. Optimized list_order_page_ids avoiding full TOAST decoding and SET search_path call boundary
CREATE OR REPLACE FUNCTION public.list_order_page_ids(
  p_filters jsonb DEFAULT '{}'::jsonb,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 15,
  p_mode text DEFAULT 'erp'::text
)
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
  v_fast_cover boolean;
  v_need_date boolean := false;
  v_date_expr text;
  v_pre_where text := 'o.id IS NOT NULL';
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

  v_need_date := ('x_date' = ANY(v_columns))
    OR (p_mode <> 'mobile'
      AND COALESCE(v_filters#>>'{dateRange,start}', '') <> ''
      AND COALESCE(v_filters#>>'{dateRange,end}', '') <> '');

  SELECT pg_catalog.string_agg(pg_catalog.format('n.%I', col.name), ', ' ORDER BY col.ordinal)
  INTO v_projection
  FROM pg_catalog.unnest(v_columns) WITH ORDINALITY AS col(name, ordinal);

  IF COALESCE(v_filters->>'searchId', '') <> '' THEN
    v_pre_where := v_pre_where || ' AND o.id = $1->>''searchId''';
  END IF;

  IF p_mode = 'mobile' OR v_filters->>'showTrash' IS DISTINCT FROM 'true' THEN
    v_pre_where := v_pre_where || ' AND o.deleted IS NOT TRUE';
  ELSE
    v_pre_where := v_pre_where || ' AND (o.deleted IS TRUE OR o.deleted IS NULL)';
  END IF;

  IF v_filters->>'showTestOrders' IS DISTINCT FROM 'true' THEN
    v_pre_where := v_pre_where
      || ' AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data)';
  END IF;

  IF p_mode = 'mobile' THEN
    IF v_filters->>'mobileStatus' = 'assistencias' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = ''assistance'')';
    ELSIF COALESCE(NULLIF(v_filters->>'orderType', ''), 'sale') = 'sale' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type NOT IN (''budget'', ''assistance'', ''return''))';
    ELSE
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = $1->>''orderType'')';
    END IF;
  ELSIF v_filters->>'includeAllTypes' IS DISTINCT FROM 'true' THEN
    IF v_filters->>'isBudgetView' = 'true' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = ''budget'')';
    ELSIF v_filters->>'isAssistanceView' = 'true' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = ''assistance'')';
    ELSIF v_filters->>'isReturnView' = 'true' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = ''return'')';
    ELSIF COALESCE(v_filters->>'orderType', '') <> '' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type = $1->>''orderType'')';
    ELSE
      v_pre_where := v_pre_where || ' AND (NULLIF(o.order_type, '''') IS NULL OR o.order_type NOT IN (''budget'', ''assistance'', ''return''))';
    END IF;
  END IF;

  IF p_mode = 'erp' THEN
    IF v_filters->>'showTrash' IS DISTINCT FROM 'true' AND v_filters->>'isDraft' = 'true' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(pg_catalog.btrim(o.status), '''') IS NULL OR pg_catalog.btrim(o.status) = ''draft'')';
    END IF;
    IF pg_catalog.jsonb_typeof(v_filters->'statuses') = 'array' AND v_filters->'statuses' <> '[]'::jsonb THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(pg_catalog.btrim(o.status), '''') IS NULL OR pg_catalog.btrim(o.status) IN (SELECT pg_catalog.jsonb_array_elements_text($1->''statuses'')))';
    ELSIF COALESCE(v_filters->>'status', '') <> '' THEN
      v_pre_where := v_pre_where || ' AND (NULLIF(pg_catalog.btrim(o.status), '''') IS NULL OR pg_catalog.btrim(o.status) = $1->>''status'')';
    END IF;
    IF COALESCE(v_filters#>>'{valueRange,min}', '') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN
      v_pre_where := v_pre_where || ' AND (o.total_amount IS NULL OR o.total_amount >= ($1#>>''{valueRange,min}'')::numeric)';
    END IF;
    IF COALESCE(v_filters#>>'{valueRange,max}', '') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN
      v_pre_where := v_pre_where || ' AND (o.total_amount IS NULL OR o.total_amount <= ($1#>>''{valueRange,max}'')::numeric)';
    END IF;
  END IF;

  v_fast_cover := (p_mode = 'mobile' OR v_filters->>'showTrash' IS DISTINCT FROM 'true')
    AND (v_filters->>'showTestOrders' IS DISTINCT FROM 'true')
    AND COALESCE(v_filters->>'customerContactMode', '') NOT IN ('strict', 'any')
    AND COALESCE(v_filters->>'productId', '') = ''
    AND COALESCE(v_filters->>'productName', '') = '';

  IF v_need_date THEN
    v_date_expr := $date_sql$
      (
        SELECT CASE
          WHEN d.raw IS NULL THEN COALESCE(pg_catalog.replace(o.created_at::text, ' ', 'T'), '')
          WHEN pg_catalog.btrim(d.raw) ~ '^\d{1,2}/\d{1,2}/\d{4}' THEN
            pg_catalog.split_part(pg_catalog.split_part(d.raw, ', ', 1), '/', 3) || '-' ||
            pg_catalog.lpad(pg_catalog.split_part(d.raw, '/', 2), 2, '0') || '-' ||
            pg_catalog.lpad(pg_catalog.split_part(d.raw, '/', 1), 2, '0') ||
            CASE WHEN pg_catalog.strpos(d.raw, ', ') > 0
              THEN 'T' || pg_catalog.split_part(d.raw, ', ', 2) ELSE '' END
          ELSE COALESCE(NULLIF(pg_catalog.btrim(d.raw), ''), pg_catalog.replace(o.created_at::text, ' ', 'T'), '')
        END
        FROM (SELECT o.order_data ->> 'date' AS raw OFFSET 0) AS d
      )
    $date_sql$;
  ELSE
    v_date_expr := '''''::text';
  END IF;

  IF v_fast_cover THEN
    EXECUTE pg_catalog.format($query$
      WITH live_base AS NOT MATERIALIZED (
        SELECT o.id, o.created_at, o.order_number, o.customer_name, o.seller_name, o.order_index,
          o.status, o.order_type, o.deleted, o.total_amount, o.scheduled_date, o.delivery_method
        FROM public.orders AS o
        WHERE %3$s
          AND (o.order_number IS NOT NULL OR o.status IS NOT NULL)
        UNION ALL
        SELECT o.id, o.created_at, o.order_number, o.customer_name, o.seller_name, o.order_index,
          o.status, o.order_type, o.deleted, o.total_amount, o.scheduled_date, o.delivery_method
        FROM public.orders AS o
        WHERE o.deleted IS NOT TRUE
          AND o.order_number IS NULL
          AND o.status IS NULL
          AND %3$s
          AND pg_catalog.jsonb_typeof(o.order_data) = 'object'
          AND o.order_data <> '{}'::jsonb
      ), normalized AS NOT MATERIALIZED (
        SELECT o.id, o.created_at, o.order_number, o.customer_name, o.order_index,
          COALESCE(NULLIF(o.customer_name, ''),
            (SELECT sub.order_data#>>'{customerData,fullName}' FROM public.orders AS sub WHERE sub.id = o.id), '') AS x_customer,
          COALESCE(NULLIF(o.seller_name, ''),
            (SELECT sub.order_data->>'seller' FROM public.orders AS sub WHERE sub.id = o.id), '') AS x_seller,
          COALESCE(NULLIF(pg_catalog.btrim(o.status), ''),
            NULLIF((SELECT sub.order_data->>'status' FROM public.orders AS sub WHERE sub.id = o.id), ''), 'draft') AS x_status,
          COALESCE(NULLIF(o.order_type, ''),
            NULLIF((SELECT sub.order_data->>'orderType' FROM public.orders AS sub WHERE sub.id = o.id), ''), 'sale') AS x_type,
          COALESCE(NULLIF(o.order_type, ''),
            (SELECT COALESCE(NULLIF(sub.order_data->>'orderType', ''), NULLIF(sub.order_data->>'order_type', ''))
             FROM public.orders AS sub WHERE sub.id = o.id), 'sale') AS x_mobile_type,
          COALESCE(o.deleted,
            pg_catalog.lower(COALESCE((SELECT sub.order_data->>'deleted' FROM public.orders AS sub WHERE sub.id = o.id), 'false')) = 'true') AS x_deleted,
          COALESCE(o.total_amount,
            (SELECT CASE WHEN COALESCE(sub.order_data->>'totalAmount', sub.order_data->>'total', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
              THEN COALESCE(sub.order_data->>'totalAmount', sub.order_data->>'total')::numeric ELSE 0 END
             FROM public.orders AS sub WHERE sub.id = o.id)) AS x_total,
          %4$s AS x_date,
          COALESCE(o.scheduled_date::text,
            (SELECT sub.order_data#>>'{shipping,scheduling,date}' FROM public.orders AS sub WHERE sub.id = o.id), '') AS x_delivery_date,
          COALESCE(NULLIF(o.delivery_method, ''),
            (SELECT COALESCE(sub.order_data#>>'{shipping,deliveryMethod}', sub.order_data#>>'{shipping,deliveryType}')
             FROM public.orders AS sub WHERE sub.id = o.id), '') AS x_delivery_method
        FROM live_base AS o
      ), filtered AS MATERIALIZED (
        SELECT %2$s
        FROM normalized AS n
        WHERE
          CASE WHEN $4 = 'mobile' THEN NOT n.x_deleted
               ELSE NOT n.x_deleted AND ($1->>'isDraft' IS DISTINCT FROM 'true' OR n.x_status = 'draft') END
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
          AND ($4 = 'mobile' OR COALESCE($1->>'customerName', '') = ''
            OR public.order_list_matches_words(n.x_customer, $1->>'customerName'))
          AND ($4 = 'mobile' OR COALESCE($1->>'seller', '') = ''
            OR public.order_list_matches_words(n.x_seller, $1->>'seller'))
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
      ), selected AS (
        SELECT r.* FROM filtered AS r ORDER BY %1$s LIMIT $2 OFFSET $3
      ), totals AS (
        SELECT pg_catalog.count(*) AS total, COALESCE(pg_catalog.sum(x_total), 0) AS amount FROM filtered
      )
      SELECT pg_catalog.jsonb_build_object(
        'ids', COALESCE((SELECT pg_catalog.jsonb_agg(r.id ORDER BY %1$s) FROM selected AS r), '[]'::jsonb),
        'total', totals.total,
        'totalAmount', totals.amount
      ) FROM totals
    $query$, v_order, v_projection, v_pre_where, v_date_expr)
    INTO v_result USING v_filters, v_limit, v_offset, p_mode;

    RETURN v_result;
  END IF;

  EXECUTE pg_catalog.format($query$
    WITH normalized AS NOT MATERIALIZED (
      SELECT o.id, o.created_at, payload.order_data, o.order_number, o.customer_name, o.notes, o.order_index, o.items,
        COALESCE(NULLIF(o.customer_name, ''), payload.order_data#>>'{customerData,fullName}', '') AS x_customer,
        COALESCE(NULLIF(o.seller_name, ''), payload.order_data->>'seller', '') AS x_seller,
        COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(payload.order_data->>'status', ''), 'draft') AS x_status,
        COALESCE(NULLIF(o.order_type, ''), NULLIF(payload.order_data->>'orderType', ''), 'sale') AS x_type,
        COALESCE(NULLIF(o.order_type, ''), NULLIF(payload.order_data->>'orderType', ''), NULLIF(payload.order_data->>'order_type', ''), 'sale') AS x_mobile_type,
        COALESCE(o.deleted, pg_catalog.lower(COALESCE(payload.order_data->>'deleted', 'false')) = 'true') AS x_deleted,
        COALESCE(o.total_amount,
          CASE WHEN COALESCE(payload.order_data->>'totalAmount', payload.order_data->>'total', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
            THEN COALESCE(payload.order_data->>'totalAmount', payload.order_data->>'total')::numeric ELSE 0 END) AS x_total,
        CASE WHEN %4$L::boolean THEN
          CASE
            WHEN payload.raw_date IS NULL THEN COALESCE(pg_catalog.replace(o.created_at::text, ' ', 'T'), '')
            WHEN pg_catalog.btrim(payload.raw_date) ~ '^\d{1,2}/\d{1,2}/\d{4}' THEN
              pg_catalog.split_part(pg_catalog.split_part(payload.raw_date, ', ', 1), '/', 3) || '-' ||
              pg_catalog.lpad(pg_catalog.split_part(payload.raw_date, '/', 2), 2, '0') || '-' ||
              pg_catalog.lpad(pg_catalog.split_part(payload.raw_date, '/', 1), 2, '0') ||
              CASE WHEN pg_catalog.strpos(payload.raw_date, ', ') > 0
                THEN 'T' || pg_catalog.split_part(payload.raw_date, ', ', 2) ELSE '' END
            ELSE COALESCE(NULLIF(pg_catalog.btrim(payload.raw_date), ''), pg_catalog.replace(o.created_at::text, ' ', 'T'), '')
          END
        ELSE '' END AS x_date,
        COALESCE(o.scheduled_date::text, payload.order_data#>>'{shipping,scheduling,date}', '') AS x_delivery_date,
        COALESCE(NULLIF(o.delivery_method, ''), payload.order_data#>>'{shipping,deliveryMethod}', payload.order_data#>>'{shipping,deliveryType}', '') AS x_delivery_method
      FROM public.orders AS o
      CROSS JOIN LATERAL (
        SELECT doc.val AS order_data, doc.val ->> 'date' AS raw_date
        FROM (SELECT o.order_data #> '{}'::text[] AS val OFFSET 0) AS doc
        OFFSET 0
      ) AS payload
      WHERE %3$s
        AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
          (pg_catalog.jsonb_typeof(payload.order_data) = 'object' AND payload.order_data <> '{}'::jsonb))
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
    ), selected AS (
      SELECT r.* FROM filtered AS r ORDER BY %1$s LIMIT $2 OFFSET $3
    ), totals AS (
      SELECT pg_catalog.count(*) AS total, COALESCE(pg_catalog.sum(x_total), 0) AS amount FROM filtered
    )
    SELECT pg_catalog.jsonb_build_object(
      'ids', COALESCE((SELECT pg_catalog.jsonb_agg(r.id ORDER BY %1$s) FROM selected AS r), '[]'::jsonb),
      'total', totals.total,
      'totalAmount', totals.amount
    ) FROM totals
  $query$, v_order, v_projection, v_pre_where, v_need_date)
  INTO v_result USING v_filters, v_limit, v_offset, p_mode;

  RETURN v_result;
END;
$function$;

COMMIT;
