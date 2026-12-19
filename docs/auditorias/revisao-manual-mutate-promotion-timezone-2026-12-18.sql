-- =============================================================================
-- REVISAO MANUAL: atalho de fuso horario em public.mutate_promotion
-- Projeto Supabase operacional: hkoxhourxwlddgsfdgws (MoranteHub, sa-east-1, PG 17.6.1.113)
-- Data da captura ao vivo: 2026-12-18 (~21:30 BRT / 2026-12-19 UTC)
-- =============================================================================
-- MOTIVO DE ESTAR AQUI (fora de supabase/migrations/):
--   O apply_migration via MCP sofreu timeout de 3m0s quando a definicao de
--   public.mutate_promotion continha DELETE FROM (SCE-456 / SCE-458).
--   NADA NESTE ARQUIVO FOI EXECUTADO NO BANCO REMOTO.
--
-- IMPACTO ESPERADO:
--   pg_stat_statements mostra 102 chamadas de pg_timezone_names (103.222,1 ms,
--   media 1.011,98 ms/chamada). validate_promotion_schedule ja usa a lista rapida
--   abaixo; este patch aplica exatamente a mesma lista antes de consultar
--   pg_catalog.pg_timezone_names em mutate_promotion, preservando 100% da logica,
--   owner=postgres, SECURITY DEFINER, SET search_path TO '' e ACL.
--
-- INSTRUCOES:
--   1. Execute a Secao 0 (somente leitura) para confirmar o estado atual.
--   2. Descomente e execute o bloco da Secao 1 no SQL Editor do Supabase.
--   3. Execute a Secao 2 (pos-checagem somente leitura).
--   4. Se precisar reverter, descomente e execute a Secao 3.
-- =============================================================================


-- =============================================================================
-- SECAO 0 — PRE-CHECAGEM (SOMENTE LEITURA)
-- =============================================================================
SELECT
  p.proname,
  pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_get_userbyid(p.proowner) AS owner,
  p.prosecdef,
  p.proconfig,
  p.proacl::text AS acl,
  pg_get_functiondef(p.oid) LIKE '%America/Santarem%' AS already_has_shortcut
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('mutate_promotion', 'validate_promotion_schedule')
ORDER BY p.proname;


-- =============================================================================
-- SECAO 1 — APLICACAO DO ATALHO DE FUSO (DESCOMENTAR PARA EXECUTAR)
--   Mantem exatamente a mesma lista de 16 fusos de validate_promotion_schedule
--   e faz fallback para pg_catalog.pg_timezone_names em qualquer outro valor.
-- =============================================================================
/*
BEGIN;
  CREATE OR REPLACE FUNCTION public.mutate_promotion(
    p_action text,
    p_promotion_id uuid DEFAULT NULL::uuid,
    p_payload jsonb DEFAULT '{}'::jsonb
  )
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
      OR (
        v_timezone NOT IN (
          'America/Sao_Paulo',
          'America/Fortaleza',
          'America/Recife',
          'America/Bahia',
          'America/Belem',
          'America/Manaus',
          'America/Cuiaba',
          'America/Campo_Grande',
          'America/Porto_Velho',
          'America/Boa_Vista',
          'America/Rio_Branco',
          'America/Maceio',
          'America/Araguaina',
          'America/Santarem',
          'America/Noronha',
          'UTC'
        )
        AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names AS zone WHERE zone.name = v_timezone)
      )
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

  -- Garante ACL identica ao snapshot capturado
  REVOKE ALL ON FUNCTION public.mutate_promotion(text, uuid, jsonb) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.mutate_promotion(text, uuid, jsonb) TO authenticated, service_role;
COMMIT;
*/


-- =============================================================================
-- SECAO 2 — POS-CHECAGEM (SOMENTE LEITURA)
-- =============================================================================
-- Re-execute a query da Secao 0 e confirme:
--   - already_has_shortcut = true
--   - owner = postgres, prosecdef = true, proconfig = {search_path=""}
--   - acl = {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- Teste rapido pela UI do ERP: criar/salvar rascunho de promocao com fuso
-- America/Sao_Paulo e confirmar que nao ha mais chamada de ~1 s a pg_timezone_names.


-- =============================================================================
-- SECAO 3 — ROLLBACK EXATO (capturado em 2026-12-18)
-- =============================================================================
/*
BEGIN;
  CREATE OR REPLACE FUNCTION public.mutate_promotion(
    p_action text,
    p_promotion_id uuid DEFAULT NULL::uuid,
    p_payload jsonb DEFAULT '{}'::jsonb
  )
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
      OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names AS zone WHERE zone.name = v_timezone)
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

  REVOKE ALL ON FUNCTION public.mutate_promotion(text, uuid, jsonb) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.mutate_promotion(text, uuid, jsonb) TO authenticated, service_role;
COMMIT;
*/
