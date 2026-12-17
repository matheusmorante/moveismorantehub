SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '25s';

CREATE OR REPLACE FUNCTION public.public_catalog_product_characteristic_units(p_product_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH visible_product AS MATERIALIZED (
    SELECT p.technical_specs -> 'technicalValues' AS technical_values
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
  ),
  product_fields AS (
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
    FROM visible_product AS p
    CROSS JOIN LATERAL pg_catalog.jsonb_object_keys(
      CASE
        WHEN pg_catalog.jsonb_typeof(p.technical_values) = 'object'
        THEN p.technical_values ELSE '{}'::jsonb
      END
    ) AS field(name)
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
  FROM resolved_units;
$$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail_with_campaign_compact(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
WITH selected_product AS MATERIALIZED (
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
    p.technical_specs,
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
    ) AS campaign_eligible,
    EXISTS (
      SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id
    ) AS has_any_variation
  FROM public.products AS p
  WHERE p.slug = p_slug
    AND p.status = 'published'
    AND p.deleted_at IS NULL
    AND (
      NOT EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
      )
      OR EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
          AND v.status = 'published'
      )
    )
  LIMIT 1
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
  'characteristic_units', public.public_catalog_product_characteristic_units(p.id),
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
    FROM public.product_variations AS v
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
    WHERE v.product_id = p.id
      AND v.status = 'published'
  ), '[]'::jsonb)
)
FROM selected_product AS p
LEFT JOIN parent_price AS pp ON true;
$$;

CREATE OR REPLACE FUNCTION public.catalog_product_card_page_compact(
  p_search text DEFAULT ''::text,
  p_category_ids uuid[] DEFAULT NULL::uuid[],
  p_environment_category_ids uuid[] DEFAULT NULL::uuid[],
  p_type text DEFAULT 'all'::text,
  p_min_price numeric DEFAULT 0,
  p_max_price numeric DEFAULT 10000,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 15,
  p_sort_by text DEFAULT 'newest'::text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO ''
AS $$
DECLARE
  ids uuid[];
  total bigint;
  cards jsonb;
  page_size integer := least(greatest(coalesce(p_page_size, 15), 1), 30);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_min_price numeric := coalesce(p_min_price, 0);
  v_max_price numeric := coalesce(p_max_price, 10000);
BEGIN
  IF nullif(pg_catalog.btrim(p_search), '') IS NOT NULL THEN
    SELECT pg_catalog.array_agg(s.product_id ORDER BY s.ordinality), coalesce(pg_catalog.max(s.total_count), 0)
    INTO ids, total
    FROM public.search_catalog_product_page(
      p_search, p_category_ids, p_environment_category_ids,
      p_type, p_min_price, p_max_price, p_page, page_size, 'newest'
    ) WITH ORDINALITY AS s;

    IF ids IS NULL AND v_page > 1 THEN
      SELECT coalesce(pg_catalog.max(s.total_count), 0) INTO total
      FROM public.search_catalog_product_page(
        p_search, p_category_ids, p_environment_category_ids,
        p_type, p_min_price, p_max_price, 1, 1, 'newest'
      ) AS s;
    END IF;
  ELSE
    WITH active_promos AS MATERIALIZED (
      SELECT
        promotion.id AS promotion_id,
        promotion.name AS promotion_name,
        promotion.conditions AS promotion_conditions,
        promotion.general_discount_percent
      FROM public.promotions AS promotion
      WHERE promotion.status = 'scheduled'
        AND promotion.starts_on IS NOT NULL
        AND promotion.ends_on IS NOT NULL
        AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
        AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
    ),
    candidate_products AS MATERIALIZED (
      SELECT
        p.id,
        p.name,
        p.created_at,
        p.updated_at,
        p.unit_price,
        p.price,
        p.promo_price,
        (
          p.active IS TRUE
          AND p.deleted IS NOT TRUE
          AND p.is_draft IS NOT TRUE
          AND p.item_type IS DISTINCT FROM 'service'
          AND p.item_type IS DISTINCT FROM 'composition'
          AND p.is_combo IS NOT TRUE
        ) AS campaign_eligible,
        EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id) AS has_any_variation
      FROM public.products AS p
      WHERE p.status = 'published'
        AND p.deleted_at IS NULL
        AND (
          coalesce(pg_catalog.cardinality(p_category_ids), 0) = 0
          OR EXISTS (
            SELECT 1 FROM public.product_categories AS c
            WHERE c.product_id = p.id AND c.category_id = ANY(p_category_ids)
          )
        )
        AND (
          coalesce(pg_catalog.cardinality(p_environment_category_ids), 0) = 0
          OR EXISTS (
            SELECT 1 FROM public.product_categories AS c
            WHERE c.product_id = p.id AND c.category_id = ANY(p_environment_category_ids)
          )
        )
        AND (
          coalesce(p_type, 'all') = 'all'
          OR (p_type = 'salvados' AND p.opportunity_id = '9d8bedae-b366-4f8c-ac49-74b85b882bde'::uuid)
          OR p_type = 'promotion'
          OR (p_type NOT IN ('salvados', 'promotion') AND p.opportunity_id::text = p_type)
        )
    ),
    price_rows AS (
      SELECT
        p.id AS product_id,
        NULL::uuid AS variation_id,
        CASE
          WHEN p.promo_price > 0 AND p.promo_price < COALESCE(p.unit_price, p.price, 0::numeric)
          THEN p.promo_price
          ELSE COALESCE(p.unit_price, p.price, 0::numeric)
        END AS effective_price,
        EXISTS (
          SELECT 1
          FROM active_promos AS promo
          JOIN public.promotion_items AS item
            ON item.promotion_id = promo.promotion_id
           AND item.product_id = p.id
           AND item.variation_id IS NULL
          WHERE p.campaign_eligible
        ) AS has_campaign
      FROM candidate_products AS p
      WHERE NOT p.has_any_variation

      UNION ALL

      SELECT
        p.id AS product_id,
        v.id AS variation_id,
        CASE
          WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price
          THEN vraw.raw_promo_price
          ELSE vraw.regular_price
        END AS effective_price,
        EXISTS (
          SELECT 1
          FROM active_promos AS promo
          JOIN public.promotion_items AS item
            ON item.promotion_id = promo.promotion_id
           AND item.product_id = p.id
           AND item.variation_id = v.id
          WHERE p.campaign_eligible
            AND v.active IS TRUE
            AND v.merged_to_variation_id IS NULL
        ) AS has_campaign
      FROM candidate_products AS p
      JOIN public.product_variations AS v ON v.product_id = p.id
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
      WHERE p.has_any_variation
        AND v.status = 'published'
    ),
    eligible AS (
      SELECT
        p.id,
        p.name,
        p.created_at,
        p.updated_at,
        pg_catalog.min(pr.effective_price) AS effective_price
      FROM candidate_products AS p
      JOIN price_rows AS pr ON pr.product_id = p.id
      GROUP BY p.id, p.name, p.created_at, p.updated_at, p.promo_price
      HAVING pg_catalog.bool_or(pr.effective_price BETWEEN v_min_price AND v_max_price)
         AND (p_type IS DISTINCT FROM 'promotion' OR p.promo_price IS NOT NULL OR pg_catalog.bool_or(pr.has_campaign))
    ),
    ordered AS (
      SELECT
        e.id,
        pg_catalog.row_number() OVER (
          ORDER BY
            CASE WHEN p_sort_by = 'price-asc' THEN e.effective_price END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'price-desc' THEN e.effective_price END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'title-asc' THEN e.name END ASC NULLS LAST,
            coalesce(e.updated_at, e.created_at) DESC NULLS LAST,
            e.created_at DESC,
            e.id
        ) AS position
      FROM eligible AS e
    )
    SELECT
      pg_catalog.array_agg(o.id ORDER BY o.position) FILTER (
        WHERE o.position > (v_page - 1)::bigint * page_size
          AND o.position <= v_page::bigint * page_size
      ),
      count(*)
    INTO ids, total
    FROM ordered AS o;
  END IF;

  IF COALESCE(pg_catalog.cardinality(ids), 0) = 0 THEN
    RETURN pg_catalog.jsonb_build_object('products', '[]'::jsonb, 'total', COALESCE(total, 0));
  END IF;

  WITH page_promos AS MATERIALIZED (
    SELECT
      item.product_id,
      item.variation_id,
      promotion.id AS promotion_id,
      promotion.name AS promotion_name,
      promotion.conditions AS promotion_conditions,
      COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent
    FROM public.promotions AS promotion
    JOIN public.promotion_items AS item
      ON item.promotion_id = promotion.id
     AND item.product_id = ANY(ids)
    WHERE promotion.status = 'scheduled'
      AND promotion.starts_on IS NOT NULL
      AND promotion.ends_on IS NOT NULL
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
      AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
  ),
  page_products AS (
    SELECT
      p.*,
      (
        p.active IS TRUE
        AND p.deleted IS NOT TRUE
        AND p.deleted_at IS NULL
        AND p.is_draft IS NOT TRUE
        AND p.item_type IS DISTINCT FROM 'service'
        AND p.item_type IS DISTINCT FROM 'composition'
        AND p.is_combo IS NOT TRUE
      ) AS campaign_eligible,
      EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id) AS has_any_variation
    FROM public.products AS p
    WHERE p.id = ANY(ids)
      AND p.status = 'published'
      AND p.deleted_at IS NULL
  )
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'slug', p.slug,
    'code', p.code,
    'price', COALESCE(pp.regular_price, p.unit_price, p.price),
    'promo_price', CASE WHEN pp.product_price < pp.regular_price THEN pp.product_price END,
    'promotion', CASE WHEN pp.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
      'id', pp.promotion_id,
      'name', pp.promotion_name,
      'discount_percent', pp.promotion_discount_percent,
      'final_price', NULL,
      'conditions', pp.promotion_conditions
    ) END,
    'status', p.status,
    'is_salvado', p.is_salvado,
    'opportunity_id', p.opportunity_id,
    'product_images', coalesce((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('image_url', i.image_url, 'is_main', i.is_main))
      FROM (
        SELECT image_url, is_main
        FROM public.product_images
        WHERE product_id = p.id
        ORDER BY is_main DESC NULLS LAST, created_at, id
        LIMIT 1
      ) AS i
    ), '[]'::jsonb),
    'product_variations', coalesce((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', v.id,
        'name', v.name,
        'sku', v.sku,
        'price', CASE WHEN v_in_range THEN vp.regular_price END,
        'promo_price', CASE WHEN v_in_range AND vp.product_price < vp.regular_price THEN vp.product_price END,
        'promotion', CASE WHEN v_in_range AND promo.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
          'id', promo.promotion_id,
          'name', promo.promotion_name,
          'discount_percent', promo.promotion_discount_percent,
          'final_price', NULL,
          'conditions', promo.promotion_conditions
        ) END,
        'image_url', pg_catalog.split_part(v.image_url, ',', 1),
        'attributes', v.attributes,
        'use_parent_name', v.use_parent_name,
        'use_parent_price', v.use_parent_price,
        'use_parent_promo_price', v.use_parent_promo_price,
        'status', v.status
      ) ORDER BY v.created_at, v.id)
      FROM public.product_variations AS v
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
      CROSS JOIN LATERAL (
        SELECT vp.product_price BETWEEN v_min_price AND v_max_price AS v_in_range
      ) AS vr
      LEFT JOIN page_promos AS promo
        ON promo.product_id = p.id
       AND promo.variation_id = v.id
       AND p.campaign_eligible
       AND v.active IS TRUE
       AND v.merged_to_variation_id IS NULL
      WHERE v.product_id = p.id
        AND v.status = 'published'
    ), '[]'::jsonb),
    'opportunities', (
      SELECT pg_catalog.jsonb_build_object(
        'name', o.name,
        'slug', o.slug,
        'badge_color', o.badge_color,
        'border_color', o.border_color,
        'border_style', o.border_style,
        'badge_animation', o.badge_animation,
        'title_color', o.title_color
      )
      FROM public.opportunities AS o
      WHERE o.id = p.opportunity_id
    )
  ) ORDER BY pg_catalog.array_position(ids, p.id)), '[]'::jsonb)
  INTO cards
  FROM page_products AS p
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(p.unit_price, p.price, 0::numeric) AS regular_price,
      CASE
        WHEN p.promo_price > 0 AND p.promo_price < COALESCE(p.unit_price, p.price, 0::numeric)
        THEN p.promo_price
        ELSE COALESCE(p.unit_price, p.price, 0::numeric)
      END AS product_price,
      promo.promotion_id,
      promo.promotion_name,
      promo.promotion_discount_percent,
      promo.promotion_conditions
    FROM (SELECT 1) AS dummy
    LEFT JOIN page_promos AS promo
      ON promo.product_id = p.id
     AND promo.variation_id IS NULL
     AND p.campaign_eligible
    WHERE NOT p.has_any_variation
  ) AS pp ON true;

  RETURN pg_catalog.jsonb_build_object('products', cards, 'total', COALESCE(total, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.search_catalog_shallow(p_query text, p_limit integer DEFAULT 15)
RETURNS TABLE(
  key text,
  entity_type text,
  product_id uuid,
  variation_id uuid,
  composition_id uuid,
  composition_variation_id uuid,
  parent_name text,
  variation_name text,
  display_name text,
  code text,
  sku text,
  category text,
  unit_price numeric,
  cost_price numeric,
  match_score integer
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_normalized text;
  v_words text[];
  v_anchor text;
BEGIN
  v_normalized := replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_');
  v_normalized := public.immutable_unaccent(v_normalized);
  IF v_normalized IS NULL THEN RETURN; END IF;
  v_words := CASE
    WHEN btrim(v_normalized) = '' THEN ARRAY[v_normalized]
    ELSE regexp_split_to_array(btrim(v_normalized), '\s+')
  END;
  SELECT word INTO v_anchor FROM unnest(v_words) AS word ORDER BY length(word) DESC LIMIT 1;

  RETURN QUERY
  WITH product_matches AS (
    SELECT
      CASE WHEN pv.id IS NULL THEN 'p-' || p.id::text
           ELSE 'v-' || pv.id::text || '-' || p.id::text END AS key,
      CASE WHEN pv.id IS NULL THEN 'product' ELSE 'product_variation' END AS entity_type,
      p.id AS product_id,
      pv.id AS variation_id,
      NULL::uuid AS composition_id,
      NULL::uuid AS composition_variation_id,
      p.name AS parent_name,
      pv.name::text AS variation_name,
      CASE WHEN pv.id IS NULL THEN p.name ELSE p.name || ' - ' || pv.name END AS display_name,
      p.code,
      CASE WHEN pv.id IS NULL THEN p.code ELSE pv.sku::text END AS sku,
      p.category,
      COALESCE(pv.price, p.unit_price, 0) AS unit_price,
      COALESCE(pv.cost_price, p.cost_price, 0) AS cost_price,
      CASE
        WHEN pv.id IS NULL THEN
          CASE WHEN public.immutable_unaccent(p.name) ILIKE v_normalized ESCAPE '\' THEN 1 ELSE 3 END
        WHEN public.immutable_unaccent(p.name) ILIKE v_normalized ESCAPE '\'
          OR public.immutable_unaccent(pv.name) ILIKE v_normalized ESCAPE '\' THEN 2
        ELSE 4
      END AS match_score,
      ARRAY[p.name, p.code, p.category, pv.name, pv.sku] AS search_fields
    FROM public.products p
    LEFT JOIN public.product_variations pv ON pv.product_id = p.id
    WHERE p.active = true AND p.deleted = false AND p.is_draft = false
      AND (pv.id IS NULL OR pv.active = true)
      AND (
        public.immutable_unaccent(p.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(p.code) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(p.category) ILIKE '%' || v_anchor || '%' ESCAPE '\'
      )

    UNION

    SELECT
      'v-' || pv.id::text || '-' || p.id::text AS key,
      'product_variation' AS entity_type,
      p.id AS product_id,
      pv.id AS variation_id,
      NULL::uuid AS composition_id,
      NULL::uuid AS composition_variation_id,
      p.name AS parent_name,
      pv.name::text AS variation_name,
      p.name || ' - ' || pv.name AS display_name,
      p.code,
      pv.sku::text AS sku,
      p.category,
      COALESCE(pv.price, p.unit_price, 0) AS unit_price,
      COALESCE(pv.cost_price, p.cost_price, 0) AS cost_price,
      CASE
        WHEN public.immutable_unaccent(p.name) ILIKE v_normalized ESCAPE '\'
          OR public.immutable_unaccent(pv.name) ILIKE v_normalized ESCAPE '\' THEN 2
        ELSE 4
      END AS match_score,
      ARRAY[p.name, p.code, p.category, pv.name, pv.sku] AS search_fields
    FROM public.product_variations pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.active = true
      AND p.active = true AND p.deleted = false AND p.is_draft = false
      AND (
        public.immutable_unaccent(pv.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(pv.sku) ILIKE '%' || v_anchor || '%' ESCAPE '\'
      )
  ),
  comp_matches AS (
    SELECT
      'comp-' || c.id::text AS key,
      'composition' AS entity_type,
      NULL::uuid AS product_id,
      NULL::uuid AS variation_id,
      c.id AS composition_id,
      NULL::uuid AS composition_variation_id,
      c.name AS parent_name,
      NULL::text AS variation_name,
      c.name AS display_name,
      COALESCE(c.sku, 'COMP') AS code,
      c.sku,
      'Composição' AS category,
      COALESCE(c.manual_price, 0) AS unit_price,
      0::numeric AS cost_price,
      CASE WHEN public.immutable_unaccent(c.name) ILIKE v_normalized ESCAPE '\' THEN 1 ELSE 3 END AS match_score,
      ARRAY[c.name, c.sku] AS search_fields
    FROM public.compositions c
    WHERE c.active = true
      AND NOT EXISTS (SELECT 1 FROM public.composition_variations cv WHERE cv.composition_id = c.id)
      AND (
        public.immutable_unaccent(c.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(c.sku) ILIKE '%' || v_anchor || '%' ESCAPE '\'
      )
  ),
  comp_var_matches AS (
    SELECT
      'comp-v-' || cv.id::text || '-' || c.id::text AS key,
      'composition_variation' AS entity_type,
      NULL::uuid AS product_id,
      NULL::uuid AS variation_id,
      c.id AS composition_id,
      cv.id AS composition_variation_id,
      c.name AS parent_name,
      cv.name AS variation_name,
      c.name || ' - ' || cv.name AS display_name,
      COALESCE(c.sku, 'COMP') AS code,
      cv.sku,
      'Composição' AS category,
      COALESCE(c.manual_price, 0) AS unit_price,
      0::numeric AS cost_price,
      CASE WHEN public.immutable_unaccent(c.name) ILIKE v_normalized ESCAPE '\' OR public.immutable_unaccent(cv.name) ILIKE v_normalized ESCAPE '\' THEN 2 ELSE 4 END AS match_score,
      ARRAY[c.name, c.sku, cv.name, cv.sku] AS search_fields
    FROM public.compositions c
    JOIN public.composition_variations cv ON cv.composition_id = c.id
    WHERE c.active = true AND cv.active = true
      AND (
        public.immutable_unaccent(c.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(c.sku) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(cv.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
        OR public.immutable_unaccent(cv.sku) ILIKE '%' || v_anchor || '%' ESCAPE '\'
      )
  )
  SELECT combined.key, combined.entity_type, combined.product_id, combined.variation_id,
         combined.composition_id, combined.composition_variation_id, combined.parent_name,
         combined.variation_name, combined.display_name, combined.code, combined.sku,
         combined.category, combined.unit_price, combined.cost_price, combined.match_score
  FROM (
    SELECT * FROM product_matches
    UNION ALL SELECT * FROM comp_matches
    UNION ALL SELECT * FROM comp_var_matches
  ) combined
  WHERE cardinality(v_words) = 1 OR NOT EXISTS (
    SELECT 1 FROM unnest(v_words) AS word(value)
    WHERE NOT EXISTS (
      SELECT 1 FROM unnest(combined.search_fields) AS field(value)
      WHERE public.immutable_unaccent(field.value) ILIKE '%' || word.value || '%' ESCAPE '\'
    )
  )
  ORDER BY combined.match_score, combined.display_name
  LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.read_order_summaries(p_ids text[])
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
  WITH selected_orders AS MATERIALIZED (
    SELECT
      o.id, o.order_number, o.status, o.customer_id, o.customer_name,
      o.seller_id, o.seller_name, o.total_amount, o.payment_method, o.channel,
      o.notes, o.created_at, o.updated_at, o.order_type, o.order_index,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.delivery_method, o.delivery_status,
      o.delivery_arrived_at, o.delivery_started_at, o.delivery_finished_at, o.marketing_origin, o.items_subtotal,
      o.total_discount, o.total_cost, o.stock_processed, o.is_stock_checked, o.deleted,
      o.deleted_at, o.return_order_id, o.linked_order_id, o.returned_total_amount, o.original_sold_total,
      o.return_kind, o.version,
      o.order_data #> '{}'::text[] AS order_data_json,
      CASE
        WHEN NOT EXISTS (SELECT 1 FROM public.order_items AS ei WHERE ei.order_id = o.id)
        THEN o.items
      END AS legacy_items
    FROM public.orders AS o
    WHERE o.id = ANY(p_ids)
  ),
  items_by_order AS (
    SELECT i.order_id, pg_catalog.jsonb_agg(
      (coalesce(i.item_snapshot, '{}'::jsonb) - ARRAY['fiscal', 'images', 'technicalSpecs', 'fiscalSnapshot']::text[])
      || pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
        'id', i.id, 'orderItemId', coalesce(nullif(i.item_snapshot->>'orderItemId', ''), i.id::text),
        'productId', i.product_id, 'variationId', i.variation_id, 'code', i.code, 'description', i.description,
        'quantity', i.quantity, 'unitPrice', i.unit_price, 'unitDiscount', i.unit_discount, 'discountType', i.discount_type,
        'costPrice', i.cost_price, 'condition', i.condition, 'handlingType', i.handling_type, 'observation', i.observation,
        'isTemporaryProduct', i.is_temporary_product, 'returnedQuantity', i.returned_quantity,
        'returnedUnitPrice', i.returned_unit_price, 'returnedTotalValue', i.returned_total_value,
        'originalUnitPrice', i.original_unit_price, 'originalTotalValue', i.original_unit_price
      ))
      ORDER BY i.item_index, i.id
    ) AS items
    FROM public.order_items AS i
    WHERE i.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY i.order_id
  ),
  payments_by_order AS (
    SELECT p.order_id, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'payment_index', p.payment_index, 'payment_method', p.payment_method,
      'amount', p.amount, 'fee', p.fee, 'fee_type', p.fee_type, 'status', p.status,
      'installments', p.installments, 'paid_at', p.paid_at
    ) ORDER BY p.payment_index) AS payments
    FROM public.order_payments AS p
    WHERE p.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY p.order_id
  ),
  operations_by_order AS (
    SELECT d.order_id, pg_catalog.jsonb_build_object('deliveryOperations', pg_catalog.jsonb_object_agg(
      d.appointment_id, d.state || pg_catalog.jsonb_build_object('revision', d.revision)
    )) AS operations
    FROM public.order_delivery_operations AS d
    WHERE d.order_id = ANY(ARRAY(SELECT id FROM selected_orders))
    GROUP BY d.order_id
  ),
  sorted_orders AS (
    SELECT
      o.id, o.order_number, o.status, o.customer_id, o.customer_name,
      o.seller_id, o.seller_name, o.total_amount, o.payment_method, o.channel,
      o.notes, o.created_at, o.updated_at, o.order_type, o.order_index,
      o.scheduled_date, o.scheduled_start_time, o.scheduled_end_time, o.delivery_method, o.delivery_status,
      o.delivery_arrived_at, o.delivery_started_at, o.delivery_finished_at, o.marketing_origin, o.items_subtotal,
      o.total_discount, o.total_cost, o.stock_processed, o.is_stock_checked, o.deleted,
      o.deleted_at, o.return_order_id, o.linked_order_id, o.returned_total_amount, o.original_sold_total,
      o.return_kind, o.version, o.order_data_json, o.legacy_items,
      i.items AS summary_items, p.payments AS summary_payments,
      d.operations AS summary_operations, pg_catalog.array_position(p_ids, o.id) AS requested_position
    FROM selected_orders AS o
    LEFT JOIN items_by_order AS i ON i.order_id = o.id
    LEFT JOIN payments_by_order AS p ON p.order_id = o.id
    LEFT JOIN operations_by_order AS d ON d.order_id = o.id
    ORDER BY requested_position
    OFFSET 0
  )
  SELECT pg_catalog.jsonb_build_object(
    'id', o.id,
    'order_number', o.order_number,
    'status', o.status,
    'customer_id', o.customer_id,
    'customer_name', o.customer_name,
    'seller_id', o.seller_id,
    'seller_name', o.seller_name,
    'total_amount', o.total_amount,
    'payment_method', o.payment_method,
    'channel', o.channel,
    'notes', o.notes,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'order_type', o.order_type,
    'order_index', o.order_index,
    'scheduled_date', o.scheduled_date,
    'scheduled_start_time', o.scheduled_start_time,
    'scheduled_end_time', o.scheduled_end_time,
    'delivery_method', o.delivery_method,
    'delivery_status', o.delivery_status,
    'delivery_arrived_at', o.delivery_arrived_at,
    'delivery_started_at', o.delivery_started_at,
    'delivery_finished_at', o.delivery_finished_at,
    'marketing_origin', o.marketing_origin,
    'items_subtotal', o.items_subtotal,
    'total_discount', o.total_discount,
    'total_cost', o.total_cost,
    'stock_processed', o.stock_processed,
    'is_stock_checked', o.is_stock_checked,
    'deleted', o.deleted,
    'deleted_at', o.deleted_at,
    'return_order_id', o.return_order_id,
    'linked_order_id', o.linked_order_id,
    'returned_total_amount', o.returned_total_amount,
    'original_sold_total', o.original_sold_total,
    'return_kind', o.return_kind,
    'version', o.version,
    '__orderSummary', true,
    'order_payments', coalesce(o.summary_payments, '[]'::jsonb),
    'order_data',
      (coalesce(o.order_data_json, '{}'::jsonb)
        - ARRAY['items', 'shipping', 'fiscalContext', 'fiscalSnapshot', 'nfeXml', 'xml', 'deliveryOperations']::text[])
      || pg_catalog.jsonb_build_object(
        '__orderSummary', true,
        'shipping', coalesce(o.order_data_json -> 'shipping', '{}'::jsonb) - 'routeGeoJSON'
      )
      || coalesce(o.summary_operations, '{}'::jsonb),
    'items', coalesce(o.summary_items, (
      SELECT pg_catalog.jsonb_agg(
        j.value - ARRAY['fiscal', 'images', 'technicalSpecs', 'fiscalSnapshot']::text[] ORDER BY j.ordinality
      )
      FROM pg_catalog.jsonb_array_elements(
        CASE
          WHEN pg_catalog.jsonb_typeof(o.legacy_items) = 'array' AND pg_catalog.jsonb_array_length(o.legacy_items) > 0 THEN o.legacy_items
          WHEN pg_catalog.jsonb_typeof(o.order_data_json -> 'items') = 'array' THEN o.order_data_json -> 'items'
          ELSE '[]'::jsonb
        END
      ) WITH ORDINALITY AS j
    ), '[]'::jsonb)
  )
  FROM sorted_orders AS o
  ORDER BY o.requested_position;
$$;
