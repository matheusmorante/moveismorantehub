-- Return contact details only for orders whose snapshots need them.
-- Marketing origin and names remain available for every selected person.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF pg_catalog.to_regprocedure('public.read_order_people_enrichment(text[],text[],text[])') IS NOT NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class c
       WHERE c.oid = 'public.people'::pg_catalog.regclass AND c.relrowsecurity
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_constraint c
       WHERE c.conrelid = 'public.people'::pg_catalog.regclass AND c.contype = 'p'
         AND c.convalidated AND NOT c.condeferrable
         AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (id)'
     )
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.people', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('service_role', 'public.people', 'SELECT')
     OR 6 <> (
       SELECT count(*) FROM pg_catalog.pg_attribute a
       WHERE a.attrelid = 'public.people'::pg_catalog.regclass
         AND NOT a.attisdropped
         AND (a.attname, a.atttypid) IN (
           ('id', 'text'::regtype), ('full_name', 'text'::regtype),
           ('marketing_origin', 'text'::regtype), ('phone', 'text'::regtype),
           ('address', 'text'::regtype), ('full_address', 'jsonb'::regtype)
         )
     ) THEN
    RAISE EXCEPTION 'Review people access, columns and primary key';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.read_order_people_enrichment(
  p_ids text[], p_phone_ids text[], p_address_ids text[]
)
RETURNS TABLE (
  id text,
  full_name text,
  marketing_origin text,
  phone text,
  address text,
  full_address jsonb
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT p.id, p.full_name, p.marketing_origin,
    CASE WHEN p.id = ANY(p_phone_ids) THEN p.phone END,
    CASE WHEN p.id = ANY(p_address_ids) THEN p.address END,
    CASE WHEN p.id = ANY(p_address_ids) THEN p.full_address END
  FROM public.people AS p
  WHERE p.id = ANY(p_ids);
$function$;

REVOKE ALL ON FUNCTION public.read_order_people_enrichment(text[],text[],text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_order_people_enrichment(text[],text[],text[]) TO authenticated, service_role;
COMMENT ON FUNCTION public.read_order_people_enrichment(text[],text[],text[]) IS
  'Invoker and people RLS. Read phone and address only for requested order snapshots.';
