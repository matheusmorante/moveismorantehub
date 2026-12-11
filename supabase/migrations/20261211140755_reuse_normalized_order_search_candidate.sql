-- Normalize the candidate once when comparing it with the search terms.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.order_list_matches_words(text,text)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '9599259a82b235f08f803ce6782583e7'
     OR (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
         WHERE p.oid = 'public.immutable_unaccent(text)'::pg_catalog.regprocedure)
      IS DISTINCT FROM '75f55740d19e92a1f8fadc5dea271244' THEN
    RAISE EXCEPTION 'The order search normalization changed since the plan review';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.order_list_matches_words(p_value text, p_query text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
  SELECT NOT EXISTS (
    SELECT 1
    FROM pg_catalog.regexp_split_to_table(
      pg_catalog.btrim(COALESCE(public.immutable_unaccent(pg_catalog.lower(p_query)), '')),
      '\s+'
    ) AS word(value)
    WHERE word.value <> ''
      AND pg_catalog.strpos(
        (SELECT COALESCE(public.immutable_unaccent(pg_catalog.lower(p_value)), '')),
        word.value
      ) = 0
  );
$function$;
