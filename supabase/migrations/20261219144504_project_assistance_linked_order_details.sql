-- Project only the fields needed to label linked assistance orders.
-- Legacy JSON is expanded only when normalized columns cannot supply a value.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF pg_catalog.to_regprocedure('public.read_assistance_linked_order_details(text[])') IS NOT NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class c
       WHERE c.oid = 'public.orders'::pg_catalog.regclass AND c.relrowsecurity
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_constraint c
       WHERE c.conrelid = 'public.orders'::pg_catalog.regclass AND c.contype = 'p'
         AND c.convalidated AND NOT c.condeferrable
         AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (id)'
     )
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.orders', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('service_role', 'public.orders', 'SELECT')
     OR 5 <> (
       SELECT count(*) FROM pg_catalog.pg_attribute a
       WHERE a.attrelid = 'public.orders'::pg_catalog.regclass
         AND a.attname IN ('id', 'order_index', 'order_number', 'delivery_method', 'order_data')
         AND NOT a.attisdropped
     ) THEN
    RAISE EXCEPTION 'Review the linked-order table, access, and primary key';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.read_assistance_linked_order_details(p_ids text[])
RETURNS TABLE (
  id text,
  order_number text,
  order_index integer,
  delivery_method text,
  legacy_order_index jsonb,
  legacy_order_number jsonb,
  legacy_delivery_method jsonb
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT o.id, o.order_number, o.order_index, o.delivery_method,
    CASE WHEN o.order_index IS NULL AND o.order_number IS NULL
      THEN o.order_data->'orderIndex' END,
    CASE WHEN o.order_index IS NULL AND o.order_number IS NULL
      THEN o.order_data->'orderNumber' END,
    CASE WHEN o.delivery_method IS NULL OR o.delivery_method = ''
      THEN o.order_data->'shipping'->'deliveryMethod' END
  FROM public.orders AS o
  WHERE o.id = ANY(p_ids);
$function$;

REVOKE ALL ON FUNCTION public.read_assistance_linked_order_details(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_assistance_linked_order_details(text[]) TO authenticated, service_role;
COMMENT ON FUNCTION public.read_assistance_linked_order_details(text[]) IS
  'Invoker and orders RLS. Minimal fields for the linked assistance order. Legacy values are read only when needed.';
