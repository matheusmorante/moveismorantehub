-- Somente o autocomplete do pedido precisa deste subconjunto do catálogo.
-- Mantém a busca geral e o limite misto usados pelos outros seletores.
DO $preflight$
BEGIN
  IF md5(pg_get_functiondef('public.search_catalog_shallow(text,integer)'::regprocedure))
       IS DISTINCT FROM 'c3dd183371f854a924bd541fb815cec3'
     OR md5(pg_get_functiondef('public.search_catalog_with_campaign_prices(text,integer)'::regprocedure))
       IS DISTINCT FROM 'c6279817bad3cd79e3737a4e84646f48' THEN
    RAISE EXCEPTION 'Revisar a origem das composições e a ordenação antes de aplicar';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class r JOIN pg_attribute a ON a.attrelid = r.oid
    WHERE r.oid = 'public.compositions'::regclass AND r.relrowsecurity
      AND a.attname = 'active' AND a.atttypid = 'boolean'::regtype AND NOT a.attisdropped
  ) THEN
    RAISE EXCEPTION 'Verificar tabela de composições e RLS';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.search_order_composition_suggestions(p_query text)
RETURNS TABLE (
  entity_type text, composition_id uuid, composition_variation_id uuid,
  parent_name text, variation_name text, display_name text, code text, sku text,
  unit_price numeric, product_promo_price numeric, cost_price numeric
)
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = ''
SET row_security = on
AS $function$
BEGIN
  IF p_query IS NULL OR length(btrim(p_query)) < 3 THEN RETURN; END IF;

  -- Ambos os ramos de kits da busca atual exigem uma composição ativa visível.
  IF NOT EXISTS (SELECT 1 FROM public.compositions c WHERE c.active IS TRUE) THEN
    RETURN;
  END IF;

  -- Aplicar o filtro depois do limite misto original preserva a classificação.
  RETURN QUERY
    SELECT r.entity_type, r.composition_id, r.composition_variation_id,
           r.parent_name, r.variation_name, r.display_name, r.code, r.sku,
           r.unit_price, r.product_promo_price, r.cost_price
    FROM public.search_catalog_with_campaign_prices(p_query, 15) WITH ORDINALITY AS r
    WHERE r.entity_type LIKE 'composition%' AND r.composition_id IS NOT NULL
    ORDER BY r.ordinality;
END;
$function$;

REVOKE ALL ON FUNCTION public.search_order_composition_suggestions(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_order_composition_suggestions(text) TO authenticated, service_role;
