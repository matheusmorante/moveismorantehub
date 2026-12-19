-- SCE-519: Activate partial unique index orders_order_index_unique in assign_order_index(),
-- replace double to_jsonb(NEW) with single jsonb_build_object('order_data', NEW.order_data),
-- and pin search_path = ''. Preserves exact NULL behavior of !~ regex check.
CREATE OR REPLACE FUNCTION public.assign_order_index()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  assigned_index bigint;
  test_identity jsonb;
  v_order_row_json jsonb;
  v_raw_index text;
BEGIN
  v_order_row_json := pg_catalog.jsonb_build_object('order_data', NEW.order_data);
  IF public.test_artifact_is_test(v_order_row_json) THEN
    test_identity := public.test_artifact_identity(public.test_artifact_data(v_order_row_json));
    IF test_identity IS NOT NULL THEN
      NEW.order_index := NULL;
      NEW.order_number := 'T-' || NEW.id::text;
      NEW.order_data := COALESCE(NEW.order_data, '{}'::jsonb) - 'orderIndex' - 'orderNumber';
    END IF;
    -- Invalid test identities are rejected by the following guard trigger.
    -- Return without advancing the commercial sequence in either case.
    RETURN NEW;
  END IF;

  v_raw_index := NEW.order_data ->> 'orderIndex';
  IF v_raw_index !~ '^[1-9][0-9]{0,5}$'
     OR EXISTS (
       SELECT 1
         FROM public.orders
        WHERE order_data ->> 'orderIndex' = v_raw_index
          AND (order_data ->> 'orderIndex') ~ '^[1-9][0-9]{0,5}$'
     ) THEN
    assigned_index := pg_catalog.nextval('public.order_index_sequence');
    NEW.order_index := assigned_index;
    NEW.order_number := assigned_index::text;
    NEW.order_data := pg_catalog.jsonb_set(
      COALESCE(NEW.order_data, '{}'::jsonb),
      '{orderIndex}',
      pg_catalog.to_jsonb(assigned_index)
    );
  END IF;

  RETURN NEW;
END;
$function$;

-- SCE-520: Pin search_path = '' on fn_generate_sku_prefix(text) and
-- calculate_withdrawal_unit_cost(uuid, uuid, timestamptz) (schema-qualifying inventory_moves).
CREATE OR REPLACE FUNCTION public.fn_generate_sku_prefix(p_description text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    first_word TEXT;
    prefix TEXT := '';
BEGIN
    first_word := pg_catalog.split_part(pg_catalog.btrim(p_description), ' ', 1);
    first_word := pg_catalog.regexp_replace(first_word, '[^a-zA-Z0-9]', '', 'g');

    IF pg_catalog.length(first_word) >= 3 THEN
        prefix := pg_catalog.upper(pg_catalog.substr(first_word, 1, 3));
    ELSE
        prefix := pg_catalog.upper(pg_catalog.rpad(first_word, 3, 'X'));
    END IF;

    RETURN prefix;
END;
$function$;

CREATE OR REPLACE FUNCTION public.calculate_withdrawal_unit_cost(p_product_id uuid, p_variation_id uuid, p_date timestamp with time zone)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_avg_cost NUMERIC;
  v_next_cost NUMERIC;
BEGIN
  IF p_variation_id IS NOT NULL THEN
    SELECT pg_catalog.avg(unit_cost) INTO v_avg_cost
    FROM public.inventory_moves
    WHERE product_id = p_product_id::text
      AND variation_id = p_variation_id::text
      AND type = 'entry'
      AND date < p_date
      AND unit_cost IS NOT NULL AND unit_cost > 0;
  ELSE
    SELECT pg_catalog.avg(unit_cost) INTO v_avg_cost
    FROM public.inventory_moves
    WHERE product_id = p_product_id::text
      AND variation_id IS NULL
      AND type = 'entry'
      AND date < p_date
      AND unit_cost IS NOT NULL AND unit_cost > 0;
  END IF;

  IF v_avg_cost IS NOT NULL AND v_avg_cost > 0 THEN
    RETURN pg_catalog.round(v_avg_cost, 2);
  END IF;

  IF p_variation_id IS NOT NULL THEN
    SELECT unit_cost INTO v_next_cost
    FROM public.inventory_moves
    WHERE product_id = p_product_id::text
      AND variation_id = p_variation_id::text
      AND type = 'entry'
      AND date >= p_date
      AND unit_cost IS NOT NULL AND unit_cost > 0
    ORDER BY date ASC
    LIMIT 1;
  ELSE
    SELECT unit_cost INTO v_next_cost
    FROM public.inventory_moves
    WHERE product_id = p_product_id::text
      AND variation_id IS NULL
      AND type = 'entry'
      AND date >= p_date
      AND unit_cost IS NOT NULL AND unit_cost > 0
    ORDER BY date ASC
    LIMIT 1;
  END IF;

  RETURN COALESCE(pg_catalog.round(v_next_cost, 2), 0);
END;
$function$;
