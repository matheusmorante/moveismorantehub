-- SCE-506: Indices parciais para devolucoes vinculadas em public.orders (order_type = 'return').
-- Espelham exatamente as consultas de badgeSupplementLoader.ts e api/nfe/order-fiscal-badges.ts
-- (sem filtrar deleted, evitando ler/detoastar order_data em todas as linhas de devolucao).
CREATE INDEX IF NOT EXISTS idx_orders_return_linked_order_id
  ON public.orders (linked_order_id)
  INCLUDE (id, order_index, status)
  WHERE order_type = 'return' AND linked_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_return_legacy_linked_order_id
  ON public.orders ((order_data ->> 'linkedOrderId'))
  INCLUDE (id, linked_order_id, order_index, status)
  WHERE order_type = 'return' AND (order_data ->> 'linkedOrderId') IS NOT NULL;

-- SCE-507: Indice GIN trigram parcial em expressao IMMUTABLE equivalente a search_people_main_text,
-- eliminando Seq Scan em public.people nas buscas textuais do ERP.
CREATE INDEX IF NOT EXISTS idx_people_live_main_search_trgm
  ON public.people USING gin (
    public.immutable_unaccent(
      COALESCE(full_name, '') || ' ' ||
      COALESCE(social_name, '') || ' ' ||
      COALESCE(cpf_cnpj, '') || ' ' ||
      COALESCE(phone, '') || ' ' ||
      COALESCE(email, '')
    ) gin_trgm_ops
  )
  WHERE (deleted = false OR deleted IS NULL);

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

  RETURN QUERY
  SELECT
    p.id,
    p.person_type,
    p.person_type_pf_pj,
    p.full_name,
    p.social_name,
    p.nickname,
    p.cpf_cnpj,
    p.rg_ie,
    p.ie_indicator,
    p.email,
    p.phone,
    p.address,
    p.observation,
    p.active,
    p.is_draft,
    p.deleted,
    p.deleted_at,
    p."position",
    p.lead_time,
    p.marketing_origin,
    p.stock_origins,
    p.created_at,
    p.updated_at
  FROM public.people p
  WHERE (p.deleted = false OR p.deleted IS NULL)
    AND (
      CASE
        WHEN p_collection = 'employees' THEN
          pg_catalog.lower(p.person_type) = 'employees'
          OR (p."position" IS NOT NULL AND p."position" <> '')
        WHEN p_collection = 'customers' THEN
          pg_catalog.lower(p.person_type) IN ('customers', 'customer')
        ELSE
          pg_catalog.lower(p.person_type) IN ('suppliers', 'supplier')
      END
    )
    AND public.immutable_unaccent(
      COALESCE(p.full_name, '') || ' ' ||
      COALESCE(p.social_name, '') || ' ' ||
      COALESCE(p.cpf_cnpj, '') || ' ' ||
      COALESCE(p.phone, '') || ' ' ||
      COALESCE(p.email, '')
    ) ILIKE ALL (v_patterns)
    AND (
      p_test_run_id IS NULL
      OR (
        p.full_address -> 'testArtifact' ->> 'is_test' = 'true'
        AND p.full_address -> 'testArtifact' ->> 'runId' = p_test_run_id
        AND p.full_address -> 'testArtifact' ->> 'ownerId' = p_test_owner_id
      )
    )
  ORDER BY p.created_at DESC
  LIMIT v_limit;
END;
$function$;

REVOKE ALL ON FUNCTION public.search_people_by_words(text, text[], integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_people_by_words(text, text[], integer, text, text) TO authenticated, service_role;
