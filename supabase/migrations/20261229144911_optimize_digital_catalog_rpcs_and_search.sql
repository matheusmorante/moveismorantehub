-- Otimização de CPU, buffers e round-trips das RPCs do Catálogo Digital (SCE-572).
-- Somente DDL aditiva/CREATE OR REPLACE em public, preservando assinaturas, ACLs, SECURITY e resultados bit a bit.

CREATE OR REPLACE FUNCTION public.public_catalog_product_characteristic_units(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_technical_values jsonb;
  v_result jsonb;
BEGIN
  SELECT p.technical_specs -> 'technicalValues'
  INTO v_technical_values
  FROM public.products AS p
  WHERE p.id = p_product_id
    AND p.status = 'published'
    AND p.deleted_at IS NULL
    AND (
      NOT EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id)
      OR EXISTS (
        SELECT 1 FROM public.product_variations AS v
        WHERE v.product_id = p.id AND v.status = 'published'
      )
    )
  LIMIT 1;

  IF v_technical_values IS NULL
     OR pg_catalog.jsonb_typeof(v_technical_values) <> 'object'
     OR v_technical_values = '{}'::jsonb THEN
    RETURN '{}'::jsonb;
  END IF;

  WITH product_fields AS (
    SELECT
      field.name,
      norm.val AS normalized_name,
      CASE
        WHEN norm.val IN ('espessura do tampo', 'espessura do tampo (mm)') THEN 'espessura do tampo da mesa'
        WHEN norm.val = 'largura da mesa' THEN 'largura do tampo da mesa'
        WHEN norm.val = 'profundidade da mesa' THEN 'profundidade do tampo da mesa'
        WHEN norm.val = 'peso suportado por prateleiras' THEN 'peso suportado por prateleira'
        WHEN norm.val = 'peso suportado por cadeiras' THEN 'peso suportado por cadeira'
        ELSE NULL
      END AS alias_name
    FROM pg_catalog.jsonb_object_keys(v_technical_values) AS field(name)
    CROSS JOIN LATERAL (
      SELECT pg_catalog.translate(
        pg_catalog.lower(pg_catalog.btrim(field.name)),
        'áàâãäéèêëíìîïóòôõöúùûüç',
        'aaaaaeeeeiiiiooooouuuuc'
      ) AS val
    ) AS norm
  ),
  resolved_units AS (
    SELECT field.name, matched.unit
    FROM product_fields AS field
    CROSS JOIN LATERAL (
      SELECT a.unit
      FROM public.attributes AS a
      WHERE NULLIF(pg_catalog.btrim(a.unit), '') IS NOT NULL
        AND (
          pg_catalog.translate(
            pg_catalog.lower(pg_catalog.btrim(a.name)),
            'áàâãäéèêëíìîïóòôõöúùûüç',
            'aaaaaeeeeiiiiooooouuuuc'
          ) = field.normalized_name
          OR (
            field.alias_name IS NOT NULL
            AND pg_catalog.translate(
              pg_catalog.lower(pg_catalog.btrim(a.name)),
              'áàâãäéèêëíìîïóòôõöúùûüç',
              'aaaaaeeeeiiiiooooouuuuc'
            ) = field.alias_name
          )
        )
      ORDER BY (
        pg_catalog.translate(
          pg_catalog.lower(pg_catalog.btrim(a.name)),
          'áàâãäéèêëíìîïóòôõöúùûüç',
          'aaaaaeeeeiiiiooooouuuuc'
        ) = field.normalized_name
      ) DESC,
      a.active DESC NULLS LAST,
      a.id
      LIMIT 1
    ) AS matched
  )
  SELECT COALESCE(pg_catalog.jsonb_object_agg(name, unit), '{}'::jsonb)
  INTO v_result
  FROM resolved_units;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail_page_compact(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  WITH candidate_product AS MATERIALIZED (
    SELECT
      p.id,
      p.name,
      p.slug,
      p.description,
      p.code,
      p.status,
      p.is_salvado,
      p.opportunity_id,
      p.width,
      p.depth,
      p.height,
      p.depth_use_length,
      CASE
        WHEN pg_catalog.jsonb_typeof(p.technical_specs) = 'object'
          AND p.technical_specs ? 'variationDetails'
        THEN p.technical_specs - 'variationDetails'
        ELSE p.technical_specs
      END AS technical_specs,
      (
        pg_catalog.jsonb_typeof(p.technical_specs -> 'technicalValues') = 'object'
        AND (p.technical_specs -> 'technicalValues') <> '{}'::jsonb
      ) AS has_technical_values,
      p.unit_price,
      p.price,
      p.promo_price,
      COALESCE(p.unit_price, p.price, 0)::numeric AS regular_price,
      (
        p.active IS TRUE
        AND p.deleted IS NOT TRUE
        AND p.deleted_at IS NULL
        AND p.is_draft IS NOT TRUE
        AND p.item_type IS DISTINCT FROM 'service'
        AND p.item_type IS DISTINCT FROM 'composition'
        AND p.is_combo IS NOT TRUE
      ) AS campaign_eligible
    FROM public.products AS p
    WHERE p.slug = p_slug
      AND p.status = 'published'
      AND p.deleted_at IS NULL
    LIMIT 1
  ),
  all_variations AS MATERIALIZED (
    SELECT
      v.id,
      v.product_id,
      v.name,
      v.attributes,
      v.image_url,
      v.price,
      v.promo_price,
      v.description,
      v.width,
      v.depth,
      v.height,
      v.use_parent_name,
      v.use_parent_price,
      v.use_parent_promo_price,
      v.use_parent_description,
      v.use_parent_dimensions,
      v.status,
      v.active,
      v.merged_to_variation_id,
      v.created_at
    FROM candidate_product AS cp
    JOIN public.product_variations AS v ON v.product_id = cp.id
  ),
  variation_summary AS MATERIALIZED (
    SELECT
      count(*) > 0 AS has_any_variation,
      count(*) FILTER (WHERE status = 'published') > 0 AS has_published_variation
    FROM all_variations
  ),
  selected_product AS MATERIALIZED (
    SELECT
      cp.*,
      vs.has_any_variation
    FROM candidate_product AS cp
    CROSS JOIN variation_summary AS vs
    WHERE NOT vs.has_any_variation OR vs.has_published_variation
  ),
  active_promo_items AS MATERIALIZED (
    SELECT
      item.variation_id,
      promotion.id AS promotion_id,
      promotion.name AS promotion_name,
      promotion.conditions AS promotion_conditions,
      COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent
    FROM selected_product AS p
    JOIN public.promotions AS promotion
      ON promotion.status = 'scheduled'
     AND promotion.starts_on IS NOT NULL
     AND promotion.ends_on IS NOT NULL
     AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
     AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
    JOIN public.promotion_items AS item
      ON item.promotion_id = promotion.id
     AND item.product_id = p.id
    WHERE p.campaign_eligible
  ),
  parent_price AS (
    SELECT
      p.regular_price,
      CASE
        WHEN p.promo_price > 0 AND p.promo_price < p.regular_price THEN p.promo_price
        ELSE p.regular_price
      END AS product_price,
      promo.promotion_id,
      promo.promotion_name,
      promo.promotion_discount_percent,
      promo.promotion_conditions
    FROM selected_product AS p
    LEFT JOIN active_promo_items AS promo ON promo.variation_id IS NULL
    WHERE NOT p.has_any_variation
  )
  SELECT pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'slug', p.slug,
    'description', p.description,
    'price', COALESCE(pp.regular_price, p.regular_price),
    'promo_price', CASE WHEN pp.product_price < pp.regular_price THEN pp.product_price ELSE NULL END,
    'promotion', CASE WHEN pp.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
      'id', pp.promotion_id,
      'name', pp.promotion_name,
      'discount_percent', pp.promotion_discount_percent,
      'final_price', NULL,
      'conditions', pp.promotion_conditions
    ) ELSE NULL END,
    'code', p.code,
    'status', p.status,
    'is_salvado', p.is_salvado,
    'opportunity_id', p.opportunity_id,
    'width', p.width,
    'depth', p.depth,
    'height', p.height,
    'depth_use_length', p.depth_use_length,
    'technical_specs', p.technical_specs,
    'characteristic_units', CASE
      WHEN p.has_technical_values THEN public.public_catalog_product_characteristic_units(p.id)
      ELSE '{}'::jsonb
    END,
    'has_chair_count_category', EXISTS (
      SELECT 1
      FROM public.product_categories AS pc
      JOIN public.categories AS c ON c.id = pc.category_id
      WHERE pc.product_id = p.id
        AND c.type = 'category'
        AND c.name = 'Conjunto Mesa e Cadeiras'
    ),
    'product_images', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_main', i.is_main)
        ORDER BY i.is_main DESC NULLS LAST, i.created_at, i.id
      )
      FROM public.product_images AS i
      WHERE i.product_id = p.id
    ), '[]'::jsonb),
    'opportunities', (
      SELECT pg_catalog.jsonb_build_object(
        'id', o.id,
        'name', o.name,
        'slug', o.slug,
        'badge_color', o.badge_color,
        'border_color', o.border_color,
        'border_style', o.border_style,
        'badge_animation', o.badge_animation,
        'title_color', o.title_color,
        'observations', o.observations
      )
      FROM public.opportunities AS o
      WHERE o.id = p.opportunity_id
    ),
    'product_variations', COALESCE((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', v.id,
        'name', v.name,
        'attributes', v.attributes,
        'image_url', v.image_url,
        'price', vp.regular_price,
        'promo_price', CASE WHEN vp.product_price < vp.regular_price THEN vp.product_price ELSE NULL END,
        'promotion', CASE WHEN promo.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
          'id', promo.promotion_id,
          'name', promo.promotion_name,
          'discount_percent', promo.promotion_discount_percent,
          'final_price', NULL,
          'conditions', promo.promotion_conditions
        ) ELSE NULL END,
        'description', v.description,
        'width', v.width,
        'depth', v.depth,
        'height', v.height,
        'use_parent_name', v.use_parent_name,
        'use_parent_price', v.use_parent_price,
        'use_parent_promo_price', v.use_parent_promo_price,
        'use_parent_description', v.use_parent_description,
        'use_parent_dimensions', v.use_parent_dimensions,
        'status', v.status
      ) ORDER BY v.created_at, v.id)
      FROM all_variations AS v
      CROSS JOIN LATERAL (
        SELECT
          CASE
            WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
            ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
          END AS regular_price,
          CASE
            WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
            ELSE p.promo_price
          END AS raw_promo_price
      ) AS vraw
      CROSS JOIN LATERAL (
        SELECT
          vraw.regular_price,
          CASE
            WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price THEN vraw.raw_promo_price
            ELSE vraw.regular_price
          END AS product_price
      ) AS vp
      LEFT JOIN active_promo_items AS promo
        ON promo.variation_id = v.id
       AND v.active IS TRUE
       AND v.merged_to_variation_id IS NULL
      WHERE v.status = 'published'
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM selected_product AS p
  LEFT JOIN parent_price AS pp ON true;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.search_catalog_product_page(
  p_search text,
  p_category_ids uuid[] DEFAULT NULL::uuid[],
  p_environment_category_ids uuid[] DEFAULT NULL::uuid[],
  p_type text DEFAULT 'all'::text,
  p_min_price numeric DEFAULT 0,
  p_max_price numeric DEFAULT 10000,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 15,
  p_sort_by text DEFAULT 'newest'::text
)
 RETURNS TABLE(product_id uuid, match_rank integer, match_score real, matched_terms integer, total_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_query text := public.normalize_catalog_search(COALESCE(p_search, ''));
  v_page bigint := greatest(coalesce(p_page, 1), 1)::bigint;
  v_page_size bigint := least(greatest(coalesce(p_page_size, 15), 1), 30)::bigint;
  v_sort_by text := coalesce(p_sort_by, 'newest');
  v_min_price numeric := coalesce(p_min_price, 0);
  v_max_price numeric := coalesce(p_max_price, 10000);
BEGIN
  IF char_length(v_query) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH
  variants AS MATERIALIZED (
    SELECT v_query AS query, false AS is_alias

    UNION

    SELECT alias.normalized_canonical, true
    FROM public.catalog_search_aliases alias
    WHERE alias.active
      AND alias.normalized_alias = v_query

    UNION

    SELECT alias.normalized_alias, true
    FROM public.catalog_search_aliases alias
    WHERE alias.active
      AND alias.normalized_canonical = v_query
  ),
  variant_tokens AS MATERIALIZED (
    SELECT DISTINCT variants.query, variants.is_alias, token.value AS token
    FROM variants
    CROSS JOIN LATERAL regexp_split_to_table(variants.query, '[[:space:]]+') AS token(value)
    WHERE char_length(token.value) >= 3
      AND token.value NOT IN ('de', 'da', 'do', 'dos', 'das', 'para', 'com', 'em', 'e')
  ),
  search_terms AS MATERIALIZED (
    SELECT variants.query AS variant, variants.is_alias, variants.query AS term, true AS is_phrase
    FROM variants

    UNION

    SELECT variant_tokens.query, variant_tokens.is_alias, variant_tokens.token, false
    FROM variant_tokens
  ),
  active_promos AS MATERIALIZED (
    SELECT promotion.id AS promotion_id
    FROM public.promotions AS promotion
    WHERE p_type = 'promotion'
      AND promotion.status = 'scheduled'
      AND promotion.starts_on IS NOT NULL
      AND promotion.ends_on IS NOT NULL
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
  ),
  eligible_products AS MATERIALIZED (
    SELECT
      p.id,
      p.name,
      public.normalize_catalog_search(p.name) AS normalized_name,
      min(vp.effective_price) AS effective_price,
      p.created_at,
      p.catalog_sort_updated_at,
      pg_catalog.max(v.catalog_sort_updated_at) AS variation_catalog_sort_updated_at
    FROM public.products AS p
    LEFT JOIN public.product_variations AS v ON v.product_id = p.id
    CROSS JOIN LATERAL (
      SELECT
        CASE
          WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
          ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
        END AS regular_price,
        CASE
          WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
          ELSE p.promo_price
        END AS raw_promo_price
    ) AS vraw
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price
        THEN vraw.raw_promo_price
        ELSE vraw.regular_price
      END AS effective_price
    ) AS vp
    WHERE p.status = 'published'
      AND p.deleted_at IS NULL
      AND (v.id IS NULL OR v.status = 'published')
      AND (
        coalesce(cardinality(p_category_ids), 0) = 0
        OR EXISTS (
          SELECT 1 FROM public.product_categories pc
          WHERE pc.product_id = p.id AND pc.category_id = ANY (p_category_ids)
        )
      )
      AND (
        coalesce(cardinality(p_environment_category_ids), 0) = 0
        OR EXISTS (
          SELECT 1 FROM public.product_categories pc
          WHERE pc.product_id = p.id AND pc.category_id = ANY (p_environment_category_ids)
        )
      )
      AND (
        coalesce(p_type, 'all') = 'all'
        OR (p_type = 'salvados' AND p.opportunity_id = '9d8bedae-b366-4f8c-ac49-74b85b882bde'::uuid)
        OR p_type = 'promotion'
        OR (p_type NOT IN ('salvados', 'promotion') AND p.opportunity_id::text = p_type)
      )
    GROUP BY p.id
    HAVING bool_or(vp.effective_price BETWEEN v_min_price AND v_max_price)
      AND (
        p_type IS DISTINCT FROM 'promotion'
        OR p.promo_price IS NOT NULL
        OR bool_or(
          p.active IS TRUE
          AND p.deleted IS NOT TRUE
          AND p.is_draft IS NOT TRUE
          AND p.item_type IS DISTINCT FROM 'service'
          AND p.item_type IS DISTINCT FROM 'composition'
          AND p.is_combo IS NOT TRUE
          AND (v.id IS NULL OR (v.active IS TRUE AND v.merged_to_variation_id IS NULL))
          AND EXISTS (
            SELECT 1
            FROM active_promos AS promo
            JOIN public.promotion_items AS item ON item.promotion_id = promo.promotion_id
            WHERE item.product_id = p.id
              AND item.variation_id IS NOT DISTINCT FROM v.id
          )
        )
      )
  ),
  raw_hits AS (
    SELECT ep.id AS product_id, st.variant, st.is_alias, st.term, st.is_phrase,
           'name'::text AS source, ep.normalized_name AS field_value
    FROM eligible_products ep
    CROSS JOIN search_terms st
    WHERE ep.normalized_name = st.term
       OR ep.normalized_name LIKE st.term || '%'
       OR ep.normalized_name LIKE '%' || st.term || '%'
       OR (st.term !~ '[[:space:]]' AND char_length(st.term) >= 4
           AND public.word_similarity(st.term, ep.normalized_name) >= 0.45)
  ),
  typed_hits AS (
    SELECT raw_hits.*,
           CASE
             WHEN field_value = term THEN 0
             WHEN field_value LIKE term || '%' THEN 1
             WHEN field_value LIKE '%' || term || '%' THEN 2
             ELSE 4
           END AS hit_rank,
           CASE
             WHEN field_value = term THEN 1.0::real
             WHEN field_value LIKE term || '%' THEN 0.95::real
             WHEN field_value LIKE '%' || term || '%' THEN 0.85::real
             ELSE 0.0::real
           END AS direct_score
    FROM raw_hits
  ),
  valid_hits AS (
    SELECT typed_hits.*,
           CASE WHEN typed_hits.hit_rank < 4 THEN typed_hits.direct_score ELSE (
             SELECT max(similarity(typed_hits.term, word.value))::real
             FROM regexp_split_to_table(typed_hits.field_value, '[[:space:]]+') AS word(value)
             WHERE char_length(typed_hits.term) >= 4
               AND abs(char_length(typed_hits.term) - char_length(word.value)) <= 1
               AND similarity(typed_hits.term, word.value) >= CASE
                 WHEN char_length(typed_hits.term) = 4 THEN 0.30
                 WHEN char_length(typed_hits.term) = 5 THEN 0.40
                 ELSE 0.35
               END
           ) END AS hit_score
    FROM typed_hits
    WHERE typed_hits.hit_rank < 4
       OR (
         typed_hits.term !~ '[[:space:]]'
         AND EXISTS (
           SELECT 1
           FROM regexp_split_to_table(typed_hits.field_value, '[[:space:]]+') AS word(value)
           WHERE char_length(typed_hits.term) >= 4
             AND abs(char_length(typed_hits.term) - char_length(word.value)) <= 1
             AND similarity(typed_hits.term, word.value) >= CASE
               WHEN char_length(typed_hits.term) = 4 THEN 0.30
               WHEN char_length(typed_hits.term) = 5 THEN 0.40
               ELSE 0.35
             END
         )
       )
  ),
  variant_scores AS (
    SELECT vh.product_id, vh.variant, vh.is_alias,
           count(DISTINCT vh.term) FILTER (WHERE NOT vh.is_phrase)::integer AS matched_terms,
           count(DISTINCT vt.token)::integer AS total_terms,
           bool_or(vh.source = 'name' AND vh.is_phrase AND vh.hit_rank = 0 AND NOT vh.is_alias) AS exact_name,
           bool_or(vh.source = 'name' AND vh.is_phrase AND vh.hit_rank = 1 AND NOT vh.is_alias) AS prefix_name,
           bool_or(vh.source = 'name' AND vh.is_phrase AND vh.hit_rank = 2 AND NOT vh.is_alias) AS partial_name,
           bool_or(vh.is_alias AND vh.hit_rank < 4) AS alias_match,
           bool_or(vh.hit_rank = 4) AS fuzzy_match,
           max(vh.hit_score)::real AS score
    FROM valid_hits vh
    JOIN variant_tokens vt ON vt.query = vh.variant AND vt.is_alias = vh.is_alias
    GROUP BY vh.product_id, vh.variant, vh.is_alias
  ),
  product_scores AS (
    SELECT vs.product_id,
           CASE
             WHEN bool_or(vs.exact_name) THEN 0
             WHEN bool_or(vs.prefix_name) THEN 1
             WHEN bool_or(vs.partial_name) THEN 2
             WHEN bool_or(vs.alias_match) THEN 3
             WHEN bool_or(vs.fuzzy_match) THEN 4
             ELSE 5
           END AS rank,
           max(vs.score)::real AS score,
           max(vs.matched_terms)::integer AS matched_terms
    FROM variant_scores vs
    WHERE vs.matched_terms >= greatest(1, ceil(vs.total_terms / 2.0)::integer)
    GROUP BY vs.product_id
  ),
  ordered AS (
    SELECT ps.product_id, ps.rank, ps.score, ps.matched_terms,
           count(*) OVER () AS result_count,
           row_number() OVER (
             ORDER BY ps.rank ASC, ps.matched_terms DESC, ps.score DESC,
               CASE WHEN v_sort_by = 'price-asc' THEN ep.effective_price END ASC NULLS LAST,
               CASE WHEN v_sort_by = 'price-desc' THEN ep.effective_price END DESC NULLS LAST,
               CASE WHEN v_sort_by = 'title-asc' THEN ep.name END ASC NULLS LAST,
               GREATEST(
                 COALESCE(ep.catalog_sort_updated_at, ep.created_at),
                 COALESCE(ep.variation_catalog_sort_updated_at, ep.created_at)
               ) DESC NULLS LAST,
               ep.created_at DESC,
               ps.product_id
           ) AS row_number
    FROM product_scores ps
    JOIN eligible_products ep ON ep.id = ps.product_id
  )
  SELECT ordered.product_id, ordered.rank, ordered.score, ordered.matched_terms, ordered.result_count
  FROM ordered
  WHERE ordered.row_number > (v_page - 1) * v_page_size
    AND ordered.row_number <= v_page * v_page_size
  ORDER BY ordered.row_number;
END;
$function$;

CREATE OR REPLACE FUNCTION public.search_catalog_suggestions_compact(
  p_search text,
  p_limit integer DEFAULT 20
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_result jsonb;
BEGIN
  WITH hits AS MATERIALIZED (
    SELECT s.product_id, s.ordinality
    FROM public.search_catalog_product_page(
      p_search, NULL, NULL, 'all', 0, 10000, 1, v_limit, 'newest'
    ) WITH ORDINALITY AS s
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'price', p.price,
        'promo_price', p.promo_price,
        'slug', p.slug,
        'image', COALESCE((
          SELECT i.image_url
          FROM public.product_images AS i
          WHERE i.product_id = p.id
          ORDER BY i.is_main DESC NULLS LAST, i.created_at, i.id
          LIMIT 1
        ), '')
      )
      ORDER BY h.ordinality
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM hits AS h
  JOIN public.products AS p
    ON p.id = h.product_id
   AND p.status = 'published'
   AND p.deleted_at IS NULL
  WHERE (
    NOT EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id)
    OR EXISTS (
      SELECT 1 FROM public.product_variations AS v
      WHERE v.product_id = p.id AND v.status = 'published'
    )
  );

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.search_catalog_suggestions_compact(text, integer) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_digital_catalog_metrics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_allowed boolean; v_result jsonb;
BEGIN
  SELECT CASE WHEN COALESCE(pg_catalog.cardinality(p.roles), 0) > 0
    THEN p.roles && ARRAY['administrator', 'manager']::text[]
    ELSE p.role IN ('administrator', 'manager') END INTO v_allowed
  FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid IN ('public.products'::pg_catalog.regclass, 'public.product_variations'::pg_catalog.regclass,
      'public.categories'::pg_catalog.regclass, 'public.product_analytics'::pg_catalog.regclass)
      AND NOT a.attisdropped
      AND a.attname IN ('company_id', 'tenant_id', 'organization_id', 'establishment_id', 'unit_id')
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename IN ('products', 'product_variations', 'categories', 'product_analytics')
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'RESTRICTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'products' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'product_variations' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'categories' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE' AND 'public' = ANY(p.roles) AND p.qual = 'true'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'product_analytics' AND p.cmd IN ('SELECT', 'ALL')
      AND p.permissive = 'PERMISSIVE'
      AND ('authenticated' = ANY(p.roles) OR 'public' = ANY(p.roles))
      AND (
        p.qual = 'true' OR p.qual = '(auth.role() = ''authenticated''::text)'
        OR (p.cmd = 'SELECT' AND p.roles = ARRAY['public']::name[]
          AND p.policyname = 'Permitir leitura para administradores autenticados'
          AND p.qual = '(( SELECT auth.role() AS role) = ''authenticated''::text)')
      )
  ) THEN
    RAISE EXCEPTION 'Escopo do catálogo mudou; revisar isolamento do Dashboard' USING ERRCODE = '55000';
  END IF;

  WITH today AS (
    SELECT pg_catalog.timezone('UTC', pg_catalog.now())::date AS utc_today
  ), test_products AS MATERIALIZED (
    SELECT p.id
    FROM public.products p
    WHERE COALESCE(pg_catalog.lower(p.technical_specs ->> 'is_test'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs ->> 'isTest'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs #>> '{testArtifact,is_test}'), 'false') = 'true'
      OR COALESCE(pg_catalog.lower(p.technical_specs #>> '{testArtifact,isTest}'), 'false') = 'true'
      OR COALESCE(p.observations, '') ~* '(HMLNFTEST|NFE_HML_MATRIX_2026_10)'
      OR COALESCE(p.code, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
      OR COALESCE(p.name, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
  ), eligible_products AS MATERIALIZED (
    SELECT p.id, p.name, p.slug, p.status
    FROM public.products p
    WHERE p.deleted_at IS NULL AND NOT COALESCE(p.deleted, false)
      AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = p.id)
      AND NOT EXISTS (
        SELECT 1 FROM public.product_variations v
        WHERE v.product_id = p.id AND (
          COALESCE(pg_catalog.lower(v.attributes ->> 'is_test'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes ->> 'isTest'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes #>> '{testArtifact,is_test}'), 'false') = 'true'
          OR COALESCE(pg_catalog.lower(v.attributes #>> '{testArtifact,isTest}'), 'false') = 'true'
          OR COALESCE(v.sku, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
          OR COALESCE(v.name, '') ~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST'
        )
      )
  ), catalog_items AS (
    SELECT CASE WHEN v.product_id IS NULL THEN p.status ELSE v.status END AS status
    FROM eligible_products p
    LEFT JOIN public.product_variations v ON v.product_id = p.id
  ), catalog_counts AS (
    SELECT
      COUNT(*) AS products,
      COUNT(*) FILTER (WHERE status = 'published') AS published,
      COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'published') AS draft
    FROM catalog_items
  ), historical_totals AS (
    SELECT COUNT(*) AS views, COUNT(DISTINCT a.visitor_id) AS unique_product_viewers
    FROM public.product_analytics a
    WHERE a.event_type = 'product_view' AND a.product_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = a.product_id)
  ), recent_events AS MATERIALIZED (
    SELECT a.product_id, a.visitor_id, (a.created_at AT TIME ZONE 'UTC')::date AS event_day,
      a.event_type = 'catalog_visit' AS is_visit, a.event_type = 'product_view' AS is_view,
      a.event_type = 'product_click' AS is_click
    FROM public.product_analytics a
    CROSS JOIN today d
    WHERE a.created_at >= ((d.utc_today - 29)::timestamp AT TIME ZONE 'UTC')
      AND a.created_at < ((d.utc_today + 1)::timestamp AT TIME ZONE 'UTC')
      AND ((a.event_type = 'catalog_visit' AND a.product_id IS NULL)
        OR (a.event_type IN ('product_view', 'product_click') AND a.product_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM test_products t WHERE t.id = a.product_id)))
  ), daily_counts AS (
    SELECT a.event_day,
      COUNT(*) FILTER (WHERE a.is_visit) AS catalog_visits,
      COUNT(*) FILTER (WHERE a.is_view) AS product_views,
      COUNT(*) FILTER (WHERE a.is_click) AS product_clicks
    FROM recent_events a
    GROUP BY a.event_day
  ), daily_series AS (
    SELECT g.event_day::date AS event_day,
      COALESCE(d.catalog_visits, 0) AS catalog_visits,
      COALESCE(d.product_views, 0) AS product_views,
      COALESCE(d.product_clicks, 0) AS product_clicks
    FROM today t
    CROSS JOIN LATERAL pg_catalog.generate_series(
      (t.utc_today - 29)::timestamp,
      t.utc_today::timestamp,
      INTERVAL '1 day'
    ) AS g(event_day)
    LEFT JOIN daily_counts d ON d.event_day = g.event_day::date
  ), recent_totals AS (
    SELECT
      COALESCE(SUM(d.catalog_visits), 0)::bigint AS catalog_visits_30d,
      (SELECT COUNT(DISTINCT a.visitor_id) FROM recent_events a) AS unique_visitors_30d,
      COALESCE(SUM(d.product_views), 0)::bigint AS product_views_30d,
      COALESCE(SUM(d.product_clicks), 0)::bigint AS product_clicks_30d,
      COALESCE(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'date', pg_catalog.to_char(d.event_day, 'YYYY-MM-DD'),
          'catalogVisits', d.catalog_visits,
          'productViews', d.product_views,
          'productClicks', d.product_clicks
        ) ORDER BY d.event_day
      ), '[]'::jsonb) AS daily
    FROM daily_series d
  ), product_rankings AS (
    SELECT a.product_id,
      COUNT(*) FILTER (WHERE a.is_view) AS views,
      COUNT(*) FILTER (WHERE a.is_click) AS clicks
    FROM recent_events a
    WHERE a.product_id IS NOT NULL
    GROUP BY a.product_id
  ), published_product_rankings AS (
    SELECT r.product_id, p.name, p.slug, r.views, r.clicks
    FROM product_rankings r
    JOIN eligible_products p ON p.id = r.product_id AND p.status = 'published'
  )
  SELECT pg_catalog.jsonb_build_object(
    'products', catalog_counts.products,
    'published', catalog_counts.published,
    'draft', catalog_counts.draft,
    'categories', (SELECT COUNT(*) FROM public.categories),
    'views', historical_totals.views,
    'uniqueVisitors', historical_totals.unique_product_viewers,
    'catalogVisits30Days', recent_totals.catalog_visits_30d,
    'uniqueVisitors30Days', recent_totals.unique_visitors_30d,
    'productViews30Days', recent_totals.product_views_30d,
    'productClicks30Days', recent_totals.product_clicks_30d,
    'daily', recent_totals.daily,
    'topViewedProducts', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', r.product_id, 'name', r.name, 'slug', r.slug, 'count', r.views)
        ORDER BY r.views DESC, r.name ASC
      )
      FROM (
        SELECT p.product_id, p.name, p.slug, p.views
        FROM published_product_rankings p
        WHERE p.views > 0
        ORDER BY p.views DESC, p.name ASC
        LIMIT 5
      ) r
    ), '[]'::jsonb),
    'topClickedProducts', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', r.product_id, 'name', r.name, 'slug', r.slug, 'count', r.clicks)
        ORDER BY r.clicks DESC, r.name ASC
      )
      FROM (
        SELECT p.product_id, p.name, p.slug, p.clicks
        FROM published_product_rankings p
        WHERE p.clicks > 0
        ORDER BY p.clicks DESC, p.name ASC
        LIMIT 5
      ) r
    ), '[]'::jsonb)
  ) INTO v_result
  FROM historical_totals
  CROSS JOIN recent_totals
  CROSS JOIN catalog_counts;
  RETURN v_result;
END;
$function$;

ANALYZE public.store_style_settings;
ANALYZE public.site_element_models;
ANALYZE public.site_element_announcement_bars;
ANALYZE public.category_relationships;
ANALYZE public.catalog_search_aliases;
ANALYZE public.promotions;
ANALYZE public.promotion_items;
ANALYZE public.opportunities;
ANALYZE public.categories;
