BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.site_element_models
  ADD COLUMN display_order integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT site_element_models_display_order_nonnegative CHECK (display_order >= 0);

WITH ordered_carousels AS (
  SELECT id, (row_number() OVER (ORDER BY created_at DESC, id) - 1)::integer AS display_order
  FROM public.site_element_models
  WHERE kind = 'carousel'
)
UPDATE public.site_element_models AS model
SET display_order = ordered_carousels.display_order
FROM ordered_carousels
WHERE model.id = ordered_carousels.id
  AND model.display_order IS DISTINCT FROM ordered_carousels.display_order;

CREATE INDEX site_element_models_carousel_display_order_idx
  ON public.site_element_models (display_order, created_at DESC, id)
  WHERE kind = 'carousel';

GRANT SELECT (display_order) ON public.site_element_models TO anon;

CREATE FUNCTION public.move_site_element_carousel(p_id uuid, p_direction text)
RETURNS TABLE (id uuid, display_order integer, updated_at timestamptz)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
SET lock_timeout = '5s'
AS $function$
DECLARE
  v_ids uuid[];
  v_current_index integer;
  v_target_index integer;
  v_temporary_id uuid;
BEGIN
  IF public.has_manage_site_elements_permission() IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para reordenar o carrossel.' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL OR p_direction IS NULL OR p_direction NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'Informe o banner e a direção da alteração.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('public.site_element_models.carousel_order', 0)
  );

  PERFORM 1
  FROM public.site_element_models AS model
  WHERE model.id = p_id AND model.kind = 'carousel'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT pg_catalog.array_agg(model.id ORDER BY model.display_order, model.created_at DESC, model.id)
  INTO v_ids
  FROM public.site_element_models AS model
  WHERE model.kind = 'carousel';

  v_current_index := pg_catalog.array_position(v_ids, p_id);
  v_target_index := v_current_index + CASE WHEN p_direction = 'up' THEN -1 ELSE 1 END;

  IF v_target_index < 1 OR v_target_index > pg_catalog.cardinality(v_ids) THEN
    RETURN QUERY
    SELECT model.id, model.display_order, model.updated_at
    FROM public.site_element_models AS model
    WHERE model.id = p_id AND model.kind = 'carousel';
    RETURN;
  END IF;

  v_temporary_id := v_ids[v_current_index];
  v_ids[v_current_index] := v_ids[v_target_index];
  v_ids[v_target_index] := v_temporary_id;

  UPDATE public.site_element_models AS model
  SET display_order = (ordered.sequence_index - 1)::integer
  FROM pg_catalog.unnest(v_ids) WITH ORDINALITY AS ordered(id, sequence_index)
  WHERE model.id = ordered.id
    AND model.kind = 'carousel'
    AND model.display_order IS DISTINCT FROM (ordered.sequence_index - 1)::integer;

  RETURN QUERY
  SELECT model.id, model.display_order, model.updated_at
  FROM public.site_element_models AS model
  WHERE model.id = p_id AND model.kind = 'carousel';
END;
$function$;

REVOKE ALL ON FUNCTION public.move_site_element_carousel(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.move_site_element_carousel(uuid, text)
  TO authenticated;

COMMENT ON COLUMN public.site_element_models.display_order IS
  'Ordem de exibição dos banners do carrossel. Menores valores aparecem primeiro.';
COMMENT ON FUNCTION public.move_site_element_carousel(uuid, text) IS
  'Move um banner uma posição no carrossel de forma atômica, validando a permissão de Marketing.';

NOTIFY pgrst, 'reload schema';

COMMIT;
