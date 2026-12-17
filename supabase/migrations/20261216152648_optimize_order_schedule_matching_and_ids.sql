BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

-- Fast internal helpers in private schema (never mutate public signatures/contracts)
CREATE OR REPLACE FUNCTION private.order_assembly_kind_labels(
  p_label text,
  p_outside_labels text[],
  p_internal_labels text[],
  p_known_labels text[]
)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_label text := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_label, '')));
BEGIN
  IF v_label = '' OR v_label ~ 'sem montagem|sem_montagem|apenas entrega|não necessita|nao necessita' THEN
    RETURN '';
  END IF;
  IF v_label = ANY(p_known_labels) THEN
    IF v_label = ANY(p_outside_labels) THEN RETURN 'outside'; END IF;
    IF v_label = ANY(p_internal_labels) THEN RETURN 'internal'; END IF;
    RETURN '';
  END IF;
  IF v_label ~ 'montagem_fora|montagem fora|montador|montagem externa|montagem no cliente|assembly_outside'
    OR (v_label LIKE '%fora%' AND v_label NOT LIKE '%sem%') THEN
    RETURN 'outside';
  END IF;
  IF v_label ~ 'loja|deposito|depósito|montagem_loja|montagem na loja|interna|montado' THEN
    RETURN 'internal';
  END IF;
  RETURN '';
END;
$function$;

CREATE OR REPLACE FUNCTION private.order_schedule_matches_trusted(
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
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_data jsonb := COALESCE(p_row->'order_data', '{}'::jsonb);
  v_shipping jsonb := COALESCE(v_data->'shipping', p_row->'shipping', '{}'::jsonb);
  v_schedule jsonb;
  v_appointments jsonb;
  v_appointment jsonb;
  v_status text := pg_catalog.lower(COALESCE(NULLIF(p_row->>'status', ''), v_data->>'status', ''));
  v_type text := COALESCE(NULLIF(p_row->>'order_type', ''), v_data->>'orderType', 'sale');
  v_method text;
  v_date text;
  v_pending boolean;
  v_today text := p_today;
  v_tomorrow text := p_tomorrow;
  v_type_matches boolean;
  v_item jsonb;
  v_items jsonb;
  v_label text;
  v_kind text;
  v_assembly boolean := false;
  v_check_assembly boolean :=
    (p_scope = 'agenda' AND p_filters->>'kind' = 'assemblies')
    OR (p_scope = 'erp_schedule' AND v_type <> 'showroom'
      AND (p_filters->'types' ? 'assembly') IS TRUE);
  v_pickup boolean;
  v_fallback text;
  v_raw_date text;
BEGIN
  IF p_row->>'deleted' = 'true' OR v_data->>'deleted' = 'true' OR v_status LIKE '%cancel%' THEN
    RETURN false;
  END IF;

  v_schedule := COALESCE(v_shipping->'scheduling', v_data->'schedule', v_data->'scheduling', p_row->'schedule', '{}'::jsonb);
  v_appointments := CASE WHEN pg_catalog.jsonb_typeof(v_schedule->'appointments') = 'array' THEN v_schedule->'appointments' ELSE NULL END;

  IF p_scope IN ('erp_schedule', 'logistics', 'route', 'agenda', 'assembly_web', 'assembly_mobile') AND v_appointments IS NOT NULL THEN
    FOR v_appointment IN SELECT value FROM pg_catalog.jsonb_array_elements(v_appointments) LOOP
      IF public.order_schedule_appointment_matches(p_row, p_scope, COALESCE(p_filters, '{}'::jsonb), p_options, v_appointment) THEN
        RETURN true;
      END IF;
    END LOOP;
    RETURN false;
  END IF;

  v_method := pg_catalog.lower(COALESCE(NULLIF(p_row->>'delivery_method', ''), NULLIF(v_shipping->>'deliveryMethod', ''), 'delivery'));
  v_pickup := v_method = 'pickup' OR pg_catalog.lower(COALESCE(v_shipping->>'deliveryType', '')) LIKE '%retirada%';
  v_pending := COALESCE(v_schedule->>'pendingScheduling', 'false') = 'true';

  IF p_scope = 'erp_schedule' THEN
    v_type_matches := (p_filters->'types' ? 'assistance' AND v_type = 'assistance')
      OR (v_type NOT IN ('assistance','showroom') AND (
        (p_filters->'types' ? 'pickup' AND v_method = 'pickup') OR (p_filters->'types' ? 'delivery' AND v_method = 'delivery')));
    IF v_type_matches THEN v_check_assembly := false; END IF;
  END IF;

  IF v_check_assembly OR p_scope IN ('assembly_web', 'assembly_mobile') THEN
    v_items := CASE WHEN pg_catalog.jsonb_typeof(v_data->'items') = 'array' THEN v_data->'items'
      WHEN pg_catalog.jsonb_typeof(p_row->'items') = 'array' THEN p_row->'items' ELSE '[]'::jsonb END;
  END IF;

  IF p_scope IS DISTINCT FROM 'assembly_mobile' AND (
       (p_scope IS DISTINCT FROM 'agenda' AND p_scope IS DISTINCT FROM 'assembly_web')
       OR COALESCE(p_filters->>'startDate', '') <> ''
       OR COALESCE(p_filters->>'endDate', '') <> ''
       OR COALESCE(p_filters->>'dateScope', '') IN ('today', 'tomorrow', 'next_days')) THEN
    IF pg_catalog.jsonb_typeof(v_schedule) = 'object'
      AND (pg_catalog.jsonb_typeof(v_schedule->'alternatives') IS DISTINCT FROM 'array'
        OR v_schedule->'alternatives' = '[]'::jsonb) THEN
      v_fallback := COALESCE(NULLIF(v_schedule->>'date', ''), NULLIF(v_schedule->>'startDate', ''),
        NULLIF(v_schedule->>'scheduledDate', ''), NULLIF(v_schedule->>'scheduled_date', ''),
        NULLIF(p_row->>'scheduled_date', ''), NULLIF(p_row->>'scheduledDate', ''),
        NULLIF(v_data->>'scheduled_date', ''), v_data->>'scheduledDate', '');
      IF p_scope = 'erp_schedule' THEN
        v_fallback := COALESCE(NULLIF(p_row->>'scheduled_date', ''), v_fallback);
      END IF;
      v_raw_date := pg_catalog.btrim(COALESCE(v_fallback, ''));
      v_date := CASE
        WHEN v_raw_date ~ '^\d{4}-\d{2}-\d{2}' THEN pg_catalog.left(v_raw_date, 10)
        WHEN v_raw_date ~ '^\d{2}/\d{2}/\d{4}$' THEN
          pg_catalog.substring(v_fallback, 7, 4) || '-' || pg_catalog.substring(v_fallback, 4, 2) || '-' || pg_catalog.substring(v_fallback, 1, 2)
        ELSE '' END;
      IF v_date = '' OR (COALESCE(v_schedule->>'pendingScheduling', 'false') = 'true'
        AND v_schedule->>'immediatePickup' IS DISTINCT FROM 'true') THEN
        v_fallback := COALESCE(NULLIF(p_row->>'scheduled_date', ''), NULLIF(p_row->>'scheduledDate', ''),
          NULLIF(v_date, ''), NULLIF(v_data#>>'{schedule,date}', ''), NULLIF(v_data#>>'{scheduling,date}', ''),
          CASE WHEN p_scope IN ('logistics','route','agenda') THEN v_data->>'date' END,
          CASE WHEN p_scope IN ('logistics','route','agenda') THEN p_row->>'date' END, '');
        v_raw_date := pg_catalog.btrim(COALESCE(v_fallback, ''));
        v_date := CASE
          WHEN v_raw_date ~ '^\d{4}-\d{2}-\d{2}' THEN pg_catalog.left(v_raw_date, 10)
          WHEN v_raw_date ~ '^\d{2}/\d{2}/\d{4}$' THEN
            pg_catalog.substring(v_fallback, 7, 4) || '-' || pg_catalog.substring(v_fallback, 4, 2) || '-' || pg_catalog.substring(v_fallback, 1, 2)
          ELSE '' END;
      END IF;
    ELSE
      v_date := public.order_operational_schedule_date(p_row, p_scope = 'erp_schedule', p_scope IN ('logistics','route','agenda'));
    END IF;
  END IF;

  IF p_scope = 'erp_schedule' THEN
    IF v_type = 'budget' OR v_status NOT IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido') OR (v_date = '' AND NOT v_pending) THEN
      RETURN false;
    END IF;
    IF v_check_assembly THEN
      SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements(
          v_items || CASE WHEN pg_catalog.jsonb_typeof(v_data->'assistanceItems') = 'array' THEN v_data->'assistanceItems' ELSE '[]'::jsonb END
        ) AS i
        WHERE pg_catalog.lower(pg_catalog.btrim(COALESCE(i->>'handlingType', ''))) = ANY(p_include_assembly_labels)
      ) INTO v_assembly;
    END IF;
    IF NOT v_type_matches AND NOT (p_filters->'types' ? 'assembly' AND (v_assembly OR v_type = 'showroom')) THEN
      RETURN false;
    END IF;
  ELSIF p_scope IN ('assembly_web','assembly_mobile') THEN
    IF v_status IN ('draft','rascunho') THEN RETURN false; END IF;
    IF p_scope = 'assembly_mobile' THEN
      v_fallback := COALESCE(NULLIF(v_schedule->>'date', ''), NULLIF(v_schedule->>'startDate', ''), p_row->>'scheduled_date', p_row->>'date', v_shipping->>'scheduledDate');
      v_raw_date := pg_catalog.btrim(COALESCE(v_fallback, ''));
      v_date := CASE
        WHEN v_raw_date ~ '^\d{4}-\d{2}-\d{2}' THEN pg_catalog.left(v_raw_date, 10)
        WHEN v_raw_date ~ '^\d{2}/\d{2}/\d{4}$' THEN
          pg_catalog.substring(v_fallback, 7, 4) || '-' || pg_catalog.substring(v_fallback, 4, 2) || '-' || pg_catalog.substring(v_fallback, 1, 2)
        ELSE '' END;
      IF v_pending OR v_schedule->>'notInformed' = 'true' OR v_data->>'pendingScheduling' = 'true' OR v_date < v_today OR v_date = '' THEN
        RETURN false;
      END IF;
    END IF;
    FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(v_items) LOOP
      v_label := COALESCE(NULLIF(v_item->>'handlingType', ''), NULLIF(v_item->>'handling', ''),
        NULLIF(v_data->>'handlingType', ''), NULLIF(v_data->>'handling', ''), NULLIF(v_data->>'deliveryType', ''), v_shipping->>'handlingType', v_shipping->>'handling', '');
      v_kind := private.order_assembly_kind_labels(v_label, p_outside_labels, p_internal_labels, p_known_labels);
      IF v_kind <> '' AND (COALESCE(p_filters->>'location', 'all') = 'all' OR v_kind = p_filters->>'location')
        AND (CASE WHEN COALESCE(p_filters->>'search', '') COLLATE pg_catalog."C" = '' THEN true
          ELSE public.order_list_matches_words(pg_catalog.concat_ws(' ',
            p_row->>'id', p_row->>'customer_name', v_data#>>'{customerData,fullName}', v_data#>>'{customerData,name}', v_data->>'customerName',
            p_row->>'order_number', pg_catalog.lpad(p_row->>'order_index', 6, '0'), 'PEDIDO',
            v_item->>'description', v_item->>'name', v_item->>'observation', v_item->>'observations'), p_filters->>'search')
        END) THEN
        v_assembly := true; EXIT;
      END IF;
    END LOOP;
    IF NOT v_assembly THEN RETURN false; END IF;
  ELSIF p_scope = 'agenda' THEN
    IF v_status NOT IN ('scheduled','draft','agendado','rascunho') OR p_filters->>'kind' = 'events' THEN RETURN false; END IF;
    IF v_check_assembly THEN
      SELECT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_items) i
        WHERE i->>'handlingType' LIKE '%montagem%') INTO v_assembly;
    END IF;
    v_kind := CASE WHEN v_type IN ('return','assistance') THEN v_type
      WHEN v_pickup THEN 'pickups' ELSE 'deliveries' END;
    IF COALESCE(p_filters->>'kind', 'all') <> 'all' AND p_filters->>'kind' <> v_kind
      AND NOT (p_filters->>'kind' = 'assemblies' AND v_assembly) THEN
      RETURN false;
    END IF;
  ELSE
    IF p_scope = 'route' AND v_status IN ('draft','rascunho','drafts') THEN RETURN false; END IF;
    v_pending := v_pending OR v_data->>'pendingScheduling' = 'true' OR p_row->>'pending_scheduling' = 'true' OR v_status IN ('pending_scheduling','agendar_depois');
    v_pending := COALESCE(v_pending, false);
    IF p_scope = 'route' AND (v_pickup OR v_pending) THEN RETURN false; END IF;
    IF v_date = '' AND NOT v_pending THEN RETURN false; END IF;
  END IF;

  IF v_pending AND p_scope IN ('erp_schedule','logistics') THEN RETURN true; END IF;
  IF COALESCE(p_filters->>'startDate', '') <> '' AND v_date <> '' AND v_date < p_filters->>'startDate' THEN RETURN false; END IF;
  IF COALESCE(p_filters->>'endDate', '') <> '' AND v_date <> '' AND v_date > p_filters->>'endDate' THEN RETURN false; END IF;
  IF p_filters->>'dateScope' = 'today' THEN RETURN v_date = v_today; END IF;
  IF p_filters->>'dateScope' = 'tomorrow' THEN RETURN v_date = v_tomorrow; END IF;
  IF p_filters->>'dateScope' = 'next_days' THEN RETURN v_date > v_tomorrow; END IF;
  RETURN true;
END;
$function$;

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
      AND NOT (p_scope = 'agenda' AND p_filters->>'kind' = 'events')
      AND NOT (p_scope = 'erp_schedule' AND o.order_type = 'budget')
  ), decoded_candidates AS NOT MATERIALIZED (
    SELECT o.id, o.created_at,
      decoded.order_data AS decoded_order_data,
      base.fallback_items,
      o.order_number, o.order_index, o.customer_name, o.notes,
      o.order_type, o.status, o.deleted, o.delivery_method, o.delivery_status,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time,
      base.status_key, base.type_key, base.scheduling, base.scheduled_date_key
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
    WHERE (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'
      AND base.status_key NOT LIKE '%cancel%'
      AND NOT (p_scope = 'erp_schedule' AND (
        base.type_key = 'budget' OR base.status_key NOT IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido')
      ))
      AND NOT (p_scope = 'agenda' AND (
        base.status_key NOT IN ('scheduled','draft','agendado','rascunho') OR p_filters->>'kind' = 'events'
      ))
      AND NOT (
        p_scope IN ('erp_schedule','logistics','route','assembly_web','assembly_mobile')
        AND ((COALESCE(p_filters->>'startDate', '') <> '' AND base.scheduled_date_key < p_filters->>'startDate')
          OR (COALESCE(p_filters->>'endDate', '') <> '' AND base.scheduled_date_key > p_filters->>'endDate')
          OR (p_scope = 'assembly_mobile' AND base.scheduled_date_key < v_today))
        AND base.scheduled_date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND base.scheduling IS NULL
        AND decoded.order_data->'schedule' IS NULL
        AND decoded.order_data->'scheduling' IS NULL
        AND decoded.order_data->>'pendingScheduling' IS DISTINCT FROM 'true'
        AND base.status_key NOT IN ('pending_scheduling','agendar_depois')
      )
      AND NOT (
        p_scope = 'assembly_mobile'
        AND pg_catalog.jsonb_typeof(base.scheduling) = 'object'
        AND pg_catalog.jsonb_typeof(base.scheduling->'appointments') IS DISTINCT FROM 'array'
        AND COALESCE(
          CASE
            WHEN pg_catalog.btrim(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', '')) ~ '^\d{4}-\d{2}-\d{2}'
              THEN pg_catalog.left(pg_catalog.btrim(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', '')), 10)
            WHEN pg_catalog.btrim(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', '')) ~ '^\d{2}/\d{2}/\d{4}$'
              THEN pg_catalog.substring(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', ''), 7, 4) || '-' ||
                   pg_catalog.substring(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', ''), 4, 2) || '-' ||
                   pg_catalog.substring(COALESCE(NULLIF(base.scheduling->>'date', ''), NULLIF(base.scheduling->>'startDate', ''), base.scheduled_date_key, decoded.order_data#>>'{shipping,scheduledDate}', ''), 1, 2)
            ELSE '' END,
          ''
        ) < v_today
      )
      AND NOT (
        p_scope = 'erp_schedule'
        AND ((COALESCE(p_filters->>'startDate', '') <> '' AND base.scheduled_date_key < p_filters->>'startDate')
          OR (COALESCE(p_filters->>'endDate', '') <> '' AND base.scheduled_date_key > p_filters->>'endDate'))
        AND base.scheduled_date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND pg_catalog.jsonb_typeof(base.scheduling) = 'object'
        AND COALESCE(base.scheduling->>'pendingScheduling', 'false') <> 'true'
        AND pg_catalog.jsonb_typeof(base.scheduling->'appointments') IS DISTINCT FROM 'array'
        AND (pg_catalog.jsonb_typeof(base.scheduling->'alternatives') IS DISTINCT FROM 'array'
          OR base.scheduling->'alternatives' = '[]'::jsonb)
      )
  ), candidate_rows AS MATERIALIZED (
    SELECT c.id, c.created_at,
      CASE WHEN v_need_consumer_row THEN payload.value END AS row
    FROM decoded_candidates AS c
    CROSS JOIN LATERAL (
      SELECT pg_catalog.jsonb_build_object(
        'id', c.id, 'order_number', c.order_number, 'order_index', c.order_index,
        'customer_name', c.customer_name, 'notes', c.notes,
        'order_type', c.order_type, 'status', c.status, 'deleted', c.deleted,
        'delivery_method', c.delivery_method, 'delivery_status', c.delivery_status,
        'scheduled_date', c.scheduled_date, 'scheduled_start_time', c.scheduled_start_time,
        'scheduled_end_time', c.scheduled_end_time, 'items', c.fallback_items, 'order_data', c.decoded_order_data
      ) AS value
      OFFSET 0
    ) AS payload
    WHERE private.order_schedule_matches_trusted(
      payload.value, p_scope, v_first_pass_filters, v_options,
      v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
      v_today, v_tomorrow
    )
  ), matched AS MATERIALIZED (
    SELECT id, created_at FROM candidate_rows c
    WHERE CASE
      WHEN v_need_second_pass THEN private.order_schedule_matches_trusted(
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
    SELECT private.order_assembly_kind_labels(CASE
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
