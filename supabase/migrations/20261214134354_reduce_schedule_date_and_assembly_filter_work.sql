-- Reduce per-row schedule work without changing the RPC payload or access rules.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '6s';

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.order_operational_schedule_date(jsonb,boolean,boolean,timestamptz)'::pg_catalog.regprocedure, '637c8880e6d2e43b18c688abc796beab'),
      ('public.order_schedule_appointment_matches(jsonb,text,jsonb,jsonb,jsonb)'::pg_catalog.regprocedure, '5e6725943480db409475cbf6cfe92515'),
      ('public.order_schedule_matches(jsonb,text,jsonb,jsonb)'::pg_catalog.regprocedure, '71925898c72c644d4bfdd122bffc73cf'),
      ('public.order_schedule_date_value(text)'::pg_catalog.regprocedure, 'de0b8f0212919392963da7b3d0f8c6db'),
      ('public.order_schedule_option(jsonb)'::pg_catalog.regprocedure, 'b323403d2831765ae8ed31db95a82fb9'),
      ('public.order_list_matches_words(text,text)'::pg_catalog.regprocedure, '8678aeaf71ed8e1eff1d96a064a07a22'),
      ('public.immutable_unaccent(text)'::pg_catalog.regprocedure, '75f55740d19e92a1f8fadc5dea271244'),
      ('public.list_order_schedule_ids(text,jsonb,integer,integer,boolean)'::pg_catalog.regprocedure, 'eb9b20fe3a5a804d62a66520f0875bbf')
    ) AS expected(fn, body_hash)
    LEFT JOIN pg_catalog.pg_proc p ON p.oid = expected.fn
    WHERE pg_catalog.md5(p.prosrc) IS DISTINCT FROM expected.body_hash
       OR p.prosecdef
  ) OR (SELECT p.proisstrict FROM pg_catalog.pg_proc p
        WHERE p.oid = 'public.immutable_unaccent(text)'::pg_catalog.regprocedure) IS DISTINCT FROM true
    OR (SELECT c.collisdeterministic FROM pg_catalog.pg_collation c
        WHERE c.oid = 'pg_catalog."C"'::pg_catalog.regcollation) IS DISTINCT FROM true
  THEN
    RAISE EXCEPTION 'Schedule or order search definitions changed since review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.order_operational_schedule_date(p_row jsonb, p_normalized boolean DEFAULT false, p_mobile boolean DEFAULT false, p_reference timestamp with time zone DEFAULT CURRENT_TIMESTAMP)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_data jsonb := COALESCE(p_row->'order_data', '{}'::jsonb);
  v_shipping jsonb;
  v_schedule jsonb;
  v_primary jsonb;
  v_alternative jsonb;
  v_options jsonb := '[]'::jsonb;
  v_selected jsonb;
  v_status text;
  v_delivery_status text;
  v_now text;
  v_primary_date text;
  v_single_date text;
  v_fallback text;
BEGIN
  v_shipping := COALESCE(v_data->'shipping', p_row->'shipping', '{}'::jsonb);
  v_schedule := COALESCE(v_shipping->'scheduling', v_data->'scheduling', p_row->'scheduling', '{}'::jsonb);
  v_fallback := COALESCE(NULLIF(v_schedule->>'date', ''), NULLIF(v_schedule->>'startDate', ''),
    NULLIF(v_schedule->>'scheduledDate', ''), NULLIF(v_schedule->>'scheduled_date', ''),
    NULLIF(p_row->>'scheduled_date', ''), NULLIF(p_row->>'scheduledDate', ''),
    NULLIF(v_data->>'scheduled_date', ''), v_data->>'scheduledDate', '');
  IF p_normalized THEN v_fallback := COALESCE(NULLIF(p_row->>'scheduled_date', ''), v_fallback); END IF;
  v_primary_date := public.order_schedule_date_value(v_fallback);

  -- For one date the cutoff, delivery status and time range cannot change
  -- the selection. Preserve the second normalization in order_schedule_option.
  IF pg_catalog.jsonb_typeof(v_schedule) = 'object'
    AND (pg_catalog.jsonb_typeof(v_schedule->'alternatives') IS DISTINCT FROM 'array'
      OR v_schedule->'alternatives' = '[]'::jsonb) THEN
    IF v_primary_date <> ''
      AND NOT (COALESCE(v_schedule->>'pendingScheduling', 'false') = 'true'
        AND v_schedule->>'immediatePickup' IS DISTINCT FROM 'true') THEN
      v_single_date := public.order_schedule_date_value(v_primary_date);
      IF v_single_date <> '' THEN RETURN v_single_date; END IF;
    END IF;
  ELSE
    v_status := pg_catalog.lower(COALESCE(NULLIF(p_row->>'status', ''), v_data->>'status', ''));
    v_now := pg_catalog.to_char(p_reference AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI');
    v_schedule := v_schedule || pg_catalog.jsonb_build_object('date', v_primary_date,
      'startTime', COALESCE(NULLIF(CASE WHEN p_normalized THEN p_row->>'scheduled_start_time' END, ''),
        NULLIF(v_schedule->>'startTime', ''), NULLIF(p_row->>'scheduled_start_time', ''), ''),
      'endTime', COALESCE(NULLIF(CASE WHEN p_normalized THEN p_row->>'scheduled_end_time' END, ''),
        NULLIF(v_schedule->>'endTime', ''), NULLIF(p_row->>'scheduled_end_time', ''), ''),
      'time', COALESCE(NULLIF(v_schedule->>'time', ''), p_row->>'scheduledTime', v_data->>'scheduledTime', ''),
      'period', COALESCE(NULLIF(v_schedule->>'period', ''), p_row->>'scheduledPeriod', v_data->>'scheduledPeriod', ''));
    IF NOT (COALESCE(v_schedule->>'pendingScheduling', 'false') = 'true' AND v_schedule->>'immediatePickup' IS DISTINCT FROM 'true') THEN
      v_primary := public.order_schedule_option(v_schedule);
      FOR v_alternative IN SELECT value FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(v_schedule->'alternatives') = 'array' THEN v_schedule->'alternatives' ELSE '[]'::jsonb END)
      LOOP
        v_selected := public.order_schedule_option(v_alternative);
        IF v_selected IS NOT NULL THEN v_options := v_options || pg_catalog.jsonb_build_array(v_selected); END IF;
      END LOOP;
      v_delivery_status := pg_catalog.lower(COALESCE(NULLIF(p_row->>'delivery_status', ''),
        v_shipping#>>'{deliveryStatus,status}', v_data#>>'{deliveryStatus,status}', v_data->>'deliveryStatus', ''));
      IF v_status IN ('fulfilled','completed','cancelled','canceled','delivered','picked_up','atendido','entregue','retirado','cancelado')
        OR v_delivery_status IN ('delivered','completed','entregue') OR v_data#>>'{handling,status}' = 'completed'
        OR v_options = '[]'::jsonb
        OR (v_primary IS NOT NULL AND v_now <= (v_primary->>'cutoffDate') || 'T' || (v_primary->>'cutoffTime')) THEN
        v_selected := COALESCE(v_primary, v_options->0);
      ELSE
        SELECT value INTO v_selected FROM pg_catalog.jsonb_array_elements(v_options) WITH ORDINALITY a(value, ordinal)
        WHERE v_now <= (value->>'cutoffDate') || 'T' || (value->>'cutoffTime')
        ORDER BY value->>'date', COALESCE(NULLIF(value->>'start', ''), value->>'cutoffTime'), ordinal LIMIT 1;
        IF v_selected IS NULL THEN
          SELECT value INTO v_selected FROM pg_catalog.jsonb_array_elements(v_options) WITH ORDINALITY a(value, ordinal)
          ORDER BY value->>'date' DESC, COALESCE(NULLIF(value->>'start', ''), value->>'cutoffTime') DESC, ordinal DESC LIMIT 1;
        END IF;
      END IF;
      IF COALESCE(v_selected->>'date', '') <> '' THEN RETURN v_selected->>'date'; END IF;
    END IF;
    -- Concatenation with a non-object can remove the top-level date.
    v_primary_date := v_schedule->>'date';
  END IF;
  RETURN public.order_schedule_date_value(COALESCE(NULLIF(p_row->>'scheduled_date', ''), NULLIF(p_row->>'scheduledDate', ''),
    NULLIF(v_primary_date, ''), NULLIF(v_data#>>'{schedule,date}', ''), NULLIF(v_data#>>'{scheduling,date}', ''),
    CASE WHEN p_mobile THEN v_data->>'date' END, CASE WHEN p_mobile THEN p_row->>'date' END, ''));
END;
$function$;

CREATE OR REPLACE FUNCTION public.order_schedule_appointment_matches(p_row jsonb, p_scope text, p_filters jsonb, p_options jsonb, p_appointment jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_data jsonb := CASE WHEN pg_catalog.jsonb_typeof(p_row->'order_data') = 'object' THEN p_row->'order_data' ELSE '{}'::jsonb END;
  v_shipping jsonb;
  v_appointment_schedule jsonb := CASE WHEN pg_catalog.jsonb_typeof(p_appointment->'scheduling') = 'object' THEN p_appointment->'scheduling' ELSE '{}'::jsonb END;
  v_handlings jsonb;
  v_status text := pg_catalog.lower(COALESCE(NULLIF(p_row->>'status', ''), v_data->>'status', ''));
  v_type text := COALESCE(NULLIF(p_row->>'order_type', ''), v_data->>'orderType', 'sale');
  v_items jsonb := CASE
    WHEN pg_catalog.jsonb_typeof(v_data->'items') = 'array' THEN v_data->'items'
    WHEN pg_catalog.jsonb_typeof(p_row->'items') = 'array' THEN p_row->'items'
    ELSE '[]'::jsonb END;
  v_item jsonb;
  v_option jsonb;
  v_item_id text;
  v_label text;
  v_kind text;
  v_method text;
  v_pickup boolean;
  v_has_item boolean := false;
  v_assembly boolean := false;
  v_check_assembly boolean :=
    p_scope IN ('assembly_web', 'assembly_mobile')
    OR (p_scope = 'agenda' AND p_filters->>'kind' = 'assemblies')
    OR (p_scope = 'erp_schedule' AND v_type <> 'showroom'
      AND COALESCE(p_filters->'types' ? 'assembly', false));
  v_pending boolean := false;
  v_type_matches boolean := false;
  v_date text;
BEGIN
  v_shipping := CASE
    WHEN pg_catalog.jsonb_typeof(v_data->'shipping') = 'object' THEN v_data->'shipping'
    WHEN pg_catalog.jsonb_typeof(p_row->'shipping') = 'object' THEN p_row->'shipping'
    ELSE '{}'::jsonb END;
  v_method := pg_catalog.lower(COALESCE(NULLIF(p_appointment->>'deliveryMethod', ''),
    NULLIF(v_shipping->>'deliveryMethod', ''), NULLIF(p_row->>'delivery_method', ''), 'delivery'));
  v_pickup := v_method IN ('pickup', 'retirada') OR (
    NULLIF(p_appointment->>'deliveryMethod', '') IS NULL AND
    pg_catalog.lower(COALESCE(p_appointment->>'deliveryType', v_shipping->>'deliveryType', '')) LIKE '%retirada%');
  v_method := CASE WHEN v_pickup THEN 'pickup' ELSE 'delivery' END;

  -- Matching an ERP type still requires a linked item, but its handling
  -- cannot disqualify an appointment already included by that type.
  IF p_scope = 'erp_schedule' THEN
    v_type_matches :=
      (COALESCE(p_filters->'types' ? 'assistance', false) AND v_type = 'assistance') OR
      (v_type NOT IN ('assistance', 'showroom') AND
        ((COALESCE(p_filters->'types' ? 'pickup', false) AND v_method = 'pickup') OR
         (COALESCE(p_filters->'types' ? 'delivery', false) AND v_method = 'delivery')));
    IF v_type_matches THEN v_check_assembly := false; END IF;
  END IF;

  IF v_check_assembly THEN
    v_handlings := CASE WHEN pg_catalog.jsonb_typeof(p_appointment->'itemHandlings') = 'object'
      THEN p_appointment->'itemHandlings' ELSE '{}'::jsonb END;
  END IF;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(v_items) LOOP
    v_item_id := COALESCE(NULLIF(v_item->>'orderItemId', ''), NULLIF(v_item->>'id', ''));
    IF v_item_id IS NULL OR NOT (
      COALESCE(p_appointment->'itemIds', '[]'::jsonb) ? v_item_id OR
      COALESCE(p_appointment->'itemQuantities', '{}'::jsonb) ? v_item_id
    ) THEN CONTINUE; END IF;

    v_has_item := true;
    -- Other scopes only need to know that an item belongs to this appointment.
    EXIT WHEN v_check_assembly IS NOT TRUE;
    IF v_handlings ? v_item_id THEN
      v_label := COALESCE(v_handlings->v_item_id->>'handlingType', '');
    ELSE
      v_label := COALESCE(NULLIF(v_item->>'handlingType', ''), NULLIF(v_item->>'handling', ''),
        NULLIF(v_data->>'handlingType', ''), NULLIF(v_data->>'handling', ''), NULLIF(v_data->>'deliveryType', ''),
        v_shipping->>'handlingType', v_shipping->>'handling', '');
    END IF;

    IF p_scope = 'erp_schedule' THEN
      FOR v_option IN SELECT value FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(p_options) = 'array' THEN p_options ELSE '[]'::jsonb END)
      LOOP
        IF pg_catalog.lower(pg_catalog.btrim(COALESCE(v_option->>'label', ''))) = pg_catalog.lower(pg_catalog.btrim(v_label))
          AND v_option->>'includeInAssemblySchedule' = 'true' THEN
          v_assembly := true;
          EXIT;
        END IF;
      END LOOP;
    ELSIF p_scope = 'agenda' AND pg_catalog.lower(v_label) LIKE '%montagem%' THEN
      v_assembly := true;
    ELSIF p_scope IN ('assembly_web', 'assembly_mobile') THEN
      v_kind := public.order_assembly_kind(v_label, p_options);
      IF v_kind <> '' AND (COALESCE(p_filters->>'location', 'all') = 'all' OR v_kind = p_filters->>'location')
        AND (CASE WHEN COALESCE(p_filters->>'search', '') COLLATE pg_catalog."C" = '' THEN true
          ELSE public.order_list_matches_words(pg_catalog.concat_ws(' ',
            p_row->>'id', p_row->>'customer_name', v_data#>>'{customerData,fullName}', v_data#>>'{customerData,name}', v_data->>'customerName',
            p_row->>'order_number', pg_catalog.lpad(p_row->>'order_index', 6, '0'), 'PEDIDO',
            v_item->>'description', v_item->>'name', v_item->>'observation', v_item->>'observations'), p_filters->>'search')
        END) THEN
        v_assembly := true;
      END IF;
    END IF;
    EXIT WHEN v_assembly;
  END LOOP;

  IF NOT v_has_item THEN RETURN false; END IF;

  IF p_scope = 'erp_schedule' THEN
    IF v_type = 'budget' OR v_status NOT IN ('scheduled', 'draft', 'agendado', 'rascunho', 'fulfilled', 'atendido') THEN RETURN false; END IF;
    IF NOT v_type_matches AND NOT (
      COALESCE(p_filters->'types' ? 'assembly', false) AND (v_assembly OR v_type = 'showroom')
    ) THEN RETURN false; END IF;
    v_pending := COALESCE(v_appointment_schedule->>'pendingScheduling', 'false') = 'true';
    IF v_pending THEN RETURN true; END IF;
    v_date := public.order_schedule_appointment_date(p_row, p_appointment, true, false);
  ELSIF p_scope = 'logistics' THEN
    v_pending := COALESCE(v_appointment_schedule->>'pendingScheduling', 'false') = 'true';
    IF v_pending THEN RETURN true; END IF;
    v_date := public.order_schedule_appointment_date(p_row, p_appointment, false, true);
  ELSIF p_scope = 'route' THEN
    IF v_status IN ('draft', 'rascunho', 'drafts') THEN RETURN false; END IF;
    v_pending := COALESCE(v_appointment_schedule->>'pendingScheduling', 'false') = 'true';
    IF v_pickup OR v_pending THEN RETURN false; END IF;
    v_date := public.order_schedule_appointment_date(p_row, p_appointment, false, true);
  ELSIF p_scope = 'agenda' THEN
    IF v_status NOT IN ('scheduled', 'draft', 'agendado', 'rascunho') OR p_filters->>'kind' = 'events' THEN RETURN false; END IF;
    v_kind := CASE WHEN v_type IN ('return', 'assistance') THEN v_type
      WHEN v_method = 'pickup' THEN 'pickups' ELSE 'deliveries' END;
    RETURN COALESCE(p_filters->>'kind', 'all') IN ('all', v_kind)
      OR (p_filters->>'kind' = 'assemblies' AND v_assembly);
  ELSIF p_scope IN ('assembly_web', 'assembly_mobile') THEN
    IF v_status IN ('draft', 'rascunho') OR NOT v_assembly THEN RETURN false; END IF;
    v_pending := COALESCE(v_appointment_schedule->>'pendingScheduling', 'false') = 'true';
    IF p_scope = 'assembly_mobile' AND (v_pending OR (v_appointment_schedule->>'notInformed' = 'true' AND COALESCE(v_appointment_schedule->>'immediatePickup', 'false') <> 'true')) THEN RETURN false; END IF;
    v_date := public.order_schedule_appointment_date(p_row, p_appointment, false, p_scope = 'assembly_mobile');
    IF p_scope = 'assembly_mobile' AND (COALESCE(v_date, '') = '' OR v_date < pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) THEN RETURN false; END IF;
  ELSE
    RETURN false;
  END IF;

  IF COALESCE(v_date, '') = '' THEN RETURN p_scope = 'assembly_web' AND COALESCE(p_filters->>'dateScope', '') = ''; END IF;
  IF COALESCE(p_filters->>'startDate', '') <> '' AND v_date < p_filters->>'startDate' THEN RETURN false; END IF;
  IF COALESCE(p_filters->>'endDate', '') <> '' AND v_date > p_filters->>'endDate' THEN RETURN false; END IF;
  IF p_filters->>'dateScope' = 'today' THEN RETURN v_date = pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD'); END IF;
  IF p_filters->>'dateScope' = 'tomorrow' THEN RETURN v_date = pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD'); END IF;
  IF p_filters->>'dateScope' = 'next_days' THEN RETURN v_date > pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD'); END IF;
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.order_schedule_matches(p_row jsonb, p_scope text, p_filters jsonb, p_options jsonb)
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
  v_today text;
  v_tomorrow text;
  v_type_matches boolean;
  v_item jsonb;
  v_items jsonb;
  v_label text;
  v_kind text;
  v_assembly boolean := false;
  v_check_assembly boolean :=
    (p_scope = 'agenda' AND p_filters->>'kind' = 'assemblies')
    OR (p_scope = 'erp_schedule' AND v_type <> 'showroom'
      AND (p_filters->'types' ? 'assembly') IS NOT FALSE);
  v_pickup boolean;
BEGIN
  IF p_row->>'deleted' = 'true' OR v_data->>'deleted' = 'true' OR v_status LIKE '%cancel%'
    OR public.order_list_is_test(p_row) THEN RETURN false; END IF;
  v_schedule := COALESCE(v_shipping->'scheduling', v_data->'schedule', v_data->'scheduling', p_row->'schedule', '{}'::jsonb);
  v_appointments := CASE WHEN pg_catalog.jsonb_typeof(v_schedule->'appointments') = 'array' THEN v_schedule->'appointments' ELSE NULL END;
  IF p_scope IN ('erp_schedule', 'logistics', 'route', 'agenda', 'assembly_web', 'assembly_mobile') AND v_appointments IS NOT NULL THEN
    FOR v_appointment IN SELECT value FROM pg_catalog.jsonb_array_elements(v_appointments) LOOP
      IF public.order_schedule_appointment_matches(p_row, p_scope, COALESCE(p_filters, '{}'::jsonb), p_options, v_appointment) THEN RETURN true; END IF;
    END LOOP;
    RETURN false;
  END IF;

  v_method := pg_catalog.lower(COALESCE(NULLIF(p_row->>'delivery_method', ''), NULLIF(v_shipping->>'deliveryMethod', ''), 'delivery'));
  v_pickup := v_method = 'pickup' OR pg_catalog.lower(COALESCE(v_shipping->>'deliveryType', '')) LIKE '%retirada%';
  v_pending := COALESCE(v_schedule->>'pendingScheduling', 'false') = 'true';
  IF p_scope = 'erp_schedule' THEN
    -- A direct match is sufficient even when the assembly filter is also on.
    -- Keep SQL NULL for a missing types filter as in the original predicate.
    v_type_matches := (p_filters->'types' ? 'assistance' AND v_type = 'assistance')
      OR (v_type NOT IN ('assistance','showroom') AND (
        (p_filters->'types' ? 'pickup' AND v_method = 'pickup') OR (p_filters->'types' ? 'delivery' AND v_method = 'delivery')));
    IF v_type_matches THEN v_check_assembly := false; END IF;
  END IF;
  IF v_check_assembly OR p_scope IN ('assembly_web', 'assembly_mobile') THEN
    v_items := CASE WHEN pg_catalog.jsonb_typeof(v_data->'items') = 'array' THEN v_data->'items'
      WHEN pg_catalog.jsonb_typeof(p_row->'items') = 'array' THEN p_row->'items' ELSE '[]'::jsonb END;
  END IF;
  IF p_scope = 'assembly_mobile' OR p_filters->>'dateScope' = 'today' THEN
    v_today := pg_catalog.to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');
  END IF;
  IF p_filters->>'dateScope' IN ('tomorrow', 'next_days') THEN
    v_tomorrow := pg_catalog.to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date + 1, 'YYYY-MM-DD');
  END IF;
  -- Mobile assemblies have their own date below. The agenda and web
  -- assemblies only consume this date when an explicit filter needs it.
  IF p_scope IS DISTINCT FROM 'assembly_mobile' AND (
       (p_scope IS DISTINCT FROM 'agenda' AND p_scope IS DISTINCT FROM 'assembly_web')
       OR COALESCE(p_filters->>'startDate', '') <> ''
       OR COALESCE(p_filters->>'endDate', '') <> ''
       OR COALESCE(p_filters->>'dateScope', '') IN ('today', 'tomorrow', 'next_days')) THEN
    v_date := public.order_operational_schedule_date(p_row, p_scope = 'erp_schedule', p_scope IN ('logistics','route','agenda'));
  END IF;

  IF p_scope = 'erp_schedule' THEN
    IF v_type = 'budget' OR v_status NOT IN ('scheduled','draft','agendado','rascunho','fulfilled','atendido') OR (v_date = '' AND NOT v_pending) THEN RETURN false; END IF;
    -- Preserve the legacy condition when the types filter is missing or null.
    IF v_check_assembly THEN
      SELECT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_items ||
        CASE WHEN pg_catalog.jsonb_typeof(v_data->'assistanceItems') = 'array' THEN v_data->'assistanceItems' ELSE '[]'::jsonb END) i
        JOIN pg_catalog.jsonb_array_elements(p_options) opt ON pg_catalog.lower(pg_catalog.btrim(i->>'handlingType')) = pg_catalog.lower(pg_catalog.btrim(opt->>'label'))
        WHERE opt->>'includeInAssemblySchedule' = 'true') INTO v_assembly;
    END IF;
    IF NOT v_type_matches AND NOT (p_filters->'types' ? 'assembly' AND (v_assembly OR v_type = 'showroom'))
      THEN RETURN false; END IF;
  ELSIF p_scope IN ('assembly_web','assembly_mobile') THEN
    IF v_status IN ('draft','rascunho') THEN RETURN false; END IF;
    IF p_scope = 'assembly_mobile' THEN
      v_date := public.order_schedule_date_value(COALESCE(NULLIF(v_schedule->>'date', ''), NULLIF(v_schedule->>'startDate', ''), p_row->>'scheduled_date', p_row->>'date', v_shipping->>'scheduledDate'));
      IF v_pending OR v_schedule->>'notInformed' = 'true' OR v_data->>'pendingScheduling' = 'true' OR v_date < v_today OR v_date = '' THEN RETURN false; END IF;
    END IF;
    FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(v_items) LOOP
      v_label := COALESCE(NULLIF(v_item->>'handlingType', ''), NULLIF(v_item->>'handling', ''),
        NULLIF(v_data->>'handlingType', ''), NULLIF(v_data->>'handling', ''), NULLIF(v_data->>'deliveryType', ''), v_shipping->>'handlingType', v_shipping->>'handling', '');
      v_kind := public.order_assembly_kind(v_label, p_options);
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
      AND NOT (p_filters->>'kind' = 'assemblies' AND v_assembly) THEN RETURN false; END IF;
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
