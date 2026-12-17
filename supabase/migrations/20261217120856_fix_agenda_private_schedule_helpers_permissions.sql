BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

DO $preflight$
DECLARE
  v_rpc oid := pg_catalog.to_regprocedure('public.list_order_schedule_ids(text,jsonb,integer,integer,boolean)');
  v_definition text;
BEGIN
  IF v_rpc IS NULL
    OR pg_catalog.to_regprocedure('private.order_schedule_matches_trusted(jsonb,text,jsonb,jsonb,text[],text[],text[],text[],text,text)') IS NULL
    OR pg_catalog.to_regprocedure('private.order_assembly_kind_labels(text,text[],text[],text[])') IS NULL THEN
    RAISE EXCEPTION 'Precondições do RPC e dos auxiliares privados da Agenda não foram confirmadas.';
  END IF;

  SELECT pg_catalog.pg_get_functiondef(v_rpc) INTO v_definition;
  IF (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p WHERE p.oid = v_rpc)
    OR pg_catalog.strpos(v_definition, 'private.order_schedule_matches_trusted') = 0
    OR pg_catalog.strpos(v_definition, 'private.order_assembly_kind_labels') = 0 THEN
    RAISE EXCEPTION 'A definição remota do RPC divergiu; migration interrompida para revisão.';
  END IF;

  IF pg_catalog.to_regprocedure('public.order_schedule_matches_trusted(jsonb,text,jsonb,jsonb,text[],text[],text[],text[],text,text)') IS NOT NULL
    OR pg_catalog.to_regprocedure('public.order_assembly_kind_labels(text,text[],text[],text[])') IS NOT NULL THEN
    RAISE EXCEPTION 'Já existem wrappers públicos com estas assinaturas; migration interrompida para revisão.';
  END IF;
END;
$preflight$;

-- Estes wrappers só transformam os argumentos JSON e não leem tabelas. O RPC pai continua
-- SECURITY INVOKER, portanto orders/settings seguem sujeitas às permissões e à RLS do chamador.
CREATE FUNCTION public.order_schedule_matches_trusted(
  p_row jsonb,
  p_scope text,
  p_filters jsonb,
  p_options jsonb,
  p_include_assembly_labels text[],
  p_outside_labels text[],
  p_internal_labels text[],
  p_known_labels text[],
  p_today text,
  p_tomorrow text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET statement_timeout = '20s'
AS $function$
  SELECT private.order_schedule_matches_trusted(
    p_row, p_scope, p_filters, p_options, p_include_assembly_labels,
    p_outside_labels, p_internal_labels, p_known_labels, p_today, p_tomorrow
  );
$function$;

CREATE FUNCTION public.order_assembly_kind_labels(
  p_label text,
  p_outside_labels text[],
  p_internal_labels text[],
  p_known_labels text[]
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.order_assembly_kind_labels(
    p_label, p_outside_labels, p_internal_labels, p_known_labels
  );
$function$;

REVOKE ALL ON FUNCTION public.order_schedule_matches_trusted(jsonb,text,jsonb,jsonb,text[],text[],text[],text[],text,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.order_schedule_matches_trusted(jsonb,text,jsonb,jsonb,text[],text[],text[],text[],text,text)
  TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.order_assembly_kind_labels(text,text[],text[],text[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.order_assembly_kind_labels(text,text[],text[],text[])
  TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.list_order_schedule_ids(
  p_scope text,
  p_filters jsonb,
  p_page integer,
  p_page_size integer,
  p_all_ids boolean
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
DECLARE
  v_options jsonb := '[]'::jsonb;
  v_include_assembly_labels text[] := ARRAY[]::text[];
  v_outside_labels text[] := ARRAY[]::text[];
  v_internal_labels text[] := ARRAY[]::text[];
  v_known_labels text[] := ARRAY[]::text[];
  v_result jsonb;
  v_today text := pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');
  v_tomorrow text := pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD');
  v_need_consumer_row boolean := p_scope IN ('route', 'assembly_web', 'assembly_mobile');
  v_first_pass_filters jsonb := CASE
    WHEN p_scope = 'route' THEN COALESCE(p_filters, '{}'::jsonb) - 'dateScope'
    WHEN p_scope IN ('assembly_web','assembly_mobile') THEN COALESCE(p_filters, '{}'::jsonb) - 'location' - 'dateScope'
    ELSE COALESCE(p_filters, '{}'::jsonb) END;
  v_need_second_pass boolean :=
    (p_scope = 'route' AND COALESCE(p_filters, '{}'::jsonb) - 'dateScope' IS DISTINCT FROM COALESCE(p_filters, '{}'::jsonb))
    OR (p_scope IN ('assembly_web','assembly_mobile')
      AND COALESCE(p_filters, '{}'::jsonb) - 'location' - 'dateScope' IS DISTINCT FROM COALESCE(p_filters, '{}'::jsonb));
BEGIN
  IF p_scope NOT IN ('erp_schedule','logistics','route','agenda','assembly_web','assembly_mobile') THEN
    RAISE EXCEPTION 'Escopo de consulta inválido' USING ERRCODE = '22023';
  END IF;

  IF p_scope IN ('assembly_web', 'assembly_mobile')
    OR (p_scope = 'erp_schedule' AND (p_filters->'types' ? 'assembly') IS TRUE) THEN
    SELECT COALESCE(data->'deliveryHandlingOptions', '[]'::jsonb) || COALESCE(data->'pickupHandlingOptions', '[]'::jsonb)
      INTO v_options FROM public.settings WHERE id = 'app';
    v_options := COALESCE(v_options, '[]'::jsonb);

    SELECT
      COALESCE(pg_catalog.array_agg(DISTINCT pg_catalog.lower(pg_catalog.btrim(opt->>'label')))
        FILTER (WHERE opt->>'includeInAssemblySchedule' = 'true' AND COALESCE(opt->>'label', '') <> ''), ARRAY[]::text[]),
      COALESCE(pg_catalog.array_agg(DISTINCT pg_catalog.lower(pg_catalog.btrim(opt->>'label')))
        FILTER (WHERE opt->>'isAssemblyOutside' = 'true' AND COALESCE(opt->>'label', '') <> ''), ARRAY[]::text[]),
      COALESCE(pg_catalog.array_agg(DISTINCT pg_catalog.lower(pg_catalog.btrim(opt->>'label')))
        FILTER (WHERE COALESCE(opt->>'isAssemblyOutside', 'false') <> 'true' AND opt->>'includeInAssemblySchedule' = 'true' AND COALESCE(opt->>'label', '') <> ''), ARRAY[]::text[]),
      COALESCE(pg_catalog.array_agg(DISTINCT pg_catalog.lower(pg_catalog.btrim(opt->>'label')))
        FILTER (WHERE COALESCE(opt->>'label', '') <> ''), ARRAY[]::text[])
    INTO v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels
    FROM pg_catalog.jsonb_array_elements(
      CASE WHEN pg_catalog.jsonb_typeof(v_options) = 'array' THEN v_options ELSE '[]'::jsonb END
    ) AS opt;
  END IF;

  WITH prefiltered AS NOT MATERIALIZED (
    SELECT o.id, o.created_at, o.order_number, o.order_index, o.customer_name, o.notes,
      o.order_type, o.status, o.deleted, o.delivery_method, o.delivery_status,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.items, o.order_data
    FROM public.orders AS o
    WHERE o.deleted IS NOT TRUE
      AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data)
      AND (o.order_number IS NOT NULL OR o.status IS NOT NULL)
      AND CASE
        WHEN p_scope = 'agenda' AND p_filters->>'kind' = 'events' THEN false
        WHEN p_scope = 'erp_schedule' AND o.order_type = 'budget' THEN false
        WHEN NULLIF(o.status, '') IS NULL THEN true
        WHEN pg_catalog.lower(o.status) LIKE '%cancel%' THEN false
        WHEN p_scope = 'route' AND pg_catalog.lower(o.status) IN ('draft','rascunho','drafts') THEN false
        WHEN p_scope IN ('assembly_web','assembly_mobile') AND pg_catalog.lower(o.status) IN ('draft','rascunho') THEN false
        WHEN p_scope = 'agenda' THEN pg_catalog.lower(o.status) IN ('scheduled','draft','agendado','rascunho')
        WHEN p_scope = 'erp_schedule' THEN pg_catalog.lower(o.status) IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido')
        ELSE true
      END
    UNION ALL
    SELECT o.id, o.created_at, o.order_number, o.order_index, o.customer_name, o.notes,
      o.order_type, o.status, o.deleted, o.delivery_method, o.delivery_status,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.items, o.order_data
    FROM public.orders AS o
    WHERE o.deleted IS NOT TRUE
      AND o.order_number IS NULL
      AND o.status IS NULL
      AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data)
      AND CASE
        WHEN p_scope = 'agenda' AND p_filters->>'kind' = 'events' THEN false
        WHEN p_scope = 'erp_schedule' AND o.order_type = 'budget' THEN false
        ELSE true
      END
  ), candidate_rows AS MATERIALIZED (
    SELECT o.id, o.created_at,
      CASE WHEN v_need_consumer_row THEN payload.value END AS row
    FROM prefiltered AS o
    CROSS JOIN LATERAL (
      SELECT o.order_data #> '{}'::text[] AS order_data
      OFFSET 0
    ) AS decoded
    CROSS JOIN LATERAL (
      SELECT pg_catalog.lower(COALESCE(NULLIF(o.status, ''), decoded.order_data->>'status', '')) AS status_key,
        COALESCE(NULLIF(o.order_type, ''), decoded.order_data->>'orderType', 'sale') AS type_key,
        decoded.order_data #> '{shipping,scheduling}' AS scheduling,
        pg_catalog.to_jsonb(o.scheduled_date) #>> '{}' AS scheduled_date_key,
        CASE WHEN pg_catalog.jsonb_typeof(decoded.order_data->'items') IS DISTINCT FROM 'array'
          THEN COALESCE(o.items, 'null'::jsonb) END AS fallback_items
    ) AS base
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
    WHERE (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'
      AND CASE
        WHEN base.status_key LIKE '%cancel%' THEN false
        WHEN p_scope = 'erp_schedule' AND (
          base.type_key = 'budget' OR base.status_key NOT IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido')
        ) THEN false
        WHEN p_scope = 'agenda' AND (
          base.status_key NOT IN ('scheduled','draft','agendado','rascunho') OR p_filters->>'kind' = 'events'
        ) THEN false
        WHEN p_scope IN ('erp_schedule','logistics','route','assembly_web','assembly_mobile')
          AND ((COALESCE(p_filters->>'startDate', '') <> '' AND base.scheduled_date_key < p_filters->>'startDate')
            OR (COALESCE(p_filters->>'endDate', '') <> '' AND base.scheduled_date_key > p_filters->>'endDate')
            OR (p_scope = 'assembly_mobile' AND base.scheduled_date_key < v_today))
          AND base.scheduled_date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          AND base.scheduling IS NULL
          AND decoded.order_data->'schedule' IS NULL
          AND decoded.order_data->'scheduling' IS NULL
          AND decoded.order_data->>'pendingScheduling' IS DISTINCT FROM 'true'
          AND base.status_key NOT IN ('pending_scheduling','agendar_depois')
        THEN false
        WHEN p_scope = 'assembly_mobile'
          AND pg_catalog.jsonb_typeof(base.scheduling) = 'object'
          AND pg_catalog.jsonb_typeof(base.scheduling->'appointments') IS DISTINCT FROM 'array'
          AND public.order_schedule_date_value(COALESCE(
            NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''),
            base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}'
          )) < v_today
        THEN false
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
        ELSE public.order_schedule_matches_trusted(
          payload.value, p_scope, v_first_pass_filters, v_options,
          v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
          v_today, v_tomorrow
        )
      END
  ), matched AS MATERIALIZED (
    SELECT id, created_at FROM candidate_rows c
    WHERE CASE
      WHEN v_need_second_pass THEN public.order_schedule_matches_trusted(
        c.row, p_scope, COALESCE(p_filters, '{}'::jsonb), v_options,
        v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
        v_today, v_tomorrow
      )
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
    SELECT public.order_assembly_kind_labels(CASE
      WHEN c.appointment->'itemHandlings' ? COALESCE(NULLIF(c.item->>'orderItemId', ''), c.item->>'id', '')
        THEN COALESCE(c.appointment->'itemHandlings'->COALESCE(NULLIF(c.item->>'orderItemId', ''), c.item->>'id', '')->>'handlingType', '')
      ELSE COALESCE(NULLIF(c.item->>'handlingType', ''), NULLIF(c.item->>'handling', ''),
        NULLIF(c.row#>>'{order_data,handlingType}', ''), NULLIF(c.row#>>'{order_data,handling}', ''), NULLIF(c.row#>>'{order_data,deliveryType}', ''),
        c.row#>>'{order_data,shipping,handlingType}', c.row#>>'{order_data,shipping,handling}', '') END,
        v_outside_labels, v_internal_labels, v_known_labels) AS kind,
      CASE WHEN c.appointment IS NOT NULL THEN public.order_schedule_appointment_date(c.row, c.appointment, false, p_scope = 'assembly_mobile')
        WHEN p_scope = 'assembly_mobile' THEN public.order_schedule_date_value(COALESCE(NULLIF(c.row#>>'{order_data,shipping,scheduling,date}', ''),
          NULLIF(c.row#>>'{order_data,shipping,scheduling,startDate}', ''), c.row->>'scheduled_date', c.row->>'date', c.row#>>'{order_data,shipping,scheduledDate}'))
        ELSE public.order_operational_schedule_date(c.row, false, false) END AS date
    FROM assembly_items c
    WHERE CASE
      WHEN COALESCE(p_filters->>'search', '') COLLATE pg_catalog."C" = '' THEN true
      ELSE public.order_list_matches_words(pg_catalog.concat_ws(' ',
      c.id, c.row->>'customer_name', c.row#>>'{order_data,customerData,fullName}', c.row#>>'{order_data,customerData,name}', c.row#>>'{order_data,customerName}',
      c.row->>'order_number', pg_catalog.lpad(c.row->>'order_index', 6, '0'), 'PEDIDO', c.item->>'description', c.item->>'name', c.item->>'observation', c.item->>'observations'), p_filters->>'search')
    END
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
          (p_filters->>'dateScope' = 'today' AND date = v_today) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = v_tomorrow) OR
          (p_filters->>'dateScope' = 'next_days' AND date > v_tomorrow))),
        'internal', pg_catalog.count(*) FILTER (WHERE kind = 'internal' AND (COALESCE(p_filters->>'dateScope', '') = '' OR
          (p_filters->>'dateScope' = 'today' AND date = v_today) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = v_tomorrow) OR
          (p_filters->>'dateScope' = 'next_days' AND date > v_tomorrow))),
        'outside', pg_catalog.count(*) FILTER (WHERE kind = 'outside' AND (COALESCE(p_filters->>'dateScope', '') = '' OR
          (p_filters->>'dateScope' = 'today' AND date = v_today) OR
          (p_filters->>'dateScope' = 'tomorrow' AND date = v_tomorrow) OR
          (p_filters->>'dateScope' = 'next_days' AND date > v_tomorrow))),
        'today', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date = v_today),
        'tomorrow', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date = v_tomorrow),
        'next_days', pg_catalog.count(*) FILTER (WHERE kind <> '' AND date > v_tomorrow)
      ) FROM assembly_kinds)
      WHEN p_scope = 'route' THEN (SELECT pg_catalog.jsonb_build_object(
        'today', pg_catalog.count(*) FILTER (WHERE date = v_today),
        'tomorrow', pg_catalog.count(*) FILTER (WHERE date = v_tomorrow),
        'next_days', pg_catalog.count(*) FILTER (WHERE date > v_tomorrow)
      ) FROM route_dates) ELSE '{}'::jsonb END) INTO v_result;
  RETURN v_result;
END;
$function$;

COMMIT;
