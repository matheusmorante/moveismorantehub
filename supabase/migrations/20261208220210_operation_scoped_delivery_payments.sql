-- Keep sale payments assigned to their appointment when a mobile delivery confirms collection.
-- Older orders without appointment payment arrays retain the legacy shared-payment path.
CREATE OR REPLACE FUNCTION public.apply_order_delivery_operation(
  p_order_id text, p_operation_id text, p_event_id text, p_event_type text,
  p_expected_revision integer, p_patch jsonb, p_expected_payments jsonb DEFAULT NULL,
  p_payments jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE
  v_order public.orders%ROWTYPE;
  v_operation public.order_delivery_operations%ROWTYPE;
  v_appointment jsonb;
  v_state jsonb := '{}'::jsonb;
  v_next jsonb;
  v_status text;
  v_events jsonb := '[]'::jsonb;
  v_snapshot jsonb;
  v_current_payments jsonb;
  v_current_normalized jsonb;
  v_comparable_current jsonb;
  v_comparable_desired jsonb;
  v_skip_payment_update boolean := false;
  v_payment jsonb;
  v_payment_index integer;
  v_paid numeric := 0;
  v_total numeric := 0;
  v_is_operation_scoped boolean := false;
  v_persisted_payments jsonb;
  v_appointments jsonb;
  v_flat_payments jsonb;
  v_order_data jsonb;
  v_event_time timestamptz := now();
  v_any_started boolean;
  v_any_arrived boolean;
  v_any_finished boolean;
  v_all_finished boolean := false;
BEGIN
  IF p_order_id IS NULL OR p_operation_id IS NULL OR p_operation_id = '' OR p_event_id IS NULL OR p_event_id = ''
     OR p_expected_revision IS NULL OR p_expected_revision < 0 OR jsonb_typeof(p_patch) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
  END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'ENTITY_NOT_FOUND'); END IF;
  v_order_data := coalesce(v_order.order_data, '{}'::jsonb);
  -- A response can time out after commit, including after the final operation
  -- fulfilled the order. A retry of the same event must remain idempotent.
  SELECT * INTO v_operation FROM public.order_delivery_operations
    WHERE order_id = p_order_id AND appointment_id = p_operation_id;
  IF FOUND AND v_operation.applied_events ? p_event_id THEN
    RETURN jsonb_build_object('success',true,'server_version',v_order.version,
      'server_state',public.read_delivery_operation_order_state(p_order_id));
  END IF;
  IF coalesce(v_order.status,'') NOT IN ('scheduled', 'agendado') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
  END IF;
  IF jsonb_typeof(v_order_data #> '{shipping,scheduling,appointments}') IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
  END IF;
  IF NOT public.delivery_operation_allocations_valid(v_order_data) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
  END IF;
  SELECT a.value INTO v_appointment
  FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}') a(value)
  WHERE a.value->>'id' = p_operation_id;
  IF v_appointment IS NULL OR
     (SELECT count(*) FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}') a(value)
       WHERE a.value->>'id' = p_operation_id) <> 1 OR
     lower(coalesce(v_appointment->>'deliveryMethod', v_order_data #>> '{shipping,deliveryMethod}', 'delivery')) NOT IN ('delivery', 'entrega') OR
     (jsonb_typeof(v_appointment->'itemIds') IS DISTINCT FROM 'array' AND jsonb_typeof(v_appointment->'itemQuantities') IS DISTINCT FROM 'object') OR
     NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_order_data->'items') = 'array'
       THEN v_order_data->'items' ELSE '[]'::jsonb END) i(value)
       WHERE (coalesce(v_appointment->'itemIds','[]'::jsonb) ? coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id','') OR
              coalesce(v_appointment->'itemQuantities','{}'::jsonb) ? coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id',''))
         AND CASE WHEN coalesce(v_appointment->'itemQuantities'->>coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id',''),i.value->>'quantity','0') ~ '^[0-9]+([.][0-9]+)?$'
           THEN (coalesce(v_appointment->'itemQuantities'->>coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id',''),i.value->>'quantity','0'))::numeric > 0 ELSE false END) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
  END IF;
  SELECT * INTO v_operation FROM public.order_delivery_operations
    WHERE order_id = p_order_id AND appointment_id = p_operation_id;
  IF FOUND THEN
    v_state := v_operation.state;
    v_events := v_operation.applied_events;
    IF v_events ? p_event_id THEN
      RETURN jsonb_build_object('success', true, 'server_version', v_order.version,
        'server_state', public.read_delivery_operation_order_state(p_order_id));
    END IF;
  ELSE
    v_operation.revision := 0;
    -- Old order-level progress cannot be attributed safely to one operation.
    IF NOT EXISTS (SELECT 1 FROM public.order_delivery_operations WHERE order_id = p_order_id) AND
       (v_order.delivery_started_at IS NOT NULL OR v_order.delivery_finished_at IS NOT NULL OR
       coalesce(v_order.delivery_status, v_order_data->>'deliveryStatus', '') IN ('in_progress','arrived','in_service','completed','unattended')) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
    END IF;
  END IF;
  IF v_operation.revision <> p_expected_revision THEN
    RETURN jsonb_build_object('success', false, 'reason', 'VERSION_CONFLICT');
  END IF;
  v_status := coalesce(v_state->>'deliveryStatus', '');
  v_next := v_state;
  CASE p_event_type
    WHEN 'DELIVERY_START_PREPARATION' THEN
      IF v_status <> '' OR coalesce(p_patch->>'deliveryPreparationStartedAt','') = '' THEN RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED'); END IF;
      v_next := v_next || jsonb_build_object('deliveryPreparationStartedAt', p_patch->'deliveryPreparationStartedAt');
    WHEN 'DELIVERY_START_ROUTE' THEN
      IF v_status <> '' OR coalesce(p_patch->>'deliveryStartedAt','') = '' OR jsonb_typeof(p_patch->'deliveryChecklist') IS DISTINCT FROM 'array' OR
         EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_patch->'deliveryChecklist')='array' THEN p_patch->'deliveryChecklist' ELSE '[]'::jsonb END) i WHERE i->>'checked' IS DISTINCT FROM 'true') OR
         jsonb_typeof(p_patch->'deliveryResponsibles') IS DISTINCT FROM 'array' OR jsonb_array_length(CASE WHEN jsonb_typeof(p_patch->'deliveryResponsibles')='array' THEN p_patch->'deliveryResponsibles' ELSE '[]'::jsonb END) = 0 THEN
        RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
      END IF;
      v_next := v_next || jsonb_build_object('deliveryStatus','in_progress','deliveryStartedAt',p_patch->'deliveryStartedAt',
        'deliveryPreparationStartedAt',NULL,'deliveryChecklist',p_patch->'deliveryChecklist',
        'deliveryResponsibles',p_patch->'deliveryResponsibles','deliveryResponsibleName',p_patch->'deliveryResponsibleName',
        'deliveryResponsibleId',p_patch->'deliveryResponsibleId');
    WHEN 'DELIVERY_ARRIVE_DESTINATION' THEN
      IF v_status <> 'in_progress' OR coalesce(p_patch->>'deliveryArrivedAt','') = '' THEN RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED'); END IF;
      v_next := v_next || jsonb_build_object('deliveryStatus','arrived','deliveryArrivedAt',p_patch->'deliveryArrivedAt');
    WHEN 'DELIVERY_START_SERVICE' THEN
      IF v_status <> 'arrived' OR coalesce(p_patch->>'deliveryServiceStartedAt','') = '' THEN RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED'); END IF;
      v_next := v_next || jsonb_build_object('deliveryStatus','in_service','deliveryServiceStartedAt',p_patch->'deliveryServiceStartedAt');
    WHEN 'DELIVERY_FINISH' THEN
      IF v_status <> 'in_service' OR coalesce(p_patch->>'deliveryFinishedAt','') = '' OR jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(CASE WHEN jsonb_typeof(p_payments)='array' THEN p_payments ELSE '[]'::jsonb END) = 0 OR
         EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_payments)='array' THEN p_payments ELSE '[]'::jsonb END) p(value)
           WHERE lower(coalesce(p.value->>'status','')) NOT IN ('pago','paid') OR
             (p.value ? 'amount' AND CASE WHEN jsonb_typeof(p.value->'amount')='number' THEN (p.value->>'amount')::numeric < 0 ELSE true END) OR
             (p.value ? 'fee' AND CASE WHEN jsonb_typeof(p.value->'fee')='number' THEN (p.value->>'fee')::numeric < 0 ELSE true END)) THEN
        RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
      END IF;
      IF jsonb_typeof(p_expected_payments) IS DISTINCT FROM 'object' THEN
        RETURN jsonb_build_object('success', false, 'reason', 'VERSION_CONFLICT');
      END IF;
      v_is_operation_scoped := p_expected_payments->>'scope' = 'operation';
      IF v_is_operation_scoped THEN
        IF jsonb_typeof(p_expected_payments->'payments') IS DISTINCT FROM 'array' OR
           jsonb_typeof(v_appointment->'payments') IS DISTINCT FROM 'array' OR
           v_appointment->'payments' IS DISTINCT FROM p_expected_payments->'payments' OR
           EXISTS (SELECT 1
             FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}') a(value)
             WHERE jsonb_typeof(a.value->'payments') IS DISTINCT FROM 'array') THEN
          RETURN jsonb_build_object('success', false, 'reason', 'VERSION_CONFLICT');
        END IF;
        SELECT coalesce(jsonb_agg(
          CASE WHEN a.value->>'id' = p_operation_id
            THEN a.value || jsonb_build_object('payments', p_payments)
            ELSE a.value
          END ORDER BY a.ordinality
        ), '[]'::jsonb)
        INTO v_appointments
        FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}')
          WITH ORDINALITY a(value, ordinality);
        SELECT coalesce(jsonb_agg(p.value ORDER BY a.ordinality, p.ordinality), '[]'::jsonb)
        INTO v_flat_payments
        FROM jsonb_array_elements(v_appointments) WITH ORDINALITY a(value, ordinality)
        CROSS JOIN LATERAL jsonb_array_elements(a.value->'payments')
          WITH ORDINALITY p(value, ordinality);
        v_order_data := jsonb_set(
          v_order_data,
          '{shipping,scheduling,appointments}',
          v_appointments,
          true
        );
        v_persisted_payments := v_flat_payments;
      ELSE
        -- Older clients submit the whole order payment list. Reject them for a
        -- scoped operation so they cannot confirm or overwrite another operation's payments.
        IF jsonb_typeof(v_appointment->'payments') = 'array' THEN
          RETURN jsonb_build_object('success', false, 'reason', 'VERSION_CONFLICT');
        END IF;
        v_snapshot := public.read_delivery_operation_order_state(p_order_id);
        v_current_payments := coalesce(v_order_data->'payments', 'null'::jsonb);
        v_current_normalized := v_snapshot #> '{order_data,__sharedPaymentSnapshot,normalized}';
        IF v_current_payments IS DISTINCT FROM coalesce(p_expected_payments->'orderData','null'::jsonb) OR
           v_current_normalized IS DISTINCT FROM coalesce(p_expected_payments->'normalized','[]'::jsonb) THEN
          SELECT coalesce(jsonb_agg(jsonb_build_object('index',p.payment_index,'method',coalesce(p.payment_method,''),'amount',p.amount,
            'fee',coalesce(p.fee,0),'feeType',coalesce(p.fee_type,'fixed'),'status',lower(coalesce(p.status,'')),
            'installments',coalesce(p.installments,1)) ORDER BY p.payment_index),'[]'::jsonb)
            INTO v_comparable_current FROM public.order_payments p WHERE p.order_id=p_order_id;
          SELECT coalesce(jsonb_agg(jsonb_build_object('index',p.ordinality,'method',coalesce(p.value->>'method',''),
            'amount',coalesce((p.value->>'amount')::numeric,0),'fee',coalesce((p.value->>'fee')::numeric,0),
            'feeType',coalesce(p.value->>'feeType','fixed'),'status',lower(coalesce(p.value->>'status','')),
            'installments',coalesce((p.value->>'installments')::integer,1)) ORDER BY p.ordinality),'[]'::jsonb)
            INTO v_comparable_desired FROM jsonb_array_elements(p_payments) WITH ORDINALITY p(value,ordinality);
          IF v_comparable_current IS DISTINCT FROM v_comparable_desired THEN
            RETURN jsonb_build_object('success', false, 'reason', 'VERSION_CONFLICT');
          END IF;
          -- Legacy orders still have one shared order-wide payment list.
          v_skip_payment_update := true;
        END IF;
        IF EXISTS (SELECT 1 FROM public.order_payments p WHERE p.order_id=p_order_id
          AND (p.payment_index < 1 OR p.payment_index > jsonb_array_length(p_payments))) THEN
          RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
        END IF;
        v_persisted_payments := p_payments;
      END IF;
      SELECT coalesce(sum(coalesce((p.value->>'amount')::numeric,0) +
        CASE WHEN p.value->>'feeType'='percentage' THEN coalesce((p.value->>'amount')::numeric,0) * coalesce((p.value->>'fee')::numeric,0) / 100
          ELSE coalesce((p.value->>'fee')::numeric,0) END),0)
        INTO v_paid FROM jsonb_array_elements(v_persisted_payments) p(value);
      v_total := coalesce(nullif(v_order_data #>> '{paymentsSummary,totalOrderValue}','')::numeric, v_paid);
      IF NOT v_skip_payment_update THEN
        v_payment_index := 0;
        FOR v_payment IN SELECT value FROM jsonb_array_elements(v_persisted_payments) LOOP
          v_payment_index := v_payment_index + 1;
          INSERT INTO public.order_payments(order_id,payment_index,payment_method,amount,fee,fee_type,status,installments,paid_at)
          VALUES (p_order_id,v_payment_index,v_payment->>'method',coalesce((v_payment->>'amount')::numeric,0),
            coalesce((v_payment->>'fee')::numeric,0),coalesce(v_payment->>'feeType','fixed'),
            coalesce(v_payment->>'status','PAGO'),coalesce((v_payment->>'installments')::integer,1),
            coalesce(nullif(v_payment->>'paymentDate',''),nullif(v_payment->>'date',''))::timestamptz)
          ON CONFLICT (order_id,payment_index) DO UPDATE SET payment_method=excluded.payment_method,
            amount=excluded.amount,fee=excluded.fee,fee_type=excluded.fee_type,status=excluded.status,
            installments=excluded.installments, paid_at=CASE WHEN excluded.paid_at IS NOT NULL THEN excluded.paid_at
              WHEN lower(coalesce(public.order_payments.status,'')) IN ('pago','paid') THEN public.order_payments.paid_at ELSE NULL END;
        END LOOP;
        v_order_data := v_order_data || jsonb_build_object('payments', v_persisted_payments, 'paymentsSummary',
          coalesce(v_order_data->'paymentsSummary','{}'::jsonb) || jsonb_build_object('totalOrderValue',v_total,
            'totalPaid',v_paid,'totalAmountPaid',v_paid,'amountRemaining',greatest(0,v_total-v_paid)));
      END IF;
      v_next := v_next || jsonb_build_object('deliveryStatus','completed','deliveryFinishedAt',p_patch->'deliveryFinishedAt');
    WHEN 'DELIVERY_UNATTENDED' THEN
      IF v_status NOT IN ('','arrived','in_service') OR coalesce(p_patch->>'unattendedAt','') = '' OR
         (v_status = '' AND coalesce(p_patch->>'unattendedReason','') NOT IN
           ('Cliente não poderá receber no momento','Cliente quer Cancelar','Problema no veículo','Outro motivo')) OR
         (v_status <> '' AND coalesce(p_patch->>'unattendedReason','') NOT IN
           ('Cliente comunicou que está ausente','Ninguém Atendeu no Local','Outro Motivo')) OR
         (v_status = '' AND p_patch->>'unattendedReason' = 'Outro motivo' AND btrim(coalesce(p_patch->>'unattendedNotes','')) = '') OR
         jsonb_typeof(p_patch->'unattendedProofUrls') IS DISTINCT FROM 'array' OR EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_patch->'unattendedProofUrls')='array' THEN p_patch->'unattendedProofUrls' ELSE '[]'::jsonb END) u(value)
           WHERE value ~* '^(file|content|blob|data):') OR
         jsonb_array_length(CASE WHEN jsonb_typeof(p_patch->'unattendedProofUrls')='array' THEN p_patch->'unattendedProofUrls' ELSE '[]'::jsonb END) > 5 OR
         (p_patch->>'unattendedReason' = 'Ninguém Atendeu no Local' AND jsonb_array_length(CASE WHEN jsonb_typeof(p_patch->'unattendedProofUrls')='array' THEN p_patch->'unattendedProofUrls' ELSE '[]'::jsonb END) = 0) THEN
        RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
      END IF;
      v_next := v_next || jsonb_build_object('deliveryStatus','unattended','unattendedAt',p_patch->'unattendedAt',
        'unattendedReason',p_patch->'unattendedReason','unattendedNotes',p_patch->'unattendedNotes',
        'unattendedProofUrl',p_patch->'unattendedProofUrl','unattendedProofUrls',p_patch->'unattendedProofUrls');
    WHEN 'DELIVERY_STEP_BACK' THEN
      IF NOT coalesce(((v_status = 'in_progress' AND p_patch->>'deliveryStatus' IS NULL) OR
              (v_status = 'arrived' AND p_patch->>'deliveryStatus' = 'in_progress') OR
              (v_status = 'in_service' AND p_patch->>'deliveryStatus' = 'arrived')),false) THEN
        RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED');
      END IF;
      IF v_status = 'in_progress' THEN
        IF coalesce(p_patch->>'deliveryPreparationStartedAt','') = '' THEN RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED'); END IF;
        v_next := v_next || jsonb_build_object('deliveryStatus',NULL,'deliveryPreparationStartedAt',p_patch->'deliveryPreparationStartedAt',
          'deliveryStartedAt',NULL,'deliveryArrivedAt',NULL,'deliveryServiceStartedAt',NULL);
      ELSIF v_status = 'arrived' THEN
        v_next := v_next || jsonb_build_object('deliveryStatus','in_progress','deliveryArrivedAt',NULL,'deliveryServiceStartedAt',NULL);
      ELSE
        v_next := v_next || jsonb_build_object('deliveryStatus','arrived','deliveryServiceStartedAt',NULL);
      END IF;
    WHEN 'DELIVERY_CANCEL' THEN
      IF v_status IN ('completed','unattended') THEN RETURN jsonb_build_object('success', false, 'reason', 'BUSINESS_RULE_REJECTED'); END IF;
      v_next := '{}'::jsonb;
    ELSE RETURN jsonb_build_object('success', false, 'reason', 'UNSUPPORTED_OPERATION');
  END CASE;
  PERFORM pg_catalog.set_config('morantehub.delivery_operation_write','1',true);
  INSERT INTO public.order_delivery_operations(order_id, appointment_id, revision, state, applied_events, updated_at)
    VALUES (p_order_id, p_operation_id, p_expected_revision + 1, v_next, v_events || to_jsonb(p_event_id), now())
    ON CONFLICT (order_id, appointment_id) DO UPDATE SET revision = excluded.revision,
      state = excluded.state, applied_events = excluded.applied_events, updated_at = excluded.updated_at;
  PERFORM pg_catalog.set_config('morantehub.delivery_operation_write','',true);

  -- Preserve the existing order-level physical circulation signals while at
  -- least one operation has reached the corresponding stage.
  SELECT coalesce(bool_or(nullif(state->>'deliveryStartedAt','') IS NOT NULL), false),
         coalesce(bool_or(nullif(state->>'deliveryArrivedAt','') IS NOT NULL), false),
         coalesce(bool_or(state->>'deliveryStatus' = 'completed'), false)
    INTO v_any_started,v_any_arrived,v_any_finished
    FROM public.order_delivery_operations WHERE order_id = p_order_id;
  IF p_event_type = 'DELIVERY_FINISH' THEN
    -- Close the order only after all assigned deliveries are complete, immediate
    -- pickups are marked as such, and every item quantity is allocated.
    SELECT jsonb_array_length(v_order_data #> '{shipping,scheduling,appointments}') > 0
      AND jsonb_array_length(CASE WHEN jsonb_typeof(v_order_data->'items') = 'array' THEN v_order_data->'items' ELSE '[]'::jsonb END) > 0
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}') a(value)
        LEFT JOIN public.order_delivery_operations d ON d.order_id=p_order_id AND d.appointment_id=a.value->>'id'
        WHERE NOT coalesce((
          (lower(coalesce(a.value->>'deliveryMethod',v_order_data#>>'{shipping,deliveryMethod}','delivery')) IN ('delivery','entrega')
            AND d.state->>'deliveryStatus' = 'completed') OR
          (lower(coalesce(a.value->>'deliveryMethod',v_order_data#>>'{shipping,deliveryMethod}','delivery')) IN ('pickup','retirada')
            AND a.value#>>'{scheduling,immediatePickup}' = 'true')),false)
      ) AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_order_data->'items') = 'array' THEN v_order_data->'items' ELSE '[]'::jsonb END) i(value)
        WHERE CASE WHEN coalesce(i.value->>'quantity','') ~ '^[0-9]+([.][0-9]+)?$' THEN
          (i.value->>'quantity')::numeric <= 0 OR (i.value->>'quantity')::numeric <> coalesce((
            SELECT sum(CASE WHEN coalesce(a.value->'itemQuantities'->>coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id',''), i.value->>'quantity','') ~ '^[0-9]+([.][0-9]+)?$'
              THEN coalesce(a.value->'itemQuantities'->>coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id',''), i.value->>'quantity')::numeric ELSE 0 END)
            FROM jsonb_array_elements(v_order_data #> '{shipping,scheduling,appointments}') a(value)
            WHERE coalesce(a.value->'itemIds','[]'::jsonb) ? coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id','') OR
              coalesce(a.value->'itemQuantities','{}'::jsonb) ? coalesce(nullif(i.value->>'orderItemId',''),i.value->>'id','')
          ),0) ELSE true END
      ) INTO v_all_finished;
    IF v_all_finished THEN v_order_data := v_order_data || jsonb_build_object('status','fulfilled'); END IF;
    UPDATE public.orders SET order_data = v_order_data,
      status = CASE WHEN v_all_finished THEN 'fulfilled' ELSE status END,
      delivery_status = CASE WHEN v_all_finished THEN 'completed' WHEN v_any_started THEN 'in_progress' ELSE NULL END,
      delivery_started_at = CASE WHEN v_any_started THEN coalesce(delivery_started_at,v_event_time) ELSE NULL END,
      delivery_arrived_at = CASE WHEN v_any_arrived THEN coalesce(delivery_arrived_at,v_event_time) ELSE NULL END,
      delivery_finished_at = CASE WHEN v_any_finished THEN coalesce(delivery_finished_at,v_event_time) ELSE NULL END
      WHERE id = p_order_id RETURNING * INTO v_order;
  ELSE
    UPDATE public.orders SET
      delivery_status = CASE WHEN v_any_started THEN 'in_progress' ELSE NULL END,
      delivery_started_at = CASE WHEN v_any_started THEN coalesce(delivery_started_at,v_event_time) ELSE NULL END,
      delivery_arrived_at = CASE WHEN v_any_arrived THEN coalesce(delivery_arrived_at,v_event_time) ELSE NULL END,
      delivery_finished_at = CASE WHEN v_any_finished THEN coalesce(delivery_finished_at,v_event_time) ELSE NULL END
      WHERE id = p_order_id RETURNING * INTO v_order;
  END IF;
  RETURN jsonb_build_object('success', true, 'server_version', v_order.version,
    'server_state', public.read_delivery_operation_order_state(p_order_id));
END;
$fn$;
REVOKE ALL ON FUNCTION public.apply_order_delivery_operation(text,text,text,text,integer,jsonb,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_order_delivery_operation(text,text,text,text,integer,jsonb,jsonb,jsonb) TO authenticated, service_role;
