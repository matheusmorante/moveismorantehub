-- Keep the catalog search output columns aligned with its public text types.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '2500ms';

DO $guard$
BEGIN
    IF (SELECT pg_catalog.md5(p.prosrc)
        FROM pg_catalog.pg_proc AS p
        WHERE p.oid = 'public.search_catalog_shallow(text,integer)'::pg_catalog.regprocedure)
        IS DISTINCT FROM '2a6a9af66c8a1e6b56e24ae319d41b52' THEN
        RAISE EXCEPTION 'search_catalog_shallow changed since the return type review';
    END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.search_catalog_shallow(p_query text, p_limit integer DEFAULT 15)
 RETURNS TABLE(key text, entity_type text, product_id uuid, variation_id uuid, composition_id uuid, composition_variation_id uuid, parent_name text, variation_name text, display_name text, code text, sku text, category text, unit_price numeric, cost_price numeric, match_score integer)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    v_normalized text;
    v_words text[];
    v_anchor text;
BEGIN
    v_normalized := replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_');
    v_normalized := public.immutable_unaccent(v_normalized);
    IF v_normalized IS NULL THEN RETURN; END IF;
    v_words := CASE WHEN btrim(v_normalized) = '' THEN ARRAY[v_normalized]
                    ELSE regexp_split_to_array(btrim(v_normalized), '\s+') END;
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
        -- Join all visible variations before checking activity to distinguish inactive from absent.
        LEFT JOIN public.product_variations pv ON pv.product_id = p.id
        WHERE p.active = true AND p.deleted = false AND p.is_draft = false
          AND (pv.id IS NULL OR pv.active = true)
          AND (
            public.immutable_unaccent(p.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
            OR public.immutable_unaccent(p.code) ILIKE '%' || v_anchor || '%' ESCAPE '\'
            OR public.immutable_unaccent(p.category) ILIKE '%' || v_anchor || '%' ESCAPE '\'
            OR public.immutable_unaccent(pv.name) ILIKE '%' || v_anchor || '%' ESCAPE '\'
            OR public.immutable_unaccent(pv.sku) ILIKE '%' || v_anchor || '%' ESCAPE '\'
          )
    ), comp_matches AS (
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
    ), comp_var_matches AS (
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
$function$;

-- Execute through the public price wrapper before the migration commits.
DO $verify$
BEGIN
    PERFORM result.key FROM public.search_catalog_with_campaign_prices('mesa', 1) AS result;
END;
$verify$;
