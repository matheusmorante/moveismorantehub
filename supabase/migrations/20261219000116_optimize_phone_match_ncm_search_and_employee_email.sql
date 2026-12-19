-- SCE-498: RPC SECURITY INVOKER para busca de pessoa por ultimos 8 digitos do telefone,
-- reutilizando o indice parcial existente public.idx_people_live_phone_last8.
CREATE OR REPLACE FUNCTION public.find_people_by_phone_last8(
  p_last8 text[],
  p_person_type text DEFAULT NULL,
  p_limit integer DEFAULT 20
)
RETURNS TABLE(
  id text,
  full_name text,
  phone text,
  cpf_cnpj text,
  email text,
  address text,
  created_at timestamp with time zone,
  active boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT
    p.id,
    p.full_name,
    p.phone,
    p.cpf_cnpj,
    p.email,
    p.address,
    p.created_at,
    p.active
  FROM public.people p
  WHERE p_last8 IS NOT NULL
    AND pg_catalog.cardinality(p_last8) > 0
    AND pg_catalog.right(pg_catalog.regexp_replace(p.phone, '[^0-9]', '', 'g'), 8) = ANY (p_last8)
    AND (p.deleted IS NULL OR p.deleted = false)
    AND NULLIF(p.phone, '') IS NOT NULL
    AND (p_person_type IS NULL OR p.person_type = p_person_type)
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50);
$function$;

REVOKE ALL ON FUNCTION public.find_people_by_phone_last8(text[], text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_people_by_phone_last8(text[], text, integer) TO service_role;

-- SCE-499: Indice parcial para os 21 NCMs ativos (evita varrer 10.516 linhas em search_ncms)
-- e pre-computo unico dos padroes textuais preservando 100% da semantica de LEFT JOIN/alias_match/rank.
CREATE INDEX IF NOT EXISTS idx_ncms_active_code
  ON public.ncms (code)
  WHERE active = true AND is_active = true;

CREATE OR REPLACE FUNCTION public.search_ncms(search_term text, max_results integer DEFAULT 20)
RETURNS TABLE(code text, official_description text, alias_match text, rank real)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_limit integer := LEAST(GREATEST(max_results, 1), 100);
  v_patterns text[];
BEGIN
  IF search_term IS NULL OR search_term = '' THEN
    RETURN;
  END IF;

  IF search_term ~ '^[0-9]+$' THEN
    RETURN QUERY
    SELECT
      n.code,
      n.official_description,
      NULL::text AS alias_match,
      1.0::real AS rank
    FROM public.ncms n
    WHERE n.active = true
      AND n.is_active = true
      AND COALESCE(n.start_date, '-infinity'::date) <= current_date
      AND COALESCE(n.end_date, 'infinity'::date) >= current_date
      AND n.code LIKE (search_term || '%')
    ORDER BY n.code, 1.0::real DESC
    LIMIT v_limit;
    RETURN;
  END IF;

  SELECT array_agg('%' || public.immutable_unaccent(word) || '%')
    INTO v_patterns
  FROM unnest(string_to_array(trim(search_term), ' ')) AS word
  WHERE word <> '';

  IF v_patterns IS NULL OR cardinality(v_patterns) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT DISTINCT ON (n.code)
    n.code,
    n.official_description,
    a.term AS alias_match,
    (1.0 + COALESCE(a.weight, 1) * 0.1)::real AS rank
  FROM public.ncms n
  LEFT JOIN public.ncm_aliases a
    ON n.code = a.ncm_code
   AND a.active = true
  WHERE n.active = true
    AND n.is_active = true
    AND COALESCE(n.start_date, '-infinity'::date) <= current_date
    AND COALESCE(n.end_date, 'infinity'::date) >= current_date
    AND (
      public.immutable_unaccent(n.official_description) ILIKE ALL (v_patterns)
      OR (a.term IS NOT NULL AND public.immutable_unaccent(a.term) ILIKE ALL (v_patterns))
    )
  ORDER BY n.code, (1.0 + COALESCE(a.weight, 1) * 0.1)::real DESC
  LIMIT v_limit;
END;
$function$;

ANALYZE public.ncm_aliases;

-- SCE-500: Indice B-tree parcial para lookup exato case-insensitive de colaboradores ativos por e-mail
-- (substitui uso do GIN trigram idx_people_employee_active_email_trgm em employeeSyncService).
CREATE INDEX IF NOT EXISTS idx_people_employee_active_lower_email
  ON public.people (lower(btrim(email)))
  WHERE person_type = 'employees'
    AND (deleted = false OR deleted IS NULL)
    AND email IS NOT NULL;

CREATE OR REPLACE FUNCTION public.find_active_employees_by_email(
  p_email text,
  p_limit integer DEFAULT 1
)
RETURNS TABLE(id text, email text, full_name text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT p.id, p.email, p.full_name
  FROM public.people p
  WHERE p_email IS NOT NULL
    AND pg_catalog.btrim(p_email) <> ''
    AND (p.deleted = false OR p.deleted IS NULL)
    AND p.person_type = 'employees'
    AND p.email IS NOT NULL
    AND pg_catalog.lower(pg_catalog.btrim(p.email)) = pg_catalog.lower(pg_catalog.btrim(p_email))
  ORDER BY p.updated_at DESC, p.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 20);
$function$;

REVOKE ALL ON FUNCTION public.find_active_employees_by_email(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_active_employees_by_email(text, integer) TO authenticated, service_role;
