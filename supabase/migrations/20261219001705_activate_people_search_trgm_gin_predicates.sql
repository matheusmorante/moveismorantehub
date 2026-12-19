-- SCE-507: Emite predicados escalares AND <expr> ILIKE quote_literal(pat) (com plan_cache_mode
-- padrao em EXECUTE) para o planner do PostgreSQL empurrar cada palavra ao indice GIN
-- public.idx_people_live_main_search_trgm (ILIKE ALL ($array) nao usa GIN trigram).
CREATE OR REPLACE FUNCTION public.search_people_by_words(
  p_collection text,
  p_words text[],
  p_limit integer DEFAULT 30,
  p_test_run_id text DEFAULT NULL,
  p_test_owner_id text DEFAULT NULL
)
RETURNS TABLE(
  id text,
  person_type text,
  person_type_pf_pj text,
  full_name text,
  social_name text,
  nickname text,
  cpf_cnpj text,
  rg_ie text,
  ie_indicator text,
  email text,
  phone text,
  address text,
  observation text,
  active boolean,
  is_draft boolean,
  deleted boolean,
  deleted_at timestamp with time zone,
  "position" text,
  lead_time integer,
  marketing_origin text,
  stock_origins text[],
  created_at timestamp with time zone,
  updated_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_patterns text[];
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 30), 1), 200);
  v_word_clause text := '';
  v_idx integer;
  v_expr constant text :=
    'public.immutable_unaccent(' ||
    'COALESCE(p.full_name, '''') || '' '' || ' ||
    'COALESCE(p.social_name, '''') || '' '' || ' ||
    'COALESCE(p.cpf_cnpj, '''') || '' '' || ' ||
    'COALESCE(p.phone, '''') || '' '' || ' ||
    'COALESCE(p.email, ''''))';
  v_collection_clause text;
  v_test_clause text;
  v_sql text;
BEGIN
  IF p_words IS NULL OR pg_catalog.cardinality(p_words) = 0 THEN
    RETURN;
  END IF;

  SELECT pg_catalog.array_agg(
    '%' || pg_catalog.replace(
      pg_catalog.replace(
        pg_catalog.replace(public.immutable_unaccent(w), '\', '\\'),
        '%', '\%'
      ),
      '_', '\_'
    ) || '%'
  )
  INTO v_patterns
  FROM pg_catalog.unnest(p_words) AS w
  WHERE w IS NOT NULL AND pg_catalog.btrim(w) <> '';

  IF v_patterns IS NULL OR pg_catalog.cardinality(v_patterns) = 0 THEN
    RETURN;
  END IF;

  FOR v_idx IN 1 .. pg_catalog.cardinality(v_patterns) LOOP
    v_word_clause := v_word_clause
      || ' AND ' || v_expr || ' ILIKE ' || pg_catalog.quote_literal(v_patterns[v_idx]);
  END LOOP;

  v_collection_clause := CASE
    WHEN p_collection = 'employees' THEN
      '(pg_catalog.lower(p.person_type) = ''employees'' OR (p."position" IS NOT NULL AND p."position" <> ''''))'
    WHEN p_collection = 'customers' THEN
      'pg_catalog.lower(p.person_type) IN (''customers'', ''customer'')'
    ELSE
      'pg_catalog.lower(p.person_type) IN (''suppliers'', ''supplier'')'
  END;

  IF p_test_run_id IS NULL THEN
    v_test_clause := '';
  ELSE
    v_test_clause := ' AND p.full_address -> ''testArtifact'' ->> ''is_test'' = ''true'''
      || ' AND p.full_address -> ''testArtifact'' ->> ''runId'' = ' || pg_catalog.quote_literal(p_test_run_id)
      || ' AND p.full_address -> ''testArtifact'' ->> ''ownerId'' = ' || pg_catalog.quote_literal(COALESCE(p_test_owner_id, ''));
  END IF;

  v_sql :=
    'SELECT p.id, p.person_type, p.person_type_pf_pj, p.full_name, p.social_name, p.nickname, ' ||
    'p.cpf_cnpj, p.rg_ie, p.ie_indicator, p.email, p.phone, p.address, p.observation, p.active, ' ||
    'p.is_draft, p.deleted, p.deleted_at, p."position", p.lead_time, p.marketing_origin, ' ||
    'p.stock_origins, p.created_at, p.updated_at ' ||
    'FROM public.people p ' ||
    'WHERE (p.deleted = false OR p.deleted IS NULL) AND ' ||
    v_collection_clause || v_word_clause || v_test_clause ||
    ' ORDER BY p.created_at DESC LIMIT ' || v_limit::text;

  RETURN QUERY EXECUTE v_sql;
END;
$function$;
