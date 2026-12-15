BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $migration$
DECLARE
  detail_function constant regprocedure :=
    'public.public_catalog_product_detail_with_campaign_compact(text)'::regprocedure;
  opportunity_projection constant text := $field$'title_color', o.title_color$field$;
  body_hash text;
BEGIN
  SELECT pg_catalog.md5(pg_catalog.replace(prosrc, E'\r\n', E'\n'))
    INTO body_hash
  FROM pg_catalog.pg_proc
  WHERE oid = detail_function;

  IF body_hash IS DISTINCT FROM '91887e463572c5a96c28dc13e4103ba8' THEN
    RAISE EXCEPTION 'Public catalog detail function changed since the notice projection was reviewed';
  END IF;

  -- Restore the existing public opportunity notice in the same product detail response.
  EXECUTE pg_catalog.replace(
    pg_catalog.pg_get_functiondef(detail_function),
    opportunity_projection,
    opportunity_projection || E',\n      ' || $field$'observations', o.observations$field$
  );
END;
$migration$;

COMMIT;
