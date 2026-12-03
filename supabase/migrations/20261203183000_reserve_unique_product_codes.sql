BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Keep the seed, legacy exemptions and triggers consistent with concurrent writers.
LOCK TABLE public.products, public.product_variations IN SHARE ROW EXCLUSIVE MODE;

CREATE SEQUENCE public.product_code_sequence AS bigint START WITH 1 NO CYCLE;
REVOKE ALL ON SEQUENCE public.product_code_sequence FROM PUBLIC, anon, authenticated;

DO $seed$
DECLARE
  v_max numeric;
BEGIN
  SELECT COALESCE(MAX(prefix::numeric), 0) INTO v_max
  FROM (
    SELECT substring(btrim(code) FROM '^([0-9]+)') AS prefix FROM public.products
    UNION ALL
    SELECT substring(btrim(sku) FROM '^([0-9]+)') AS prefix FROM public.product_variations
  ) AS existing_codes
  WHERE prefix IS NOT NULL;

  IF v_max >= 9223372036854775807 THEN
    RAISE EXCEPTION 'A numeração de produtos excede o intervalo suportado.';
  END IF;
  PERFORM pg_catalog.setval('public.product_code_sequence'::regclass, GREATEST(v_max, 1)::bigint, v_max > 0);
END;
$seed$;

-- Existing duplicate codes remain editable. All other codes receive a database
-- unique index, while the trigger also rejects new uses of the legacy codes.
DO $index$
DECLARE
  v_exceptions text;
  v_predicate text := $$code IS NOT NULL AND btrim(code) <> ''$$;
BEGIN
  SELECT string_agg(format('%L', normalized), ', ' ORDER BY normalized)
    INTO v_exceptions
  FROM (
    SELECT upper(btrim(code)) AS normalized
    FROM public.products
    WHERE code IS NOT NULL AND btrim(code) <> ''
    GROUP BY upper(btrim(code))
    HAVING count(*) > 1
  ) AS legacy_duplicates;
  IF v_exceptions IS NOT NULL THEN
    v_predicate := v_predicate || ' AND upper(btrim(code)) NOT IN (' || v_exceptions || ')';
  END IF;
  EXECUTE 'CREATE UNIQUE INDEX products_new_code_unique_idx ON public.products (upper(btrim(code))) WHERE ' || v_predicate;
END;
$index$;

CREATE UNIQUE INDEX product_variations_normalized_sku_unique_idx
  ON public.product_variations (upper(btrim(sku)))
  WHERE sku IS NOT NULL AND btrim(sku) <> '';

-- This helper and the allocator use the same short transaction lock, so manual
-- numeric codes and reservations cannot move the sequence backwards.
CREATE FUNCTION public.advance_product_code_sequence(p_code text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_prefix text := substring(btrim(COALESCE(p_code, '')) FROM '^([0-9]+)');
  v_number numeric;
  v_last bigint;
  v_called boolean;
BEGIN
  IF v_prefix IS NULL THEN RETURN; END IF;
  v_number := v_prefix::numeric;
  IF v_number >= 9223372036854775807 THEN
    RAISE EXCEPTION 'O código numérico do produto excede o intervalo suportado.';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(1297044033, 1129271365);
  SELECT last_value, is_called INTO v_last, v_called FROM public.product_code_sequence;
  IF v_number > v_last OR (v_number = v_last AND NOT v_called) THEN
    PERFORM pg_catalog.setval('public.product_code_sequence'::regclass, v_number::bigint, true);
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.advance_product_code_sequence(text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.guard_product_commercial_code()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_code text := upper(btrim(COALESCE(NEW.code, '')));
  v_existing_code text;
BEGIN
  IF v_code = '' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND upper(btrim(COALESCE(OLD.code, ''))) = v_code THEN RETURN NEW; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(1297044033, 1129271365);
  -- ERP upserts send INSERT first even for an existing product with a legacy code.
  IF TG_OP = 'INSERT' THEN
    SELECT upper(btrim(COALESCE(code, ''))) INTO v_existing_code
    FROM public.products WHERE id = NEW.id;
    IF FOUND AND v_existing_code = v_code THEN RETURN NEW; END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.products AS p WHERE p.id IS DISTINCT FROM NEW.id AND upper(btrim(p.code)) = v_code)
     OR EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.product_id IS DISTINCT FROM NEW.id AND upper(btrim(v.sku)) = v_code) THEN
    RAISE EXCEPTION 'O código % já está em uso por outro produto ou variação.', NEW.code USING ERRCODE = '23505';
  END IF;
  PERFORM public.advance_product_code_sequence(NEW.code);
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_product_commercial_code() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER zz_guard_product_commercial_code
  BEFORE INSERT OR UPDATE OF code ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.guard_product_commercial_code();

CREATE FUNCTION public.guard_variation_commercial_sku()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_sku text := upper(btrim(COALESCE(NEW.sku, '')));
  v_existing_sku text;
  v_existing_product uuid;
BEGIN
  IF v_sku = '' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND upper(btrim(COALESCE(OLD.sku, ''))) = v_sku
     AND OLD.product_id IS NOT DISTINCT FROM NEW.product_id THEN RETURN NEW; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(1297044033, 1129271365);
  IF TG_OP = 'INSERT' THEN
    SELECT upper(btrim(COALESCE(sku, ''))), product_id INTO v_existing_sku, v_existing_product
    FROM public.product_variations WHERE id = NEW.id;
    IF FOUND AND v_existing_sku = v_sku AND v_existing_product IS NOT DISTINCT FROM NEW.product_id THEN RETURN NEW; END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.products AS p WHERE p.id IS DISTINCT FROM NEW.product_id AND upper(btrim(p.code)) = v_sku)
     OR EXISTS (SELECT 1 FROM public.product_variations AS v WHERE v.id IS DISTINCT FROM NEW.id AND upper(btrim(v.sku)) = v_sku) THEN
    RAISE EXCEPTION 'O SKU % já está em uso por outro produto ou variação.', NEW.sku USING ERRCODE = '23505';
  END IF;
  PERFORM public.advance_product_code_sequence(NEW.sku);
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_variation_commercial_sku() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER zz_guard_variation_commercial_sku
  BEFORE INSERT OR UPDATE OF sku, product_id ON public.product_variations
  FOR EACH ROW EXECUTE FUNCTION public.guard_variation_commercial_sku();

-- Match the productConfig gate already enforced by enforce_product_config_for_save.
CREATE FUNCTION public.reserve_next_product_code()
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile_roles text[];
  v_legacy_role text;
  v_roles text[];
  v_settings jsonb;
  v_permission_roles jsonb;
  v_number bigint;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Seu perfil não possui permissão para criar ou editar produtos.' USING ERRCODE = '42501';
  END IF;
  SELECT roles, role INTO v_profile_roles, v_legacy_role FROM public.profiles WHERE id = v_user_id;
  v_profile_roles := pg_catalog.array_remove(pg_catalog.array_remove(COALESCE(v_profile_roles, ARRAY[]::text[]), 'pending'), NULL);
  IF pg_catalog.cardinality(v_profile_roles) = 0 THEN
    v_profile_roles := CASE WHEN v_legacy_role IS NOT NULL AND v_legacy_role <> 'pending'
      THEN ARRAY[v_legacy_role] ELSE ARRAY[]::text[] END;
  END IF;
  SELECT COALESCE(pg_catalog.array_agg(DISTINCT normalized.role), ARRAY[]::text[]) INTO v_roles
  FROM (
    SELECT CASE source.role WHEN 'admin' THEN 'administrator' WHEN 'master' THEN 'administrator'
      WHEN 'gerente' THEN 'manager' WHEN 'vendedor' THEN 'seller' WHEN 'entregador' THEN 'deliverer'
      WHEN 'driver' THEN 'deliverer' ELSE source.role END AS role
    FROM pg_catalog.unnest(v_profile_roles) AS source(role)
  ) AS normalized
  WHERE normalized.role = ANY(ARRAY['administrator', 'manager', 'stockist', 'seller', 'deliverer', 'accountant']::text[]);

  SELECT data INTO v_settings FROM public.settings WHERE id = 'app';
  IF NOT FOUND THEN v_settings := '{}'::jsonb; END IF;
  IF pg_catalog.jsonb_typeof(v_settings -> 'rolePermissions') = 'object'
     AND pg_catalog.jsonb_typeof(v_settings #> '{rolePermissions,productConfig}') = 'array'
     AND NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_settings #> '{rolePermissions,productConfig}') AS entry(value)
                     WHERE pg_catalog.jsonb_typeof(entry.value) IS DISTINCT FROM 'string') THEN
    SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(normalized.role)), '[]'::jsonb) INTO v_permission_roles
    FROM (
      SELECT CASE source.role WHEN 'admin' THEN 'administrator' WHEN 'master' THEN 'administrator'
        WHEN 'gerente' THEN 'manager' WHEN 'vendedor' THEN 'seller' WHEN 'entregador' THEN 'deliverer'
        WHEN 'driver' THEN 'deliverer' ELSE source.role END AS role
      FROM pg_catalog.jsonb_array_elements_text(v_settings #> '{rolePermissions,productConfig}') AS source(role)
    ) AS normalized
    WHERE normalized.role = ANY(ARRAY['administrator', 'manager', 'stockist', 'seller', 'deliverer', 'accountant']::text[]);
    v_settings := pg_catalog.jsonb_set(v_settings, '{rolePermissions,productConfig}', v_permission_roles, false);
  END IF;
  IF NOT public.inventory_batch_can_configure(v_roles, NULL::text, v_settings) THEN
    RAISE EXCEPTION 'Seu perfil não possui permissão para criar ou editar produtos.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(1297044033, 1129271365);
  v_number := pg_catalog.nextval('public.product_code_sequence'::regclass);
  RETURN pg_catalog.lpad(v_number::text, GREATEST(6, length(v_number::text)), '0');
END;
$function$;
REVOKE ALL ON FUNCTION public.reserve_next_product_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_next_product_code() TO authenticated;

COMMIT;
