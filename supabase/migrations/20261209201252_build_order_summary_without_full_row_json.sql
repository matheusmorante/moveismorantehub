BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.read_order_summaries(text[])'::pg_catalog.regprocedure)
      IS DISTINCT FROM '1d85a085aab34bfe5c38d1eda9988ae2' THEN
    RAISE EXCEPTION 'Order summary definition changed since review';
  END IF;

  IF (SELECT pg_catalog.array_agg(attname::text ORDER BY attnum)
      FROM pg_catalog.pg_attribute
      WHERE attrelid = 'public.orders'::pg_catalog.regclass AND attnum > 0 AND NOT attisdropped
        AND attname NOT IN ('items', 'order_data')) IS DISTINCT FROM ARRAY[
      'id', 'order_number', 'status', 'customer_id', 'customer_name', 'seller_id', 'seller_name',
      'total_amount', 'payment_method', 'channel', 'notes', 'created_at', 'updated_at', 'order_type',
      'order_index', 'scheduled_date', 'scheduled_start_time', 'scheduled_end_time', 'delivery_method',
      'delivery_status', 'delivery_arrived_at', 'delivery_started_at', 'delivery_finished_at',
      'marketing_origin', 'items_subtotal', 'total_discount', 'total_cost', 'stock_processed',
      'is_stock_checked', 'deleted', 'deleted_at', 'return_order_id', 'linked_order_id',
      'returned_total_amount', 'original_sold_total', 'return_kind', 'version'
    ]::text[] THEN
    RAISE EXCEPTION 'Orders projection changed since review';
  END IF;
END;
$preflight$;

-- Build the summary from its fields without serializing the full order first.
CREATE OR REPLACE FUNCTION public.read_order_summaries(p_ids text[])
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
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
    'order_payments', coalesce((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'payment_index', p.payment_index, 'payment_method', p.payment_method,
        'amount', p.amount, 'fee', p.fee, 'fee_type', p.fee_type, 'status', p.status,
        'installments', p.installments, 'paid_at', p.paid_at
      ) ORDER BY p.payment_index)
      FROM public.order_payments AS p
      WHERE p.order_id = o.id
    ), '[]'::jsonb),
    'order_data',
      (coalesce(o.order_data, '{}'::jsonb)
        - ARRAY['items', 'shipping', 'fiscalContext', 'fiscalSnapshot', 'nfeXml', 'xml', 'deliveryOperations']::text[])
      || pg_catalog.jsonb_build_object(
        '__orderSummary', true, 'shipping', coalesce(o.order_data->'shipping', '{}'::jsonb)-'routeGeoJSON'
      )
      || coalesce((
        SELECT pg_catalog.jsonb_build_object('deliveryOperations', pg_catalog.jsonb_object_agg(
          d.appointment_id, d.state || pg_catalog.jsonb_build_object('revision', d.revision)
        ))
        FROM public.order_delivery_operations AS d
        WHERE d.order_id = o.id
        HAVING count(*) > 0
      ), '{}'::jsonb),
    'items', coalesce((
      SELECT pg_catalog.jsonb_agg(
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
      )
      FROM public.order_items AS i
      WHERE i.order_id = o.id
    ), (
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
  FROM public.orders AS o
  WHERE o.id = ANY(p_ids)
  ORDER BY pg_catalog.array_position(p_ids, o.id);
$function$;

COMMIT;
