-- Avoid a date-pattern match when a missing legacy date already falls back to creation time.
SET LOCAL lock_timeout = '500ms';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc)
      FROM pg_catalog.pg_proc p
      WHERE p.oid = 'public.order_list_date_key(text,timestamptz)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '116e40f5598c1541eb9bba7396c23ef5'
    OR (SELECT pg_catalog.md5(p.prosrc)
        FROM pg_catalog.pg_proc p
        WHERE p.oid = 'public.list_order_page_ids(jsonb,integer,integer,text)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '942921e94c3cb93f0160218feebd73a6'
  THEN
    RAISE EXCEPTION 'Order date or list function changed since review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.order_list_date_key(p_raw text, p_created timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN p_raw IS NULL THEN COALESCE(pg_catalog.replace(p_created::text, ' ', 'T'), '')
    WHEN pg_catalog.btrim(COALESCE(p_raw, '')) ~ '^\d{1,2}/\d{1,2}/\d{4}' THEN
      pg_catalog.split_part(pg_catalog.split_part(p_raw, ', ', 1), '/', 3) || '-' ||
      pg_catalog.lpad(pg_catalog.split_part(p_raw, '/', 2), 2, '0') || '-' ||
      pg_catalog.lpad(pg_catalog.split_part(p_raw, '/', 1), 2, '0') ||
      CASE WHEN pg_catalog.strpos(p_raw, ', ') > 0
        THEN 'T' || pg_catalog.split_part(p_raw, ', ', 2) ELSE '' END
    ELSE COALESCE(NULLIF(pg_catalog.btrim(p_raw), ''), pg_catalog.replace(p_created::text, ' ', 'T'), '')
  END;
$function$;
