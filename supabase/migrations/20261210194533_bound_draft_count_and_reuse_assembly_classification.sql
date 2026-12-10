-- Reduce repeated work in the draft badge and scheduled assembly counters.
DO $guard$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.list_order_schedule_ids(text,jsonb,integer,integer)'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'b80897c7a37545b94740a0e67cd15f01' THEN
    RAISE EXCEPTION 'list_order_schedule_ids changed since the query plan review';
  END IF;

  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.notification_draft_order_count()'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'a3ebcad683230e099b2e3073cf7ec5af' THEN
    RAISE EXCEPTION 'notification_draft_order_count changed since the query plan review';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.notification_draft_order_count()
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
  -- The status index can step over repeats to find the few stored status keys.
  -- If the keys grow, use the distinct scan to preserve all legacy spellings.
  WITH RECURSIVE status_keys(status, position) AS (
    (
      SELECT first_order.status, 1
      FROM public.orders AS first_order
      WHERE first_order.status IS NOT NULL
      ORDER BY first_order.status
      LIMIT 1
    )
    UNION ALL
    SELECT next_status.status, previous.position + 1
    FROM status_keys AS previous
    CROSS JOIN LATERAL (
      SELECT next_order.status
      FROM public.orders AS next_order
      WHERE next_order.status > previous.status
      ORDER BY next_order.status
      LIMIT 1
    ) AS next_status
    WHERE previous.position < 32
  )
  SELECT pg_catalog.count(*)::bigint
  FROM public.orders AS o
  WHERE (
      o.status IS NULL
      OR o.status = ANY(
        CASE WHEN EXISTS (SELECT 1 FROM status_keys WHERE position = 32) THEN ARRAY(
          SELECT DISTINCT status_source.status
          FROM public.orders AS status_source
          WHERE pg_catalog.btrim(status_source.status) IN ('', 'draft')
        )
        ELSE ARRAY(
          SELECT status_source.status
          FROM status_keys AS status_source
          WHERE pg_catalog.btrim(status_source.status) IN ('', 'draft')
        )
        END
      )
    )
    AND o.id IS NOT NULL
    AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
      (pg_catalog.jsonb_typeof(o.order_data) = 'object' AND o.order_data <> '{}'::jsonb))
    AND NOT COALESCE(o.deleted, pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true')
    AND COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(o.order_data->>'status', ''), 'draft') = 'draft'
    AND NOT public.order_list_is_test(pg_catalog.jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'customer_name', o.customer_name,
      'notes', o.notes, 'order_data', o.order_data
    ));
$function$;

CREATE OR REPLACE FUNCTION public.list_order_schedule_ids(p_scope text, p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
DECLARE v_options jsonb; v_result jsonb;
BEGIN
  IF p_scope NOT IN ('erp_schedule','logistics','route','agenda','assembly_web','assembly_mobile') THEN
    RAISE EXCEPTION 'Escopo de consulta inválido' USING ERRCODE = '22023'; END IF;
  SELECT COALESCE(data->'deliveryHandlingOptions', '[]'::jsonb) || COALESCE(data->'pickupHandlingOptions', '[]'::jsonb)
    INTO v_options FROM public.settings WHERE id = 'app';
  v_options := COALESCE(v_options, '[]'::jsonb);
  -- Keep the larger JSONB values in separate columns so the intermediate set
  -- can retain their stored representation.
  WITH candidates AS MATERIALIZED (
    SELECT o.id, o.created_at,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN row_fields END AS row_fields,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN o.order_data END AS order_data,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN o.items END AS items
    FROM public.orders AS o
    CROSS JOIN LATERAL (
      -- Reuse the decoded value for filters without expanding the stored candidate columns.
      SELECT o.order_data #> '{}'::text[] AS order_data
      OFFSET 0
    ) AS decoded
    CROSS JOIN LATERAL (
      SELECT pg_catalog.lower(COALESCE(NULLIF(o.status, ''), decoded.order_data->>'status', '')) AS status_key,
        COALESCE(NULLIF(o.order_type, ''), decoded.order_data->>'orderType', 'sale') AS type_key,
        decoded.order_data #> '{shipping,scheduling}' AS scheduling,
        pg_catalog.to_jsonb(o.scheduled_date) #>> '{}' AS scheduled_date_key
    ) AS base
    -- Match the fields and types in the original JSON passed to the matcher.
    CROSS JOIN LATERAL (
      SELECT o.id, o.order_number, o.order_index, o.customer_name, o.notes,
        o.order_type, o.status, o.deleted, o.delivery_method, o.delivery_status,
        o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time
    ) AS row_fields
    CROSS JOIN LATERAL (
      SELECT pg_catalog.jsonb_build_object(
        'id', o.id, 'order_number', o.order_number, 'order_index', o.order_index,
        'customer_name', o.customer_name, 'notes', o.notes,
        'order_type', o.order_type, 'status', o.status, 'deleted', o.deleted,
        'delivery_method', o.delivery_method, 'delivery_status', o.delivery_status,
        'scheduled_date', o.scheduled_date, 'scheduled_start_time', o.scheduled_start_time,
        'scheduled_end_time', o.scheduled_end_time, 'items', o.items, 'order_data', decoded.order_data
      ) AS value
    ) AS payload
    WHERE o.deleted IS NOT TRUE AND (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'
      AND CASE
        WHEN base.status_key LIKE '%cancel%' THEN false
        WHEN p_scope = 'erp_schedule' AND (
          base.type_key = 'budget' OR base.status_key NOT IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido')
        ) THEN false
        WHEN p_scope = 'agenda' AND (
          base.status_key NOT IN ('scheduled','draft','agendado','rascunho') OR p_filters->>'kind' = 'events'
        ) THEN false
        -- The ERP date resolver prefers the normalized column for a single schedule.
        -- Leave appointments, pending dates, alternatives and legacy formats to the matcher.
        WHEN p_scope = 'erp_schedule'
          AND ((COALESCE(p_filters->>'startDate', '') <> '' AND base.scheduled_date_key < p_filters->>'startDate')
            OR (COALESCE(p_filters->>'endDate', '') <> '' AND base.scheduled_date_key > p_filters->>'endDate'))
          AND base.scheduled_date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          AND pg_catalog.jsonb_typeof(base.scheduling) = 'object'
          AND COALESCE(base.scheduling->>'pendingScheduling', 'false') <> 'true'
          AND pg_catalog.jsonb_typeof(base.scheduling->'appointments') IS DISTINCT FROM 'array'
          AND (pg_catalog.jsonb_typeof(base.scheduling->'alternatives') IS DISTINCT FROM 'array'
            OR base.scheduling->'alternatives' = '[]'::jsonb)
        THEN false
        ELSE public.order_schedule_matches(payload.value, p_scope,
          CASE WHEN p_scope = 'route' THEN COALESCE(p_filters, '{}'::jsonb) - 'dateScope'
            WHEN p_scope IN ('assembly_web','assembly_mobile') THEN COALESCE(p_filters, '{}'::jsonb) - 'location' - 'dateScope'
            ELSE COALESCE(p_filters, '{}'::jsonb) END, v_options)
      END
  ), candidate_rows AS NOT MATERIALIZED (
    SELECT c.id, c.created_at,
      CASE WHEN pg_catalog.jsonb_typeof(payload.value #> '{order_data,items}') = 'array'
        THEN payload.value - 'items'
        ELSE payload.value END AS row
    FROM candidates AS c
    CROSS JOIN LATERAL (
      -- Rebuild the payload once for each consumer row that needs it.
      SELECT pg_catalog.to_jsonb(c.row_fields) || pg_catalog.jsonb_build_object('order_data', c.order_data, 'items', c.items) AS value
      OFFSET 0
    ) AS payload
  ), matched AS MATERIALIZED (
    SELECT id, created_at FROM candidate_rows c
    WHERE CASE
      -- The first pass already used these exact filters and a STABLE matcher.
      WHEN p_scope = 'route'
        AND COALESCE(p_filters, '{}'::jsonb) - 'dateScope' = COALESCE(p_filters, '{}'::jsonb) THEN true
      WHEN p_scope IN ('assembly_web','assembly_mobile')
        AND COALESCE(p_filters, '{}'::jsonb) - 'location' - 'dateScope' = COALESCE(p_filters, '{}'::jsonb) THEN true
      WHEN p_scope IN ('route','assembly_web','assembly_mobile')
        THEN public.order_schedule_matches(c.row, p_scope, COALESCE(p_filters, '{}'::jsonb), v_options)
      ELSE true END
  ), selected AS (
    SELECT id, created_at FROM matched ORDER BY created_at DESC, id ASC
    LIMIT LEAST(100, GREATEST(1, COALESCE(p_page_size, 100)))
    OFFSET (GREATEST(1, COALESCE(p_page, 1))::bigint - 1) * LEAST(100, GREATEST(1, COALESCE(p_page_size, 100)))
  ), assembly_sources AS (
    SELECT c.id, c.row,
      CASE WHEN pg_catalog.jsonb_typeof(c.row#>'{order_data,shipping,scheduling,appointments}') = 'array'
        THEN c.row#>'{order_data,shipping,scheduling,appointments}'
        WHEN pg_catalog.jsonb_typeof(c.row#>'{shipping,scheduling,appointments}') = 'array'
        THEN c.row#>'{shipping,scheduling,appointments}' ELSE NULL END AS appointments
    FROM candidate_rows c WHERE p_scope IN ('assembly_web', 'assembly_mobile')
  ), assembly_items AS (
    SELECT c.id, c.row, i.value AS item, a.value AS appointment
    FROM assembly_sources AS c
    CROSS JOIN LATERAL (
      -- A legacy order has one item list without an appointment. Orders with an
      -- appointment array contribute only items linked to matching appointments.
      SELECT NULL::jsonb AS value WHERE c.appointments IS NULL
      UNION ALL
      SELECT a.value
      FROM pg_catalog.jsonb_array_elements(COALESCE(c.appointments, '[]'::jsonb)) AS a(value)
      WHERE public.order_schedule_appointment_matches(c.row, p_scope,
        COALESCE(p_filters, '{}'::jsonb) - 'location' - 'dateScope', v_options, a.value)
    ) AS a
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
      CASE WHEN pg_catalog.jsonb_typeof(c.row#>'{order_data,items}') = 'array' THEN c.row#>'{order_data,items}'
        WHEN pg_catalog.jsonb_typeof(c.row->'items') = 'array' THEN c.row->'items' ELSE '[]'::jsonb END
    ) AS i(value)
    WHERE a.value IS NULL
      OR COALESCE(a.value->'itemIds', '[]'::jsonb) ? COALESCE(NULLIF(i.value->>'orderItemId', ''), i.value->>'id', '')
      OR COALESCE(a.value->'itemQuantities', '{}'::jsonb) ? COALESCE(NULLIF(i.value->>'orderItemId', ''), i.value->>'id', '')
  ), assembly_kinds AS MATERIALIZED (
    -- Keep only kind and date so the counters share a single classification per item.
    SELECT public.order_assembly_kind(CASE
      WHEN c.appointment->'itemHandlings' ? COALESCE(NULLIF(c.item->>'orderItemId', ''), c.item->>'id', '')
        THEN COALESCE(c.appointment->'itemHandlings'->COALESCE(NULLIF(c.item->>'orderItemId', ''), c.item->>'id', '')->>'handlingType', '')
      ELSE COALESCE(NULLIF(c.item->>'handlingType', ''), NULLIF(c.item->>'handling', ''),
        NULLIF(c.row#>>'{order_data,handlingType}', ''), NULLIF(c.row#>>'{order_data,handling}', ''), NULLIF(c.row#>>'{order_data,deliveryType}', ''),
        c.row#>>'{order_data,shipping,handlingType}', c.row#>>'{order_data,shipping,handling}', '') END, v_options) AS kind,
      CASE WHEN c.appointment IS NOT NULL THEN public.order_schedule_appointment_date(c.row, c.appointment, false, p_scope = 'assembly_mobile')
        WHEN p_scope = 'assembly_mobile' THEN public.order_schedule_date_value(COALESCE(NULLIF(c.row#>>'{order_data,shipping,scheduling,date}', ''),
          NULLIF(c.row#>>'{order_data,shipping,scheduling,startDate}', ''), c.row->>'scheduled_date', c.row->>'date', c.row#>>'{order_data,shipping,scheduledDate}'))
        ELSE public.order_operational_schedule_date(c.row, false, false) END AS date
    FROM assembly_items c
    WHERE public.order_list_matches_words(pg_catalog.concat_ws(' ',
      c.id, c.row->>'customer_name', c.row#>>'{order_data,customerData,fullName}', c.row#>>'{order_data,customerData,name}', c.row#>>'{order_data,customerName}',
      c.row->>'order_number', pg_catalog.lpad(c.row->>'order_index', 6, '0'), 'PEDIDO', c.item->>'description', c.item->>'name', c.item->>'observation', c.item->>'observations'), p_filters->>'search')
  ), route_candidates AS MATERIALIZED (
    SELECT c.row,
      CASE
        WHEN pg_catalog.jsonb_typeof(c.row#>'{order_data,shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{order_data,shipping,scheduling,appointments}'
        WHEN pg_catalog.jsonb_typeof(c.row#>'{shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{shipping,scheduling,appointments}'
        ELSE NULL END AS appointments
    FROM candidate_rows c WHERE p_scope = 'route'
  ), route_dates AS MATERIALIZED (
    SELECT public.order_schedule_appointment_date(rc.row, a.value, false, true) AS date
    FROM route_candidates rc
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(COALESCE(rc.appointments, '[]'::jsonb)) a(value)
    WHERE rc.appointments IS NOT NULL AND public.order_schedule_appointment_matches(
      rc.row, 'route', COALESCE(p_filters, '{}'::jsonb) - 'dateScope', v_options, a.value)
    UNION ALL
    SELECT public.order_operational_schedule_date(rc.row, false, true) AS date
    FROM route_candidates rc
    WHERE rc.appointments IS NULL AND public.order_schedule_matches(
      rc.row, 'route', COALESCE(p_filters, '{}'::jsonb) - 'dateScope', v_options)
  )
  SELECT pg_catalog.jsonb_build_object('ids', COALESCE((SELECT pg_catalog.jsonb_agg(id ORDER BY created_at DESC, id) FROM selected), '[]'::jsonb),
    'total', (SELECT pg_catalog.count(*) FROM matched),
    'counts', CASE WHEN p_scope IN ('assembly_web','assembly_mobile') THEN
      (SELECT pg_catalog.jsonb_build_object(
        'all', pg_catalog.count(*) FILTER (WHERE kind <> '' AND (COALESCE(p_filters->>'dateScope', '') = '' OR
          (p_filters->>'dateScope' = 'today' AND date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'next_days' AND date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')))),
        'internal', pg_catalog.count(*) FILTER (WHERE kind = 'internal' AND (COALESCE(p_filters->>'dateScope', '') = '' OR
          (p_filters->>'dateScope' = 'today' AND date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'next_days' AND date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')))),
        'outside', pg_catalog.count(*) FILTER (WHERE kind = 'outside' AND (COALESCE(p_filters->>'dateScope', '') = '' OR
          (p_filters->>'dateScope' = 'today' AND date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')) OR
          (p_filters->>'dateScope' = 'next_days' AND date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')))),
        'today', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')),
        'tomorrow', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')),
        'next_days', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD'))
      ) FROM assembly_kinds)
      WHEN p_scope = 'route' THEN (SELECT pg_catalog.jsonb_build_object(
        'today', pg_catalog.count(*) FILTER (WHERE date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')),
        'tomorrow', pg_catalog.count(*) FILTER (WHERE date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD')),
        'next_days', pg_catalog.count(*) FILTER (WHERE date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD'))
      ) FROM route_dates) ELSE '{}'::jsonb END) INTO v_result;
  RETURN v_result;
END;
$function$;
