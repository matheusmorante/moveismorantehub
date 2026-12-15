BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE OR REPLACE FUNCTION public.get_dashboard_stock_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_summary jsonb;
  v_move record;
  v_observation jsonb;
  v_pending jsonb := NULL;
BEGIN
  WITH eligible_products AS MATERIALIZED (
    SELECT p.id, p.description, p.stock, p.min_stock, p.has_variations
    FROM public.products p
    WHERE p.active IS TRUE AND p.deleted_at IS NULL
      AND (p.item_type = 'product' OR p.item_type IS NULL)
      AND (
        pg_catalog.jsonb_typeof(p.technical_specs -> 'testArtifact') IS DISTINCT FROM 'object'
        OR NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object(
          'technical_specs', pg_catalog.jsonb_build_object('testArtifact', p.technical_specs -> 'testArtifact')
        ))
      )
      AND coalesce(p.observations, '') !~* '(HMLNFTEST|NFE_HML_MATRIX_2026_10)'
  ), stock_items AS (
    SELECT p.id AS product_id, NULL::uuid AS variation_id, coalesce(p.description, '') AS name,
      coalesce(p.stock, 0) AS stock, coalesce(p.min_stock, 0) AS min_stock
    FROM eligible_products p
    WHERE p.has_variations IS NOT TRUE OR NOT EXISTS (
      SELECT 1 FROM public.product_variations v WHERE v.product_id = p.id AND v.active IS TRUE
    )
    UNION ALL
    SELECT p.id, v.id,
      coalesce(p.description, 'null') || ' — ' || coalesce(nullif(v.name, ''), v.sku, 'null'),
      coalesce(v.stock, 0), coalesce(p.min_stock, 0)
    FROM eligible_products p JOIN public.product_variations v ON v.product_id = p.id
    WHERE p.has_variations IS TRUE AND v.active IS TRUE
  ), alerts AS MATERIALIZED (
    SELECT *, stock = 0 AS is_zero FROM stock_items
    WHERE stock = 0 OR (min_stock > 0 AND stock <= min_stock)
  ), first_items AS (
    SELECT * FROM alerts ORDER BY is_zero DESC, stock, product_id, variation_id LIMIT 8
  )
  SELECT jsonb_build_object(
    'zeroStockCount', count(*) FILTER (WHERE is_zero),
    'lowStockCount', count(*) FILTER (WHERE NOT is_zero),
    'lowStockItems', coalesce((SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'productId', product_id, 'variationId', variation_id, 'name', name,
      'stock', stock, 'minStock', min_stock, 'isZero', is_zero
    )) ORDER BY is_zero DESC, stock, product_id, variation_id) FROM first_items), '[]'::jsonb)
  ) INTO v_summary FROM alerts;

  -- Legacy observations may contain plain text. Parse on the server, without
  -- truncating the candidates before looking for an in-progress inventory.
  FOR v_move IN
    SELECT m.date, m.observation
    FROM public.inventory_moves m
    WHERE m.observation LIKE '%inventoryAudit%'
      AND pg_catalog.left(pg_catalog.ltrim(m.observation), 1) = '{'
    ORDER BY m.date DESC, m.id
  LOOP
    BEGIN
      v_observation := coalesce(v_move.observation, '{}')::jsonb;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;
    IF v_observation->'inventoryAudit' = 'true'::jsonb AND v_observation->>'status' = 'in_progress' THEN
      v_pending := jsonb_strip_nulls(jsonb_build_object(
        'code', coalesce(nullif(v_observation->>'inventoryCode', ''), '—'),
        'date', coalesce(to_jsonb(v_move.date), to_jsonb(''::text)),
        'responsibleName', v_observation->>'responsibleName'
      ));
      EXIT;
    END IF;
  END LOOP;
  RETURN v_summary || jsonb_build_object('pendingInventory', v_pending);
END;
$function$;

COMMIT;
