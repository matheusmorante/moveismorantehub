-- Restaura o respeito ao marcador order_data->>'autoFulfillExempt' = 'true'
-- em public.auto_fulfill_scheduled_orders() e public.auto_fulfill_scheduled_sales().
-- Pedidos retornados manualmente de 'fulfilled' para 'scheduled' ("Voltar a agendado")
-- nao podem ser reatendidos automaticamente pelo cron a cada minuto enquanto o
-- operador os edita ou os mantem em aberto (evitando ORDER_VERSION_CONFLICT).

CREATE OR REPLACE FUNCTION public.auto_fulfill_scheduled_orders()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_now_sp timestamp := (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo');
  v_business_date date := v_now_sp::date;
  v_without_operator_identity boolean := auth.uid() IS NULL;
  v_sales_only boolean := COALESCE(
    pg_catalog.current_setting('morante.auto_fulfill_sales_only', true) = 'true',
    false
  );
  v_candidate_ids text[] := NULL;
  v_candidate record;
  v_order public.orders%ROWTYPE;
  v_due_timestamp timestamp;
  v_payload jsonb;
  v_processed integer := 0;
  v_version_conflicts integer := 0;
  v_failed integer := 0;
BEGIN
  PERFORM pg_catalog.set_config('morante.auto_fulfill_scheduled_sales', 'true', true);
  PERFORM pg_catalog.set_config('morante.delivery_summary_refresh_enqueued', 'false', true);

  IF v_without_operator_identity THEN
    SELECT COALESCE(pg_catalog.array_agg(o.id), ARRAY[]::text[])
      INTO v_candidate_ids
      FROM public.orders AS o
     WHERE o.status = 'scheduled'::text
       AND COALESCE(o.deleted, false) = false
       AND o.order_type = ANY (ARRAY['sale'::text, 'return'::text, 'assistance'::text])
       AND (NOT v_sales_only OR o.order_type = 'sale'::text)
       AND COALESCE(o.order_data ->> 'is_test'::text, 'false'::text) <> 'true'::text
       AND COALESCE(o.order_data ->> 'isTest'::text, 'false'::text) <> 'true'::text
       AND pg_catalog.lower(
         COALESCE(
           NULLIF(pg_catalog.btrim(o.order_data #>> '{shipping,scheduling,pendingScheduling}'::text[]), ''::text),
           'false'::text
         )
       ) <> 'true'::text
       AND pg_catalog.lower(
         COALESCE(
           NULLIF(pg_catalog.btrim(o.order_data ->> 'autoFulfillExempt'::text), ''::text),
           'false'::text
         )
       ) <> 'true'::text;

    IF pg_catalog.cardinality(v_candidate_ids) = 0 THEN
      RETURN pg_catalog.jsonb_build_object(
        'processed', 0,
        'version_conflicts', 0,
        'failed', 0,
        'brazil_date', v_business_date
      );
    END IF;
  END IF;

  FOR v_candidate IN
    SELECT o.id,
           o.updated_at,
           due_at.deadline AS due_timestamp
      FROM public.orders AS o
      CROSS JOIN LATERAL (
        SELECT payload.order_data
        FROM (
          SELECT o.order_data #> '{}'::text[] AS order_data
          OFFSET 0
        ) AS payload
        WHERE CASE
          WHEN v_without_operator_identity AND (
            payload.order_data->>'is_test' = 'true' OR payload.order_data->>'isTest' = 'true'
          ) THEN false
          ELSE NOT public.is_nfe_hml_test_order(o.id, o.status, o.deleted, payload.order_data)
        END
        OFFSET 0
      ) AS eligible_order
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          eligible_order.order_data #> '{shipping,scheduling}',
          '{}'::jsonb
        ) AS data
        OFFSET 0
      ) AS schedule
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale' THEN NULL
          WHEN (
            pg_catalog.lower(COALESCE(schedule.data ->> 'dateType', '')) = 'range'
            OR pg_catalog.lower(COALESCE(schedule.data ->> 'type', '')) = 'range'
          ) AND NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '') IS NOT NULL
            THEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '')
          ELSE COALESCE(
            o.scheduled_date::text,
            NULLIF(pg_catalog.btrim(schedule.data ->> 'date'), ''),
            NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
          )
        END AS raw_date,
        CASE
          WHEN o.order_type = 'sale'
            AND pg_catalog.jsonb_typeof(schedule.data -> 'appointments') = 'array'
            AND pg_catalog.jsonb_array_length(schedule.data -> 'appointments') > 0
            THEN schedule.data -> 'appointments'
          WHEN o.order_type = 'sale' THEN '[null]'::jsonb
          ELSE '[]'::jsonb
        END AS operations
        OFFSET 0
      ) AS schedule_input
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN schedule_input.raw_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            THEN pg_catalog.left(schedule_input.raw_date, 10)
          WHEN schedule_input.raw_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
            THEN pg_catalog.substr(schedule_input.raw_date, 7, 4) || '-' ||
                 pg_catalog.substr(schedule_input.raw_date, 4, 2) || '-' ||
                 pg_catalog.substr(schedule_input.raw_date, 1, 2)
          ELSE NULL
        END AS iso_date
      ) AS due_date
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'assistance' THEN '00:00:00'
          WHEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(schedule.data ->> 'endTime'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(o.scheduled_end_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_end_time::text))::time, 'HH24:MI:SS')
          WHEN (schedule.data ->> 'time') ~ '[0-9]{1,2}:[0-9]{2}.*([0-9]{1,2}:[0-9]{2})'
            THEN pg_catalog.to_char((regexp_replace(schedule.data ->> 'time', '^.*([0-9]{2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
          WHEN (schedule.data ->> 'time') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((regexp_replace(schedule.data ->> 'time', '^([0-9]{2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(schedule.data ->> 'startTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(schedule.data ->> 'startTime'))::time, 'HH24:MI:SS')
          WHEN NULLIF(pg_catalog.btrim(o.scheduled_start_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
            THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_start_time::text))::time, 'HH24:MI:SS')
          ELSE '23:59:59'
        END AS iso_time
      ) AS due_time
      CROSS JOIN LATERAL (
        SELECT pg_catalog.max(operation_due.deadline) AS deadline
          FROM (
            SELECT CASE
                     WHEN operation_state.pending OR operation_date.iso_date IS NULL THEN NULL
                     WHEN operation_method.delivery_method IN ('pickup', 'retirada', 'retirar', 'pick-up')
                       AND pg_catalog.lower(COALESCE(operation_schedule.data ->> 'immediatePickup', 'false')) = 'true'
                       THEN (operation_date.iso_date || ' ' || operation_time.iso_time)::timestamp
                     ELSE (operation_date.iso_date::date + 1)::timestamp
                   END AS deadline
              FROM (
                SELECT schedule_input.operations -> 0 AS value
                WHERE pg_catalog.jsonb_array_length(schedule_input.operations) = 1
                UNION ALL
                SELECT many.value
                FROM pg_catalog.jsonb_array_elements(schedule_input.operations) AS many(value)
                WHERE pg_catalog.jsonb_array_length(schedule_input.operations) > 1
              ) AS appointment
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN pg_catalog.jsonb_typeof(appointment.value -> 'scheduling') = 'object'
                    THEN appointment.value -> 'scheduling'
                  ELSE schedule.data
                END AS data
                OFFSET 0
              ) AS operation_schedule
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN (
                    pg_catalog.lower(COALESCE(operation_schedule.data ->> 'dateType', '')) = 'range'
                    OR pg_catalog.lower(COALESCE(operation_schedule.data ->> 'type', '')) = 'range'
                  ) AND NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'endDate'), '') IS NOT NULL
                    THEN NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'endDate'), '')
                  ELSE COALESCE(
                    NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'date'), ''),
                    o.scheduled_date::text,
                    NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
                  )
                END AS raw_date
                OFFSET 0
              ) AS operation_raw_date
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN operation_raw_date.raw_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                    THEN pg_catalog.left(operation_raw_date.raw_date, 10)
                  WHEN operation_raw_date.raw_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
                    THEN pg_catalog.substr(operation_raw_date.raw_date, 7, 4) || '-' ||
                         pg_catalog.substr(operation_raw_date.raw_date, 4, 2) || '-' ||
                         pg_catalog.substr(operation_raw_date.raw_date, 1, 2)
                  ELSE NULL
                END AS iso_date
                OFFSET 0
              ) AS operation_date
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'startTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((pg_catalog.btrim(operation_schedule.data ->> 'startTime'))::time, 'HH24:MI:SS')
                  WHEN (operation_schedule.data ->> 'time') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((regexp_replace(operation_schedule.data ->> 'time', '^([0-9]{2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
                  WHEN NULLIF(pg_catalog.btrim(o.scheduled_start_time::text), '') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((pg_catalog.btrim(o.scheduled_start_time::text))::time, 'HH24:MI:SS')
                  ELSE '00:00:00'
                END AS iso_time
              ) AS operation_time
              CROSS JOIN LATERAL (
                SELECT pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'pendingScheduling'), ''), 'false')) = 'true' AS pending
              ) AS operation_state
              CROSS JOIN LATERAL (
                SELECT pg_catalog.lower(pg_catalog.btrim(COALESCE(
                  NULLIF(appointment.value ->> 'deliveryMethod', ''),
                  NULLIF(o.delivery_method, ''),
                  eligible_order.order_data #>> '{shipping,deliveryMethod}',
                  eligible_order.order_data ->> 'deliveryMethod',
                  'delivery'
                ))) AS delivery_method
              ) AS operation_method
            OFFSET 0
          ) AS operation_due
        HAVING o.order_type <> 'sale' OR pg_catalog.bool_and(operation_due.deadline IS NOT NULL)
      ) AS sale_due
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale' THEN sale_due.deadline
          WHEN o.order_type = 'assistance'
            THEN (due_date.iso_date::date + 1)::timestamp
          ELSE (due_date.iso_date || ' ' || due_time.iso_time)::timestamp
        END AS deadline
        OFFSET 0
      ) AS due_at
     WHERE (NOT v_without_operator_identity OR o.id = ANY(v_candidate_ids))
       AND o.order_type IN ('sale', 'return', 'assistance')
       AND (NOT v_sales_only OR o.order_type = 'sale')
       AND o.status = 'scheduled'
       AND COALESCE(o.deleted, false) = false
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(schedule.data ->> 'pendingScheduling'), ''), 'false')) <> 'true'
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'autoFulfillExempt'), ''), 'false')) <> 'true'
       AND (
         (
           o.order_type = 'sale'
           AND pg_catalog.lower(pg_catalog.btrim(COALESCE(
             NULLIF(o.delivery_method, ''),
             eligible_order.order_data #>> '{shipping,deliveryMethod}',
             eligible_order.order_data ->> 'deliveryMethod',
             'delivery'
           ))) IN ('delivery', 'entrega', 'deliver', 'pickup', 'retirada', 'retirar', 'pick-up')
         )
         OR (
           o.order_type = 'return'
           AND pg_catalog.lower(pg_catalog.btrim(COALESCE(
             eligible_order.order_data ->> 'returnMethod',
             eligible_order.order_data ->> 'return_method',
             ''
           ))) = 'store_collection'
         )
         OR o.order_type = 'assistance'
       )
       AND CASE
         WHEN due_at.deadline <= v_now_sp THEN
           CASE WHEN v_without_operator_identity
             THEN NOT public.test_artifact_is_test(
               pg_catalog.jsonb_build_object('order_data', eligible_order.order_data)
             )
             ELSE true
           END
         ELSE false
       END
     ORDER BY due_at.deadline, o.id
  LOOP
    v_due_timestamp := v_candidate.due_timestamp;
    IF v_due_timestamp > (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo') THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = v_candidate.id;
    IF NOT FOUND
       OR v_order.updated_at IS DISTINCT FROM v_candidate.updated_at
       OR v_order.status IS DISTINCT FROM 'scheduled'
       OR v_order.order_type NOT IN ('sale', 'return', 'assistance')
       OR (v_sales_only AND v_order.order_type <> 'sale')
       OR COALESCE(v_order.deleted, false)
       OR pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(v_order.order_data ->> 'autoFulfillExempt'), ''), 'false')) = 'true' THEN
      CONTINUE;
    END IF;

    v_payload := pg_catalog.to_jsonb(v_order) || pg_catalog.jsonb_build_object('status', 'fulfilled');
    BEGIN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', v_order.id, true);
      PERFORM public.update_order_with_inventory_transaction_if_version(
        v_order.id,
        v_candidate.updated_at,
        v_payload,
        COALESCE(v_order.items, '[]'::jsonb),
        COALESCE(v_order.order_data -> 'payments', '[]'::jsonb)
      );
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      v_processed := v_processed + 1;
    EXCEPTION WHEN SQLSTATE '40001' THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      v_version_conflicts := v_version_conflicts + 1;
    WHEN SQLSTATE 'P0001' THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      IF SQLERRM = 'ORDER_VERSION_CONFLICT' THEN
        v_version_conflicts := v_version_conflicts + 1;
      ELSE
        RAISE WARNING 'Automatic order fulfillment skipped order_id=% SQLSTATE=%', v_order.id, SQLSTATE;
        v_failed := v_failed + 1;
      END IF;
    WHEN OTHERS THEN
      PERFORM pg_catalog.set_config('morante.auto_fulfill_order_id', '', true);
      RAISE WARNING 'Automatic order fulfillment skipped order_id=% SQLSTATE=%', v_order.id, SQLSTATE;
      v_failed := v_failed + 1;
    END;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'processed', v_processed,
    'version_conflicts', v_version_conflicts,
    'failed', v_failed,
    'brazil_date', v_business_date
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_fulfill_scheduled_sales()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_business_date date := (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_candidate record;
  v_order public.orders%ROWTYPE;
  v_due_date date;
  v_payload jsonb;
  v_processed integer := 0;
  v_version_conflicts integer := 0;
BEGIN
  PERFORM pg_catalog.set_config('morante.auto_fulfill_scheduled_sales', 'true', true);
  PERFORM pg_catalog.set_config('morante.delivery_summary_refresh_enqueued', 'false', true);

  FOR v_candidate IN
    SELECT o.id, o.updated_at, due_date.iso_date AS due_date
      FROM public.orders AS o
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          o.order_data #> '{shipping,scheduling}',
          o.order_data -> 'schedule',
          '{}'::jsonb
        ) AS data
      ) AS schedule
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN pg_catalog.lower(COALESCE(schedule.data ->> 'dateType', schedule.data ->> 'type', '')) = 'range'
            THEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '')
          ELSE COALESCE(
            NULLIF(pg_catalog.btrim(schedule.data ->> 'date'), ''),
            o.scheduled_date::text
          )
        END AS raw_date
      ) AS raw_schedule_date
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN raw_schedule_date.raw_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            THEN pg_catalog.left(raw_schedule_date.raw_date, 10)
          WHEN raw_schedule_date.raw_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
            THEN pg_catalog.substr(raw_schedule_date.raw_date, 7, 4) || '-' ||
                 pg_catalog.substr(raw_schedule_date.raw_date, 4, 2) || '-' ||
                 pg_catalog.substr(raw_schedule_date.raw_date, 1, 2)
          ELSE NULL
        END AS iso_date
      ) AS due_date
     WHERE o.order_type = 'sale'
       AND o.status = 'scheduled'
       AND COALESCE(o.deleted, false) = false
       AND NOT public.is_nfe_hml_test_order(o.id, o.status, o.deleted, o.order_data)
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(schedule.data ->> 'pendingScheduling'), ''), 'false')) <> 'true'
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(o.order_data ->> 'autoFulfillExempt'), ''), 'false')) <> 'true'
       AND pg_catalog.lower(pg_catalog.btrim(COALESCE(
         NULLIF(o.delivery_method, ''),
         o.order_data #>> '{shipping,deliveryMethod}',
         o.order_data ->> 'deliveryMethod',
         ''
       ))) IN ('delivery', 'entrega', 'deliver', 'pickup', 'retirada', 'retirar', 'pick-up')
       AND due_date.iso_date < v_business_date::text
     ORDER BY due_date.iso_date, o.id
  LOOP
    BEGIN
      v_due_date := v_candidate.due_date::date;
    EXCEPTION WHEN data_exception THEN
      CONTINUE;
    END;
    IF v_due_date >= v_business_date THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = v_candidate.id;
    IF NOT FOUND
       OR v_order.updated_at IS DISTINCT FROM v_candidate.updated_at
       OR v_order.status IS DISTINCT FROM 'scheduled'
       OR v_order.order_type IS DISTINCT FROM 'sale'
       OR COALESCE(v_order.deleted, false)
       OR pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(v_order.order_data ->> 'autoFulfillExempt'), ''), 'false')) = 'true' THEN
      CONTINUE;
    END IF;

    v_payload := pg_catalog.to_jsonb(v_order) || pg_catalog.jsonb_build_object('status', 'fulfilled');
    BEGIN
      PERFORM public.update_order_with_inventory_transaction_if_version(
        v_order.id,
        v_candidate.updated_at,
        v_payload,
        COALESCE(v_order.items, '[]'::jsonb),
        COALESCE(v_order.order_data -> 'payments', '[]'::jsonb)
      );
      v_processed := v_processed + 1;
    EXCEPTION WHEN SQLSTATE '40001' THEN
      v_version_conflicts := v_version_conflicts + 1;
    END;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'processed', v_processed,
    'version_conflicts', v_version_conflicts,
    'brazil_date', v_business_date
  );
END;
$function$;
