-- Reuse decoded order data within the automatic selection and each summary.
DO $guard$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.auto_fulfill_scheduled_orders()'::pg_catalog.regprocedure)
      IS DISTINCT FROM '5f17a74128604ca192cd617c7a94c8f8' THEN
    RAISE EXCEPTION 'auto_fulfill_scheduled_orders changed since the reviewed definition';
  END IF;

  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.read_order_summaries(text[])'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'c1fe61ae378fa618c9bae31558222d0d' THEN
    RAISE EXCEPTION 'read_order_summaries changed since the reviewed definition';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.auto_fulfill_scheduled_orders()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_now_sp timestamp := (pg_catalog.clock_timestamp() AT TIME ZONE 'America/Sao_Paulo');
  v_business_date date := v_now_sp::date;
  v_sales_only boolean := COALESCE(
    pg_catalog.current_setting('morante.auto_fulfill_sales_only', true) = 'true',
    false
  );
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

  FOR v_candidate IN
    SELECT o.id,
           o.updated_at,
           due_at.deadline AS due_timestamp
      FROM public.orders AS o
      CROSS JOIN LATERAL (
        SELECT payload.order_data
        FROM (
          -- Decode once for the test guard and the scheduling fields.
          SELECT o.order_data #> '{}'::text[] AS order_data
          OFFSET 0
        ) AS payload
        WHERE NOT public.is_nfe_hml_test_order(o.id, o.status, o.deleted, payload.order_data)
        OFFSET 0
      ) AS eligible_order
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          eligible_order.order_data #> '{shipping,scheduling}',
          '{}'::jsonb
        ) AS data
        -- Keep the extracted schedule available to all of this row's checks.
        OFFSET 0
      ) AS schedule
      CROSS JOIN LATERAL (
        SELECT CASE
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
        SELECT CASE
          WHEN o.order_type = 'sale'
            AND pg_catalog.jsonb_typeof(schedule.data -> 'appointments') = 'array'
            AND pg_catalog.jsonb_array_length(schedule.data -> 'appointments') > 0
            THEN schedule.data -> 'appointments'
          WHEN o.order_type = 'sale'
            THEN pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
              'deliveryMethod', COALESCE(
                NULLIF(o.delivery_method, ''),
                eligible_order.order_data #>> '{shipping,deliveryMethod}',
                eligible_order.order_data ->> 'deliveryMethod',
                'delivery'
              ),
              'scheduling', schedule.data
            ))
          ELSE '[]'::jsonb
        END AS operations
      ) AS sale_operations
      CROSS JOIN LATERAL (
        SELECT pg_catalog.count(*) AS operation_count,
               pg_catalog.count(operation_due.deadline) AS valid_operation_count,
               pg_catalog.bool_or(operation_due.pending) AS has_pending,
               pg_catalog.max(operation_due.deadline) AS deadline
          FROM (
            SELECT operation_state.pending,
                   CASE
                     WHEN operation_date.iso_date IS NULL OR operation_state.pending THEN NULL
                     WHEN operation_method.delivery_method IN ('pickup', 'retirada', 'retirar', 'pick-up')
                       AND pg_catalog.lower(COALESCE(operation_schedule.data ->> 'immediatePickup', 'false')) = 'true'
                       THEN (operation_date.iso_date || ' ' || operation_time.iso_time)::timestamp
                     ELSE (operation_date.iso_date::date + 1)::timestamp
                   END AS deadline
              FROM pg_catalog.jsonb_array_elements(sale_operations.operations) AS appointment(value)
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN pg_catalog.jsonb_typeof(appointment.value -> 'scheduling') = 'object'
                    THEN appointment.value -> 'scheduling'
                  ELSE schedule.data
                END AS data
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
              ) AS operation_date
              CROSS JOIN LATERAL (
                SELECT CASE
                  WHEN NULLIF(pg_catalog.btrim(operation_schedule.data ->> 'startTime'), '') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((pg_catalog.btrim(operation_schedule.data ->> 'startTime'))::time, 'HH24:MI:SS')
                  WHEN (operation_schedule.data ->> 'time') ~ '^[0-9]{1,2}:[0-9]{2}'
                    THEN pg_catalog.to_char((regexp_replace(operation_schedule.data ->> 'time', '^([0-9]{1,2}:[0-9]{2}).*$', '\1'))::time, 'HH24:MI:SS')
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
          ) AS operation_due
      ) AS sale_due
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale' AND sale_due.operation_count > 0
            THEN sale_due.deadline
          WHEN o.order_type IN ('sale', 'assistance')
            THEN (due_date.iso_date::date + 1)::timestamp
          ELSE (due_date.iso_date || ' ' || due_time.iso_time)::timestamp
        END AS deadline
        -- Reuse the same computed deadline for filtering, sorting, and processing.
        OFFSET 0
      ) AS due_at
     WHERE o.order_type IN ('sale', 'return', 'assistance')
       AND (NOT v_sales_only OR o.order_type = 'sale')
       AND o.status = 'scheduled'
       AND COALESCE(o.deleted, false) = false
       AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(schedule.data ->> 'pendingScheduling'), ''), 'false')) <> 'true'
       AND (o.order_type <> 'sale' OR NOT COALESCE(sale_due.has_pending, false))
       AND (o.order_type <> 'sale' OR sale_due.operation_count = sale_due.valid_operation_count)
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
       AND due_at.deadline IS NOT NULL
       AND due_at.deadline <= v_now_sp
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
       OR COALESCE(v_order.deleted, false) THEN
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

CREATE OR REPLACE FUNCTION public.read_order_summaries(p_ids text[])
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH selected_orders AS MATERIALIZED (
    SELECT
      o.id, o.order_number, o.status, o.customer_id, o.customer_name,
      o.seller_id, o.seller_name, o.total_amount, o.payment_method, o.channel,
      o.notes, o.created_at, o.updated_at, o.order_type, o.order_index,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.delivery_method, o.delivery_status,
      o.delivery_arrived_at, o.delivery_started_at, o.delivery_finished_at, o.marketing_origin, o.items_subtotal,
      o.total_discount, o.total_cost, o.stock_processed, o.is_stock_checked, o.deleted,
      o.deleted_at, o.return_order_id, o.linked_order_id, o.returned_total_amount, o.original_sold_total,
      o.return_kind, o.version, o.order_data, o.items
    FROM public.orders AS o
    WHERE o.id = ANY(p_ids)
  ), items_by_order AS (
    SELECT i.order_id, pg_catalog.jsonb_agg(
      (coalesce(i.item_snapshot, '{}'::jsonb) - ARRAY['fiscal', 'images', 'technicalSpecs', 'fiscalSnapshot']::text[])
      || pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
        'id', i.id, 'orderItemId', coalesce(nullif(i.item_snapshot->>'orderItemId', ''), i.id::text),
        'productId', i.product_id, 'variationId', i.variation_id, 'code', i.code, 'description', i.description,
        'quantity', i.quantity, 'unitPrice', i.unit_price, 'unitDiscount', i.unit_discount, 'discountType', i.discount_type,
        'costPrice', i.cost_price, 'condition', i.condition, 'handlingType', i.handling_type, 'observation', i.observation,
        'isTemporaryProduct', i.is_temporary_product, 'returnedQuantity', i.returned_quantity,
        'returnedUnitPrice', i.returned_unit_price, 'returnedTotalValue', i.returned_total_value,
        'originalUnitPrice', i.original_unit_price, 'originalTotalValue', i.original_total_value
      ))
      ORDER BY i.item_index, i.id
    ) AS items
    FROM public.order_items AS i
    WHERE i.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY i.order_id
  ), payments_by_order AS (
    SELECT p.order_id, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'payment_index', p.payment_index, 'payment_method', p.payment_method,
      'amount', p.amount, 'fee', p.fee, 'fee_type', p.fee_type, 'status', p.status,
      'installments', p.installments, 'paid_at', p.paid_at
    ) ORDER BY p.payment_index) AS payments
    FROM public.order_payments AS p
    WHERE p.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY p.order_id
  ), operations_by_order AS (
    SELECT d.order_id, pg_catalog.jsonb_build_object('deliveryOperations', pg_catalog.jsonb_object_agg(
      d.appointment_id, d.state || pg_catalog.jsonb_build_object('revision', d.revision)
    )) AS operations
    FROM public.order_delivery_operations AS d
    WHERE d.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY d.order_id
  )
  SELECT pg_catalog.jsonb_build_object(
    'id', o.id,
    'order_number', o.order_number,
    'status', o.status,
    'customer_id', o.customer_id,
    'customer_name', o.customer_name,
    'seller_id', o.seller_id,
    'seller_name', o.seller_name,
    'total_amount', o.total_amount,
    'payment_method', o.payment_method,
    'channel', o.channel,
    'notes', o.notes,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'order_type', o.order_type,
    'order_index', o.order_index,
    'scheduled_date', o.scheduled_date,
    'scheduled_start_time', o.scheduled_start_time,
    'scheduled_end_time', o.scheduled_end_time,
    'delivery_method', o.delivery_method,
    'delivery_status', o.delivery_status,
    'delivery_arrived_at', o.delivery_arrived_at,
    'delivery_started_at', o.delivery_started_at,
    'delivery_finished_at', o.delivery_finished_at,
    'marketing_origin', o.marketing_origin,
    'items_subtotal', o.items_subtotal,
    'total_discount', o.total_discount,
    'total_cost', o.total_cost,
    'stock_processed', o.stock_processed,
    'is_stock_checked', o.is_stock_checked,
    'deleted', o.deleted,
    'deleted_at', o.deleted_at,
    'return_order_id', o.return_order_id,
    'linked_order_id', o.linked_order_id,
    'returned_total_amount', o.returned_total_amount,
    'original_sold_total', o.original_sold_total,
    'return_kind', o.return_kind,
    'version', o.version,
    '__orderSummary', true,
    'order_payments', coalesce(p.payments, '[]'::jsonb),
    'order_data',
      (
        SELECT (coalesce(payload.data, '{}'::jsonb)
          - ARRAY['items', 'shipping', 'fiscalContext', 'fiscalSnapshot', 'nfeXml', 'xml', 'deliveryOperations']::text[])
          || pg_catalog.jsonb_build_object(
            '__orderSummary', true, 'shipping', coalesce(payload.data->'shipping', '{}'::jsonb)-'routeGeoJSON'
          )
          || coalesce(d.operations, '{}'::jsonb)
        FROM (
          -- Decode once for the stripped payload and the shipping projection.
          SELECT o.order_data #> '{}'::text[] AS data
          OFFSET 0
        ) AS payload
      ),
    'items', coalesce(i.items, (
      SELECT pg_catalog.jsonb_agg(
        j.value - ARRAY['fiscal', 'images', 'technicalSpecs', 'fiscalSnapshot']::text[] ORDER BY j.ordinality
      )
      FROM pg_catalog.jsonb_array_elements(
        CASE
          WHEN pg_catalog.jsonb_typeof(o.items) = 'array' AND pg_catalog.jsonb_array_length(o.items) > 0 THEN o.items
          WHEN pg_catalog.jsonb_typeof(o.order_data->'items') = 'array' THEN o.order_data->'items'
          ELSE '[]'::jsonb
        END
      ) WITH ORDINALITY AS j
    ), '[]'::jsonb)
  )
  FROM selected_orders AS o
  LEFT JOIN items_by_order AS i ON i.order_id = o.id
  LEFT JOIN payments_by_order AS p ON p.order_id = o.id
  LEFT JOIN operations_by_order AS d ON d.order_id = o.id
  ORDER BY pg_catalog.array_position(p_ids, o.id);
$function$;
