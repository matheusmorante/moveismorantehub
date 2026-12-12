-- Avoid testing identical physical and JSON text twice on order lists and draft counts.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.order_list_is_test(text,text,text,text,jsonb)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '7d4048a0f8be1b22306f3361a6a6c48b' THEN
    RAISE EXCEPTION 'The order marker predicate changed since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.order_list_is_test(p_id text, p_order_number text, p_customer_name text, p_notes text, p_order_data jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  -- The artifact reader unwraps one order_data key. Preserve that behavior
  -- when a legacy order payload already contains its own order_data object.
  SELECT COALESCE(body.value->>'is_test', 'false') = 'true'
    OR COALESCE(body.value->>'isTest', 'false') = 'true'
    -- A legacy marker can only come from a known metadata object or a JSON note.
    OR CASE
      WHEN body.value ?| ARRAY['testArtifact','technical_specs','full_address','address','attributes']
        OR pg_catalog.left(pg_catalog.ltrim(body.value->>'notes', E' \t\n\r'), 1) = '{'
        OR pg_catalog.left(pg_catalog.ltrim(body.value->>'observation', E' \t\n\r'), 1) = '{'
      THEN COALESCE((
        CASE
          WHEN body.value->'order_data' IS NULL THEN public.test_artifact_data(body.value)
          ELSE public.test_artifact_data(pg_catalog.jsonb_build_object('order_data', body.value))
        END
      )->>'is_test', 'false') = 'true'
      ELSE false
    END
    OR COALESCE(
      (p_id) COLLATE pg_catalog."default" ~* pattern.marker
      OR (p_order_number) COLLATE pg_catalog."default" ~* pattern.marker
      OR (p_customer_name) COLLATE pg_catalog."default" ~* pattern.marker
      OR (p_notes) COLLATE pg_catalog."default" ~* pattern.marker
      -- Skip an exact repeat of a field checked above. Keep the original
      -- regex collation for every distinct value, including legacy overrides.
      OR NULLIF((body.value#>>'{id}') COLLATE pg_catalog."C", p_id) COLLATE pg_catalog."default" ~* pattern.marker
      OR NULLIF((body.value#>>'{orderNumber}') COLLATE pg_catalog."C", p_order_number) COLLATE pg_catalog."default" ~* pattern.marker
      OR (body.value#>>'{customerName}') COLLATE pg_catalog."default" ~* pattern.marker
      OR (body.value#>>'{notes}') COLLATE pg_catalog."default" ~* pattern.marker
      OR (body.value#>>'{observation}') COLLATE pg_catalog."default" ~* pattern.marker
      OR NULLIF((body.value#>>'{customerData,fullName}') COLLATE pg_catalog."C", p_customer_name) COLLATE pg_catalog."default" ~* pattern.marker
      OR (body.value#>>'{customerData,name}') COLLATE pg_catalog."default" ~* pattern.marker,
      false
    )
  FROM (
    SELECT p_order_data #> '{}'::text[] AS value
    OFFSET 0
  ) AS body
  CROSS JOIN (VALUES ('(^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*))|(\[?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$))'::text)) AS pattern(marker);
$function$;

DO $verify$
BEGIN
  IF public.order_list_is_test(NULL, NULL, NULL, NULL, NULL) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'The order marker predicate returned an unexpected null-input result';
  END IF;
END;
$verify$;
