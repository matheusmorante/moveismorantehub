BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

-- The count must stay equivalent to the filters used by the existing ERP list.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'notification_draft_order_count'
  ) THEN
    RAISE EXCEPTION 'notification_draft_order_count already exists';
  END IF;

  IF (
    SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc p
    WHERE p.oid = 'public.list_order_page_ids(jsonb,integer,integer,text)'::pg_catalog.regprocedure
  ) IS DISTINCT FROM '3b4ea372a2a403a81aba69f57e5b85d5'
  OR (
    SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc p
    WHERE p.oid = 'public.order_list_is_test(jsonb)'::pg_catalog.regprocedure
  ) IS DISTINCT FROM '8b22d8e9d2832681ca268f1b8e9e29c6' THEN
    RAISE EXCEPTION 'order list predicates changed since this migration was reviewed';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.notification_draft_order_count()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
SET statement_timeout = '20s'
AS $function$
  SELECT pg_catalog.count(*)::bigint
  FROM public.orders AS o
  WHERE o.id IS NOT NULL
    AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
      (pg_catalog.jsonb_typeof(o.order_data) = 'object' AND o.order_data <> '{}'::jsonb))
    AND NOT COALESCE(o.deleted, pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true')
    AND COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(o.order_data->>'status', ''), 'draft') = 'draft'
    AND NOT public.order_list_is_test(pg_catalog.jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'customer_name', o.customer_name,
      'notes', o.notes, 'order_data', o.order_data
    ));
$function$;

REVOKE ALL ON FUNCTION public.notification_draft_order_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_draft_order_count() TO authenticated, service_role;

COMMIT;
