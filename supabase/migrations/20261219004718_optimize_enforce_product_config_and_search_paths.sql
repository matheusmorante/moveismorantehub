-- SCE-524: Short-circuit administrators and project only settings.data -> 'rolePermissions'
-- (3,426 B wrapped vs 74,740 B full settings JSONB, -95.4%) on every products/product_variations write.
CREATE OR REPLACE FUNCTION public.enforce_product_config_for_save()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile_roles text[];
  v_legacy_role text;
  v_normalized_roles text[];
  v_settings jsonb;
  v_normalized_permission_roles jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Seu perfil não possui permissão para criar ou editar produtos.'
      USING ERRCODE = '42501';
  END IF;

  SELECT profile.roles, profile.role
    INTO v_profile_roles, v_legacy_role
    FROM public.profiles AS profile
   WHERE profile.id = v_user_id;

  v_profile_roles := pg_catalog.array_remove(
    pg_catalog.array_remove(COALESCE(v_profile_roles, ARRAY[]::text[]), 'pending'),
    NULL
  );
  IF pg_catalog.cardinality(v_profile_roles) = 0 THEN
    v_profile_roles := CASE
      WHEN v_legacy_role IS NOT NULL AND v_legacy_role <> 'pending'
        THEN ARRAY[v_legacy_role]
      ELSE ARRAY[]::text[]
    END;
  END IF;

  SELECT COALESCE(
    pg_catalog.array_agg(DISTINCT normalized.role),
    ARRAY[]::text[]
  )
    INTO v_normalized_roles
    FROM (
      SELECT CASE source.role
        WHEN 'admin' THEN 'administrator'
        WHEN 'master' THEN 'administrator'
        WHEN 'gerente' THEN 'manager'
        WHEN 'vendedor' THEN 'seller'
        WHEN 'entregador' THEN 'deliverer'
        WHEN 'driver' THEN 'deliverer'
        ELSE source.role
      END AS role
      FROM pg_catalog.unnest(v_profile_roles) AS source(role)
    ) AS normalized
   WHERE normalized.role = ANY(ARRAY[
     'administrator', 'manager', 'stockist', 'seller', 'deliverer', 'accountant'
   ]::text[]);

  -- inventory_batch_can_configure always returns true for administrators without reading settings.
  IF 'administrator' = ANY(v_normalized_roles) THEN
    RETURN NEW;
  END IF;

  SELECT CASE
    WHEN pg_catalog.jsonb_typeof(settings.data) IS DISTINCT FROM 'object' THEN 'null'::jsonb
    WHEN settings.data ? 'rolePermissions'
      THEN pg_catalog.jsonb_build_object('rolePermissions', settings.data -> 'rolePermissions')
    ELSE '{}'::jsonb
  END
    INTO v_settings
    FROM public.settings AS settings
   WHERE settings.id = 'app';
  IF NOT FOUND THEN
    v_settings := '{}'::jsonb;
  END IF;

  -- Match the shared permission resolver's legacy role aliases. Malformed
  -- explicit settings remain fail-closed in inventory_batch_can_configure.
  IF pg_catalog.jsonb_typeof(v_settings -> 'rolePermissions') = 'object'
     AND pg_catalog.jsonb_typeof(v_settings #> '{rolePermissions,productConfig}') = 'array'
     AND NOT EXISTS (
       SELECT 1
         FROM pg_catalog.jsonb_array_elements(
           v_settings #> '{rolePermissions,productConfig}'
         ) AS entry(value)
        WHERE pg_catalog.jsonb_typeof(entry.value) IS DISTINCT FROM 'string'
     ) THEN
    SELECT COALESCE(
      pg_catalog.jsonb_agg(pg_catalog.to_jsonb(normalized.role)),
      '[]'::jsonb
    )
      INTO v_normalized_permission_roles
      FROM (
        SELECT CASE source.role
          WHEN 'admin' THEN 'administrator'
          WHEN 'master' THEN 'administrator'
          WHEN 'gerente' THEN 'manager'
          WHEN 'vendedor' THEN 'seller'
          WHEN 'entregador' THEN 'deliverer'
          WHEN 'driver' THEN 'deliverer'
          ELSE source.role
        END AS role
        FROM pg_catalog.jsonb_array_elements_text(
          v_settings #> '{rolePermissions,productConfig}'
        ) AS source(role)
      ) AS normalized
     WHERE normalized.role = ANY(ARRAY[
       'administrator', 'manager', 'stockist', 'seller', 'deliverer', 'accountant'
     ]::text[]);

    v_settings := pg_catalog.jsonb_set(
      v_settings,
      '{rolePermissions,productConfig}',
      v_normalized_permission_roles,
      false
    );
  END IF;

  IF NOT public.inventory_batch_can_configure(
    v_normalized_roles,
    NULL::text,
    v_settings
  ) THEN
    RAISE EXCEPTION 'Seu perfil não possui permissão para criar ou editar produtos.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- SCE-525: Pin search_path = '' on sync_single_variation_after_product_change,
-- sync_single_variation_after_variation_change, and search_suppliers.
CREATE OR REPLACE FUNCTION public.sync_single_variation_after_product_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF pg_catalog.pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  PERFORM public.sync_single_variation_parent_data(NEW.id);
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_single_variation_after_variation_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF pg_catalog.pg_trigger_depth() > 1 THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  PERFORM public.sync_single_variation_parent_data(CASE WHEN TG_OP = 'DELETE' THEN OLD.product_id ELSE NEW.product_id END);
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.search_suppliers(p_query text, p_limit integer DEFAULT 15)
 RETURNS TABLE(id uuid, full_name text, trade_name text, document_number text, active boolean, type text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
    v_digits text;
    v_normalized text;
BEGIN
    v_digits := pg_catalog.regexp_replace(p_query, '\D', '', 'g');
    v_normalized := pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(p_query, '\', '\\'), '%', '\%'), '_', '\_');

    RETURN QUERY
    SELECT p.id, p.full_name, p.trade_name, p.document_number, p.active, p.person_type AS type
    FROM public.people p
    WHERE p.person_type = 'suppliers'
    AND p.deleted = false
    AND (
        (v_digits <> '' AND pg_catalog.regexp_replace(p.document_number, '\D', '', 'g') LIKE '%' || v_digits || '%')
        OR p.full_name ILIKE '%' || v_normalized || '%' ESCAPE '\'
        OR p.trade_name ILIKE '%' || v_normalized || '%' ESCAPE '\'
    )
    ORDER BY
        CASE
            WHEN v_digits <> '' AND pg_catalog.regexp_replace(p.document_number, '\D', '', 'g') = v_digits THEN 1
            WHEN p.full_name ILIKE v_normalized ESCAPE '\' THEN 2
            WHEN p.trade_name ILIKE v_normalized ESCAPE '\' THEN 3
            WHEN p.full_name ILIKE v_normalized || '%' ESCAPE '\' THEN 4
            WHEN p.trade_name ILIKE v_normalized || '%' ESCAPE '\' THEN 5
            ELSE 6
        END,
        p.full_name
    LIMIT p_limit;
END;
$function$;
