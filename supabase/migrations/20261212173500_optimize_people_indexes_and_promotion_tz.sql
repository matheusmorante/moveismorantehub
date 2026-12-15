-- Otimizações adicionais de índices e leitura de fusos horários:
-- 1. Índices parciais em public.people para eliminar seq_scans em consultas frequentes de colaborador (email)
--    e busca de cliente por telefone (phone ILIKE).
-- 2. Atalho para 'America/Sao_Paulo' em validate_promotion_schedule() e mutate_promotion()
--    evitando varredura repetida em pg_catalog.pg_timezone_names.

CREATE INDEX IF NOT EXISTS idx_people_employee_active_email_trgm
  ON public.people USING gin (email gin_trgm_ops)
  WHERE (person_type = 'employees'::text) AND ((deleted IS NULL) OR (deleted = false));

CREATE INDEX IF NOT EXISTS idx_people_active_phone_trgm
  ON public.people USING gin (phone gin_trgm_ops)
  WHERE ((deleted IS NULL) OR (deleted = false)) AND (phone IS NOT NULL);

ANALYZE public.people;

CREATE OR REPLACE FUNCTION public.validate_promotion_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_conflict uuid;
  v_new_range tstzrange;
BEGIN
  IF NEW.status <> 'scheduled' THEN
    RETURN NEW;
  END IF;

  IF NEW.starts_on IS NULL OR NEW.ends_on IS NULL THEN
    RAISE EXCEPTION 'PROMOTION_SCHEDULE_REQUIRES_DATES' USING ERRCODE = '22023';
  END IF;

  IF NEW.timezone_name IS DISTINCT FROM 'America/Sao_Paulo'
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_timezone_names AS zone WHERE zone.name = NEW.timezone_name
    )
  THEN
    RAISE EXCEPTION 'PROMOTION_TIMEZONE_INVALID' USING ERRCODE = '22023';
  END IF;

  -- Serialize all scheduled-window changes so two concurrent operators cannot overlap campaigns.
  PERFORM pg_catalog.pg_advisory_xact_lock(761204, 1);
  v_new_range := pg_catalog.tstzrange(
    (NEW.starts_on::timestamp AT TIME ZONE NEW.timezone_name),
    ((NEW.ends_on + 1)::timestamp AT TIME ZONE NEW.timezone_name),
    '[)'
  );

  SELECT promotion.id INTO v_conflict
  FROM public.promotions AS promotion
  WHERE promotion.status = 'scheduled'
    AND promotion.id IS DISTINCT FROM NEW.id
    AND promotion.starts_on IS NOT NULL
    AND promotion.ends_on IS NOT NULL
    AND pg_catalog.tstzrange(
      (promotion.starts_on::timestamp AT TIME ZONE promotion.timezone_name),
      ((promotion.ends_on + 1)::timestamp AT TIME ZONE promotion.timezone_name),
      '[)'
    ) && v_new_range
  LIMIT 1;

  IF v_conflict IS NOT NULL THEN
    RAISE EXCEPTION 'PROMOTION_PERIOD_OVERLAP' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mutate_promotion(p_action text, p_promotion_id uuid DEFAULT NULL::uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_source public.promotions%ROWTYPE;
  v_name text;
  v_description text;
  v_conditions text;
  v_mode text;
  v_percent numeric;
  v_starts date;
  v_ends date;
  v_timezone text;
  v_status text;
  v_items jsonb;
  v_computed_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT app_private.has_manage_promotions_permission() THEN
    RAISE EXCEPTION 'PROMOTION_PERMISSION_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_action = 'duplicate' THEN
    SELECT * INTO v_source FROM public.promotions WHERE id = p_promotion_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'PROMOTION_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.promotions (name, description, conditions, discount_mode, general_discount_percent, timezone_name)
    VALUES (left(v_source.name, 112) || ' (Cópia)', v_source.description, v_source.conditions,
      v_source.discount_mode, v_source.general_discount_percent, v_source.timezone_name)
    RETURNING id INTO v_id;
    INSERT INTO public.promotion_items (promotion_id, product_id, variation_id, discount_percent)
    SELECT v_id, item.product_id, item.variation_id, item.discount_percent
    FROM public.promotion_items AS item WHERE item.promotion_id = p_promotion_id;
    RETURN v_id;
  ELSIF p_action = 'interrupt' THEN
    UPDATE public.promotions SET status = 'interrupted'
    WHERE id = p_promotion_id AND status = 'scheduled'
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'PROMOTION_CANNOT_INTERRUPT' USING ERRCODE = '22023'; END IF;
    RETURN v_id;
  ELSIF p_action = 'resume' THEN
    UPDATE public.promotions SET status = 'scheduled'
    WHERE id = p_promotion_id AND status = 'interrupted'
      AND starts_on IS NOT NULL AND ends_on IS NOT NULL
      AND (now() AT TIME ZONE timezone_name)::date BETWEEN starts_on AND ends_on
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'PROMOTION_CANNOT_RESUME_OUTSIDE_PERIOD' USING ERRCODE = '22023'; END IF;
    RETURN v_id;
  ELSIF p_action = 'delete' THEN
    SELECT * INTO v_source FROM public.promotions WHERE id = p_promotion_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PROMOTION_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
    v_computed_status := CASE
      WHEN v_source.status = 'draft' THEN 'draft'
      WHEN v_source.status = 'interrupted' THEN 'interrupted'
      WHEN (now() AT TIME ZONE v_source.timezone_name)::date > v_source.ends_on THEN 'ended'
      ELSE v_source.status
    END;
    IF v_computed_status NOT IN ('draft', 'interrupted', 'ended') THEN
      RAISE EXCEPTION 'PROMOTION_MUST_BE_INTERRUPTED_BEFORE_DELETE' USING ERRCODE = '22023';
    END IF;
    DELETE FROM public.promotions WHERE id = p_promotion_id;
    RETURN p_promotion_id;
  ELSIF p_action <> 'save' THEN
    RAISE EXCEPTION 'PROMOTION_ACTION_INVALID' USING ERRCODE = '22023';
  END IF;

  v_name := btrim(COALESCE(p_payload->>'name', ''));
  v_description := NULLIF(btrim(p_payload->>'description'), '');
  v_conditions := NULLIF(btrim(p_payload->>'conditions'), '');
  v_mode := COALESCE(p_payload->>'discount_mode', 'general');
  v_percent := NULLIF(p_payload->>'general_discount_percent', '')::numeric;
  v_starts := NULLIF(p_payload->>'starts_on', '')::date;
  v_ends := NULLIF(p_payload->>'ends_on', '')::date;
  v_timezone := COALESCE(NULLIF(p_payload->>'timezone_name', ''), 'America/Sao_Paulo');
  v_status := COALESCE(NULLIF(p_payload->>'status', ''), 'draft');
  v_items := COALESCE(p_payload->'items', '[]'::jsonb);

  IF length(v_name) = 0 OR length(v_name) > 120 OR length(COALESCE(v_description, '')) > 3000
    OR length(COALESCE(v_conditions, '')) > 2000
    OR v_mode NOT IN ('general', 'per_variation')
    OR v_status NOT IN ('draft', 'scheduled')
    OR jsonb_typeof(v_items) <> 'array'
    OR (v_timezone IS DISTINCT FROM 'America/Sao_Paulo'
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names AS zone WHERE zone.name = v_timezone))
  THEN
    RAISE EXCEPTION 'PROMOTION_FORM_INVALID' USING ERRCODE = '22023';
  END IF;
  IF v_starts IS NOT NULL AND v_ends IS NOT NULL AND v_starts > v_ends THEN
    RAISE EXCEPTION 'PROMOTION_PERIOD_INVALID' USING ERRCODE = '22023';
  END IF;
  IF v_mode = 'general' AND v_percent IS NOT NULL AND v_percent NOT BETWEEN 0.01 AND 100 THEN
    RAISE EXCEPTION 'PROMOTION_PERCENT_INVALID' USING ERRCODE = '22023';
  END IF;
  IF v_status = 'scheduled' AND (
    v_starts IS NULL OR v_ends IS NULL OR jsonb_array_length(v_items) = 0
    OR (v_mode = 'general' AND (v_percent IS NULL OR v_percent NOT BETWEEN 0.01 AND 100))
  ) THEN
    RAISE EXCEPTION 'PROMOTION_SCHEDULE_INCOMPLETE' USING ERRCODE = '22023';
  END IF;

  IF p_promotion_id IS NULL THEN
    INSERT INTO public.promotions (name, description, conditions, discount_mode, general_discount_percent, starts_on, ends_on, timezone_name)
    VALUES (v_name, v_description, v_conditions, v_mode,
      CASE WHEN v_mode = 'general' THEN v_percent ELSE NULL END,
      v_starts, v_ends, v_timezone)
    RETURNING id INTO v_id;
  ELSE
    SELECT id INTO v_id FROM public.promotions WHERE id = p_promotion_id FOR UPDATE;
    IF v_id IS NULL THEN RAISE EXCEPTION 'PROMOTION_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
    UPDATE public.promotions SET status = 'draft', name = v_name, description = v_description,
      conditions = v_conditions, discount_mode = v_mode,
      general_discount_percent = CASE WHEN v_mode = 'general' THEN v_percent ELSE NULL END,
      starts_on = v_starts, ends_on = v_ends, timezone_name = v_timezone
    WHERE id = v_id;
    DELETE FROM public.promotion_items WHERE promotion_id = v_id;
  END IF;

  INSERT INTO public.promotion_items (promotion_id, product_id, variation_id, discount_percent)
  SELECT v_id, entry.product_id, entry.variation_id,
    CASE WHEN v_mode = 'per_variation' THEN entry.discount_percent ELSE NULL END
  FROM jsonb_to_recordset(v_items) AS entry(product_id uuid, variation_id uuid, discount_percent numeric);

  IF v_mode = 'per_variation' AND EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_items) AS entry(product_id uuid, variation_id uuid, discount_percent numeric)
    WHERE entry.discount_percent IS NULL OR entry.discount_percent NOT BETWEEN 0.01 AND 100
  ) THEN
    RAISE EXCEPTION 'PROMOTION_ITEM_PERCENT_REQUIRED' USING ERRCODE = '22023';
  END IF;

  IF v_status = 'scheduled' THEN
    UPDATE public.promotions SET status = 'scheduled' WHERE id = v_id;
  END IF;
  RETURN v_id;
END;
$function$;
