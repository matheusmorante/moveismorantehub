-- Keep the existing item order and early exits without expanding the whole
-- JSON array into a set for each appointment.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.order_schedule_appointment_matches(jsonb,text,jsonb,jsonb,jsonb)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '32f4b0d8681863645d9e215833a9cae9'
      AND p.prolang = (SELECT oid FROM pg_catalog.pg_language WHERE lanname = 'plpgsql')
      AND p.prorettype = 'boolean'::regtype AND NOT p.prosecdef
      AND p.provolatile = 's' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Appointment match function changed since review';
  END IF;
END;
$preflight$;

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

  -- Visit only the items needed by the matching rules. An empty array has
  -- an upper bound of -1, so it still leaves v_has_item false.
  FOR v_item_index IN 0..(pg_catalog.jsonb_array_length(v_items) - 1) LOOP
    v_item := v_items -> v_item_index;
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
