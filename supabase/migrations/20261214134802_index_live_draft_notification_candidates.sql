-- The notification bell needs only possible drafts. The status column can
-- be padded, blank or NULL; the JSON fallback remains in the final count.
SET LOCAL lock_timeout = '500ms';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid))
      FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.notification_draft_order_count()'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'cbbec4f867c85fc59c94ce1aee111452'
    OR (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
        WHERE p.oid = 'public.order_list_is_test(text,text,text,text,jsonb)'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'dd6aa9dc59b6b81ba415448d0a2ad33b'
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute AS a
      JOIN pg_catalog.pg_collation AS c ON c.oid = a.attcollation
      WHERE a.attrelid = 'public.orders'::pg_catalog.regclass AND a.attname = 'status'
        AND a.atttypid = 'pg_catalog.text'::pg_catalog.regtype
        AND NOT a.attisdropped AND c.collisdeterministic
    )
  THEN
    RAISE EXCEPTION 'Draft notification or order status contract changed since review';
  END IF;
END;
$preflight$;

-- Keep JSON and marker evaluation off the write path. A TRUE deleted flag
-- always fails the existing COALESCE, while NULL still needs its JSON check.
CREATE INDEX idx_orders_live_draft_candidates ON public.orders (id)
  WHERE deleted IS NOT TRUE AND (status IS NULL OR pg_catalog.btrim(status) IN ('', 'draft'));

CREATE OR REPLACE FUNCTION public.notification_draft_order_count()
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '20s'
AS $function$
  SELECT pg_catalog.count(*)::bigint
  FROM public.orders AS o
  WHERE o.deleted IS NOT TRUE
    AND (o.status IS NULL OR pg_catalog.btrim(o.status) IN ('', 'draft'))
    AND o.id IS NOT NULL
    AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
      (pg_catalog.jsonb_typeof(o.order_data) = 'object' AND o.order_data <> '{}'::jsonb))
    AND NOT COALESCE(o.deleted, pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true')
    AND COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(o.order_data->>'status', ''), 'draft') = 'draft'
    AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data);
$function$;
