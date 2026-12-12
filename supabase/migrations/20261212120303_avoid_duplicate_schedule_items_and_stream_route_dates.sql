-- Omit the fallback item list when the nested list is authoritative.
-- Keep only dates in the intermediate set for route counters.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '6s';

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES
      ('public.order_list_is_test(jsonb)'::pg_catalog.regprocedure, '8b22d8e9d2832681ca268f1b8e9e29c6'),
      ('public.test_artifact_data(jsonb)'::pg_catalog.regprocedure, '0e34246a9fd4aa055ef93826b71f6fe2'),
      ('public.test_artifact_is_test(jsonb)'::pg_catalog.regprocedure, 'c740954521912d40c939bfb8036edc42'),
      ('public.test_artifact_project(jsonb)'::pg_catalog.regprocedure, '3051ef01f69304360ecd890792d22da3'),
      ('public.order_schedule_matches(jsonb,text,jsonb,jsonb)'::pg_catalog.regprocedure, '659da9f2978e4b344f0a9f9228ec63df'),
      ('public.list_order_schedule_ids(text,jsonb,integer,integer,boolean)'::pg_catalog.regprocedure, '777d95a2a0db33c8d0b59f10e22af9a7'),
      ('public.order_schedule_appointment_matches(jsonb,text,jsonb,jsonb,jsonb)'::pg_catalog.regprocedure, '5e6725943480db409475cbf6cfe92515'),
      ('public.order_operational_schedule_date(jsonb,boolean,boolean,timestamp with time zone)'::pg_catalog.regprocedure, '637c8880e6d2e43b18c688abc796beab'),
      ('public.order_schedule_appointment_date(jsonb,jsonb,boolean,boolean,timestamp with time zone)'::pg_catalog.regprocedure, 'ffa0ac0f4dfa39c389d0d0aa8f6b15ce')
    ) expected(fn, body_hash)
    JOIN pg_catalog.pg_proc p ON p.oid = expected.fn
    WHERE pg_catalog.md5(p.prosrc) IS DISTINCT FROM expected.body_hash
  ) THEN
    RAISE EXCEPTION 'Schedule filters or artifact readers changed since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.list_order_schedule_ids(p_scope text, p_filters jsonb, p_page integer, p_page_size integer, p_all_ids boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
DECLARE v_options jsonb := '[]'::jsonb; v_result jsonb;
BEGIN
  IF p_scope NOT IN ('erp_schedule','logistics','route','agenda','assembly_web','assembly_mobile') THEN
    RAISE EXCEPTION 'Escopo de consulta inválido' USING ERRCODE = '22023'; END IF;
  IF p_scope IN ('assembly_web', 'assembly_mobile')
    OR (p_scope = 'erp_schedule' AND (p_filters->'types' ? 'assembly') IS NOT FALSE) THEN
    SELECT COALESCE(data->'deliveryHandlingOptions', '[]'::jsonb) || COALESCE(data->'pickupHandlingOptions', '[]'::jsonb)
      INTO v_options FROM public.settings WHERE id = 'app';
    v_options := COALESCE(v_options, '[]'::jsonb);
  END IF;
  -- Keep the larger JSONB values in separate columns so the intermediate set
  -- can retain their stored representation.
  WITH candidates AS MATERIALIZED (
    SELECT o.id, o.created_at,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN row_fields END AS row_fields,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN o.order_data END AS order_data,
      CASE WHEN p_scope IN ('route', 'assembly_web', 'assembly_mobile') THEN base.fallback_items END AS items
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
        pg_catalog.to_jsonb(o.scheduled_date) #>> '{}' AS scheduled_date_key,
        -- Both matchers prefer order_data.items even for an empty array.
        -- SQL NULL means the top-level key can be left out when rebuilding.
        -- Preserve a missing legacy column as JSON null, as jsonb_build_object did.
        CASE WHEN pg_catalog.jsonb_typeof(decoded.order_data->'items') IS DISTINCT FROM 'array'
          THEN COALESCE(o.items, 'null'::jsonb) END AS fallback_items
    ) AS base
    -- Keep the scalar fields of the original matcher input.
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
        'scheduled_end_time', o.scheduled_end_time, 'items', base.fallback_items, 'order_data', decoded.order_data
      ) AS value
    ) AS payload
    WHERE o.deleted IS NOT TRUE
      -- Use stored status and type before opening order_data. Missing values
      -- still go through the existing checks for legacy orders below.
      AND CASE
        WHEN p_scope = 'agenda' AND p_filters->>'kind' = 'events' THEN false
        WHEN p_scope = 'erp_schedule' AND o.order_type = 'budget' THEN false
        WHEN NULLIF(o.status, '') IS NULL THEN true
        WHEN pg_catalog.lower(o.status) LIKE '%cancel%' THEN false
        WHEN p_scope = 'agenda' THEN pg_catalog.lower(o.status) IN ('scheduled','draft','agendado','rascunho')
        WHEN p_scope = 'erp_schedule' THEN pg_catalog.lower(o.status) IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido')
        ELSE true
      END
      AND (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'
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
      payload.value AS row
    FROM candidates AS c
    CROSS JOIN LATERAL (
      -- Rebuild the payload once for each consumer row that needs it.
      SELECT pg_catalog.to_jsonb(c.row_fields) ||
        CASE WHEN c.items IS NULL THEN pg_catalog.jsonb_build_object('order_data', c.order_data)
          ELSE pg_catalog.jsonb_build_object('order_data', c.order_data, 'items', c.items)
        END AS value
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
    LIMIT CASE
      WHEN p_all_ids IS TRUE AND COALESCE(p_page, 1) <= 1 THEN NULL
      ELSE LEAST(100, GREATEST(1, COALESCE(p_page_size, 100)))
    END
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
  ), route_candidates AS NOT MATERIALIZED (
    SELECT c.row,
      CASE
        WHEN pg_catalog.jsonb_typeof(c.row#>'{order_data,shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{order_data,shipping,scheduling,appointments}'
        WHEN pg_catalog.jsonb_typeof(c.row#>'{shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{shipping,scheduling,appointments}'
        ELSE NULL END AS appointments
    FROM candidate_rows c WHERE p_scope = 'route'
    OFFSET 0
  ), route_dates AS MATERIALIZED (
    -- Keep just dates for the counters. The placeholder yields one row for
    -- a missing appointment list and none for an explicitly empty array.
    SELECT CASE WHEN rc.appointments IS NULL
      THEN public.order_operational_schedule_date(rc.row, false, true)
      ELSE public.order_schedule_appointment_date(rc.row, a.value, false, true)
    END AS date
    FROM route_candidates AS rc
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
      COALESCE(rc.appointments, '[null]'::jsonb)
    ) AS a(value)
    WHERE CASE WHEN rc.appointments IS NULL THEN true
      ELSE public.order_schedule_appointment_matches(
        rc.row, 'route', COALESCE(p_filters, '{}'::jsonb) - 'dateScope', v_options, a.value)
    END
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
