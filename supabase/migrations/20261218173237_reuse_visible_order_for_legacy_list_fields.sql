-- Resolve legacy values from the same visible order. The JSON is used
-- only by the non-materialized source, never stored in the page or totals.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '12s';

DO $migration$
DECLARE
  v_oid oid := 'public.list_order_page_ids(jsonb,integer,integer,text)'::pg_catalog.regprocedure;
  v_definition text;
  v_old_body text;
  v_body text;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(p.oid), p.prosrc
    INTO v_definition, v_old_body
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = v_oid
    AND NOT p.prosecdef AND p.provolatile = 's' AND NOT p.proisstrict
    AND p.proconfig = ARRAY['search_path=""', 'statement_timeout=20s']
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
    AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
    AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');

  v_body := pg_catalog.replace(v_old_body, E'\r\n', E'\n');
  IF pg_catalog.md5(v_body) IS DISTINCT FROM '6a782fbaaaf0262d9c01e256861ca021'
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint AS c
      WHERE c.conrelid = 'public.orders'::pg_catalog.regclass
        AND c.contype = 'p' AND c.convalidated AND NOT c.condeferrable
        AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (id)'
    )
  THEN
    RAISE EXCEPTION 'Review order list definition, privileges and primary key';
  END IF;

  -- The two UNION ALL arms keep the exact same eligibility predicates.
  -- Keep the no-date projection when neither sorting nor filtering by date.
  v_body := pg_catalog.replace(v_body,
    $old$(SELECT o.order_data ->> ''date'' OFFSET 0) AS raw_date$old$,
    $new$o.order_data ->> ''date'' AS raw_date$new$);
  v_body := pg_catalog.replace(v_body,
    $old$          %5$s$old$,
    $new$          %5$s, o.order_data$new$);
  v_body := pg_catalog.replace(v_body,
    $old$          COALESCE(NULLIF(o.customer_name, ''),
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
             FROM public.orders AS sub WHERE sub.id = o.id), '') AS x_delivery_method$old$,
    $new$          COALESCE(NULLIF(o.customer_name, ''),
            o.order_data#>>'{customerData,fullName}', '') AS x_customer,
          COALESCE(NULLIF(o.seller_name, ''),
            o.order_data->>'seller', '') AS x_seller,
          COALESCE(NULLIF(pg_catalog.btrim(o.status), ''),
            NULLIF(o.order_data->>'status', ''), 'draft') AS x_status,
          COALESCE(NULLIF(o.order_type, ''),
            NULLIF(o.order_data->>'orderType', ''), 'sale') AS x_type,
          COALESCE(NULLIF(o.order_type, ''),
            COALESCE(NULLIF(o.order_data->>'orderType', ''), NULLIF(o.order_data->>'order_type', '')), 'sale') AS x_mobile_type,
          COALESCE(o.deleted,
            pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true') AS x_deleted,
          COALESCE(o.total_amount,
            CASE WHEN COALESCE(o.order_data->>'totalAmount', o.order_data->>'total', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
              THEN COALESCE(o.order_data->>'totalAmount', o.order_data->>'total')::numeric ELSE 0 END) AS x_total,
          %4$s AS x_date,
          COALESCE(o.scheduled_date::text,
            o.order_data#>>'{shipping,scheduling,date}', '') AS x_delivery_date,
          COALESCE(NULLIF(o.delivery_method, ''),
            COALESCE(o.order_data#>>'{shipping,deliveryMethod}', o.order_data#>>'{shipping,deliveryType}'), '') AS x_delivery_method$new$);

  IF pg_catalog.md5(v_body) IS DISTINCT FROM '0f63ada0b8f9f7d288cdf41954541363' THEN
    RAISE EXCEPTION 'Unexpected transformation of list_order_page_ids';
  END IF;

  EXECUTE pg_catalog.replace(v_definition, v_old_body, v_body);
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p WHERE p.oid = v_oid)
      IS DISTINCT FROM '0f63ada0b8f9f7d288cdf41954541363' THEN
    RAISE EXCEPTION 'Installed order page definition differs from review';
  END IF;
END;
$migration$;
