SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.notification_draft_order_count()'::pg_catalog.regprocedure
      AND p.prokind = 'f'
      AND p.provolatile = 's'
      AND NOT p.prosecdef
      AND pg_catalog.md5(p.prosrc) = 'a6b02bd767b6cff89e1d0b4548855b55'
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
  ) THEN
    RAISE EXCEPTION 'notification_draft_order_count definition diverged before migration';
  END IF;
END;
$preflight$;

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
    AND (
      (o.deleted IS FALSE AND o.status = 'draft' AND o.id IS NOT NULL AND o.order_number IS NOT NULL)
      OR (
        (o.deleted IS NOT FALSE OR o.status IS DISTINCT FROM 'draft' OR o.order_number IS NULL)
        AND o.id IS NOT NULL
        AND (o.order_number IS NOT NULL OR o.status IS NOT NULL OR
          (pg_catalog.jsonb_typeof(o.order_data) = 'object' AND o.order_data <> '{}'::jsonb))
        AND NOT COALESCE(o.deleted, pg_catalog.lower(COALESCE(o.order_data->>'deleted', 'false')) = 'true')
        AND COALESCE(NULLIF(pg_catalog.btrim(o.status), ''), NULLIF(o.order_data->>'status', ''), 'draft') = 'draft'
      )
    )
    AND NOT public.order_list_is_test(o.id, o.order_number, o.customer_name, o.notes, o.order_data);
$function$;
