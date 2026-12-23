SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
DECLARE
  v_oid oid;
BEGIN
  SELECT p.oid
  INTO v_oid
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = 'public.read_order_summaries(text[])'::pg_catalog.regprocedure
    AND p.prokind = 'f'
    AND p.provolatile = 's'
    AND NOT p.prosecdef
    AND p.proconfig = ARRAY['search_path=""']::text[]
    AND pg_catalog.md5(p.prosrc) = '22ed2a9b75dce23716471ff3d9b39e7d'
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres';

  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'read_order_summaries definition or attributes diverged before migration';
  END IF;
END;
$preflight$;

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
      o.return_kind, o.version, o.order_data
    FROM public.orders AS o
    WHERE o.id = ANY(p_ids)
  ),
  items_by_order AS (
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
  ),
  payments_by_order AS (
    SELECT p.order_id, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'payment_index', p.payment_index, 'payment_method', p.payment_method,
      'amount', p.amount, 'fee', p.fee, 'fee_type', p.fee_type, 'status', p.status,
      'installments', p.installments, 'paid_at', p.paid_at
    ) ORDER BY p.payment_index) AS payments
    FROM public.order_payments AS p
    WHERE p.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY p.order_id
  ),
  operations_by_order AS (
    SELECT d.order_id, pg_catalog.jsonb_build_object('deliveryOperations', pg_catalog.jsonb_object_agg(
      d.appointment_id, d.state || pg_catalog.jsonb_build_object('revision', d.revision)
    )) AS operations
    FROM public.order_delivery_operations AS d
    WHERE d.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY d.order_id
  ),
  sorted_orders AS (
    SELECT
      o.id, o.order_number, o.status, o.customer_id, o.customer_name,
      o.seller_id, o.seller_name, o.total_amount, o.payment_method, o.channel,
      o.notes, o.created_at, o.updated_at, o.order_type, o.order_index,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.delivery_method, o.delivery_status,
      o.delivery_arrived_at, o.delivery_started_at, o.delivery_finished_at, o.marketing_origin, o.items_subtotal,
      o.total_discount, o.total_cost, o.stock_processed, o.is_stock_checked, o.deleted,
      o.deleted_at, o.return_order_id, o.linked_order_id, o.returned_total_amount, o.original_sold_total,
      o.return_kind, o.version, o.order_data,
      i.items AS summary_items, p.payments AS summary_payments,
      d.operations AS summary_operations, pg_catalog.array_position(p_ids, o.id) AS requested_position
    FROM selected_orders AS o
    LEFT JOIN items_by_order AS i ON i.order_id = o.id
    LEFT JOIN payments_by_order AS p ON p.order_id = o.id
    LEFT JOIN operations_by_order AS d ON d.order_id = o.id
    ORDER BY requested_position
    OFFSET 0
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
    'order_payments', coalesce(o.summary_payments, '[]'::jsonb),
    'order_data',
      (coalesce(decoded.order_data_json, '{}'::jsonb)
        - ARRAY[
            'items', 'shipping', 'fiscalContext', 'fiscalSnapshot', 'nfeXml', 'xml',
            'deliveryOperations', 'stockMovementLineage', 'inventoryRequestHash'
          ]::text[])
      || pg_catalog.jsonb_build_object(
        '__orderSummary', true,
        'shipping', cleaned_shipping.shipping_json
      )
      || coalesce(o.summary_operations, '{}'::jsonb),
    'items', coalesce(o.summary_items, (
      SELECT pg_catalog.jsonb_agg(
        j.value - ARRAY['fiscal', 'images', 'technicalSpecs', 'fiscalSnapshot']::text[] ORDER BY j.ordinality
      )
      -- A visible order_items group always yields a JSON array. Read the
      -- legacy column by primary key only when that group is absent.
      FROM pg_catalog.jsonb_array_elements(
        COALESCE((
          SELECT CASE WHEN pg_catalog.jsonb_typeof(legacy.items) = 'array'
            AND pg_catalog.jsonb_array_length(legacy.items) > 0 THEN legacy.items END
          FROM public.orders AS legacy
          WHERE legacy.id = o.id
        ), CASE
          WHEN pg_catalog.jsonb_typeof(decoded.order_data_json -> 'items') = 'array' THEN decoded.order_data_json -> 'items'
          ELSE '[]'::jsonb
        END)
      ) WITH ORDINALITY AS j
    ), '[]'::jsonb)
  )
  FROM sorted_orders AS o
  -- Carry the stored JSONB through the shared CTE and sort. Expand it once
  -- for the current response row, including the fallback for legacy items.
  CROSS JOIN LATERAL (
    SELECT o.order_data #> '{}'::text[] AS order_data_json
    OFFSET 0
  ) AS decoded
  -- Strip routeGeoJSON nested inside shipping.scheduling.appointments only when present.
  CROSS JOIN LATERAL (
    SELECT CASE
      WHEN pg_catalog.jsonb_typeof(decoded.order_data_json #> '{shipping,scheduling,appointments}') = 'array'
        AND EXISTS (
          SELECT 1
          FROM pg_catalog.jsonb_array_elements(decoded.order_data_json #> '{shipping,scheduling,appointments}') AS ap
          WHERE pg_catalog.jsonb_typeof(ap) = 'object' AND ap ? 'routeGeoJSON'
        )
      THEN pg_catalog.jsonb_set(
        coalesce(decoded.order_data_json -> 'shipping', '{}'::jsonb) - 'routeGeoJSON',
        '{scheduling,appointments}',
        (
          SELECT pg_catalog.jsonb_agg(
            CASE WHEN pg_catalog.jsonb_typeof(ap) = 'object' THEN ap - 'routeGeoJSON' ELSE ap END
            ORDER BY ord
          )
          FROM pg_catalog.jsonb_array_elements(decoded.order_data_json #> '{shipping,scheduling,appointments}') WITH ORDINALITY AS t(ap, ord)
        ),
        false
      )
      ELSE coalesce(decoded.order_data_json -> 'shipping', '{}'::jsonb) - 'routeGeoJSON'
    END AS shipping_json
  ) AS cleaned_shipping
  ORDER BY o.requested_position;
$function$;
