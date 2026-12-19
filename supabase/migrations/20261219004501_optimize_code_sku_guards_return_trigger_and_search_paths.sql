-- SCE-521: Non-unique partial index for all normalized product codes (including legacy excluded codes)
CREATE INDEX IF NOT EXISTS idx_products_normalized_code
  ON public.products (upper(btrim(code)))
  WHERE (code IS NOT NULL AND btrim(code) <> '');

-- Activate idx_products_normalized_code and product_variations_normalized_sku_unique_idx
-- inside guard_product_commercial_code and guard_variation_commercial_sku
CREATE OR REPLACE FUNCTION public.guard_product_commercial_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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

  IF EXISTS (
       SELECT 1 FROM public.products AS p
       WHERE p.id IS DISTINCT FROM NEW.id
         AND p.code IS NOT NULL AND btrim(p.code) <> ''
         AND upper(btrim(p.code)) = v_code
     )
     OR EXISTS (
       SELECT 1 FROM public.product_variations AS v
       WHERE v.product_id IS DISTINCT FROM NEW.id
         AND v.sku IS NOT NULL AND btrim(v.sku) <> ''
         AND upper(btrim(v.sku)) = v_code
     ) THEN
    RAISE EXCEPTION 'O código % já está em uso por outro produto ou variação.', NEW.code USING ERRCODE = '23505';
  END IF;
  PERFORM public.advance_product_code_sequence(NEW.code);
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_variation_commercial_sku()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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

  IF EXISTS (
       SELECT 1 FROM public.products AS p
       WHERE p.id IS DISTINCT FROM NEW.product_id
         AND p.code IS NOT NULL AND btrim(p.code) <> ''
         AND upper(btrim(p.code)) = v_sku
     )
     OR EXISTS (
       SELECT 1 FROM public.product_variations AS v
       WHERE v.id IS DISTINCT FROM NEW.id
         AND v.sku IS NOT NULL AND btrim(v.sku) <> ''
         AND upper(btrim(v.sku)) = v_sku
     ) THEN
    RAISE EXCEPTION 'O SKU % já está em uso por outro produto ou variação.', NEW.sku USING ERRCODE = '23505';
  END IF;
  PERFORM public.advance_product_code_sequence(NEW.sku);
  RETURN NEW;
END;
$function$;

-- SCE-522: Eliminate full-row to_jsonb(NEW) in enqueue_return_fiscal_emission_job()
CREATE OR REPLACE FUNCTION public.enqueue_return_fiscal_emission_job()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF NEW.order_type <> 'return'
     OR NEW.status <> 'fulfilled'
     OR COALESCE(NEW.deleted, false)
     OR public.is_nfe_hml_test_order(NEW.id, NEW.status, NEW.deleted, NEW.order_data)
     OR public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', NEW.order_data)) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.order_type = 'return'
     AND OLD.status = 'fulfilled' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.nfe_return_fiscal_emission_jobs (return_order_id)
  VALUES (NEW.id)
  ON CONFLICT (return_order_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- SCE-523: Pin search_path = '' on record_api_usage_atomic (SECURITY DEFINER),
-- next_order_index(), parse_order_metric_date(), and trg_auto_generate_sku().
CREATE OR REPLACE FUNCTION public.record_api_usage_atomic(
  p_provider text,
  p_service text,
  p_operation text,
  p_units numeric,
  p_status text,
  p_http_status integer,
  p_module_source text,
  p_environment text,
  p_cost_estimated numeric,
  p_cache_hit boolean,
  p_response_time_ms integer,
  p_request_id text,
  p_error_message text
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_log_id UUID;
    v_date DATE := CURRENT_DATE;
    v_is_success INT := CASE WHEN p_status = 'SUCCESS' THEN 1 ELSE 0 END;
    v_is_error INT := CASE WHEN p_status IN ('ERROR', 'RATE_LIMITED') THEN 1 ELSE 0 END;
    v_is_blocked INT := CASE WHEN p_status IN ('BLOCKED_BY_INTERNAL_LIMIT', 'CIRCUIT_BROKEN') THEN 1 ELSE 0 END;
    v_is_cache_hit INT := CASE WHEN p_cache_hit THEN 1 ELSE 0 END;
BEGIN
    INSERT INTO public.api_usage_logs (
        provider, service, operation, units, status, http_status,
        module_source, environment, cost_estimated, cache_hit,
        response_time_ms, request_id, error_message, created_at
    ) VALUES (
        p_provider, p_service, p_operation, p_units, p_status, p_http_status,
        p_module_source, p_environment, p_cost_estimated, p_cache_hit,
        p_response_time_ms, p_request_id, p_error_message, pg_catalog.now()
    ) RETURNING id INTO v_log_id;

    INSERT INTO public.api_usage_daily (
        usage_date, provider, service, environment,
        total_requests, success_requests, error_requests, blocked_requests,
        cache_hits, total_units, estimated_cost, updated_at
    ) VALUES (
        v_date, p_provider, p_service, p_environment,
        1, v_is_success, v_is_error, v_is_blocked,
        v_is_cache_hit, p_units, p_cost_estimated, pg_catalog.now()
    )
    ON CONFLICT (usage_date, provider, service, environment) DO UPDATE SET
        total_requests = public.api_usage_daily.total_requests + 1,
        success_requests = public.api_usage_daily.success_requests + v_is_success,
        error_requests = public.api_usage_daily.error_requests + v_is_error,
        blocked_requests = public.api_usage_daily.blocked_requests + v_is_blocked,
        cache_hits = public.api_usage_daily.cache_hits + v_is_cache_hit,
        total_units = public.api_usage_daily.total_units + p_units,
        estimated_cost = public.api_usage_daily.estimated_cost + p_cost_estimated,
        updated_at = pg_catalog.now();

    RETURN v_log_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.next_order_index()
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  SELECT pg_catalog.nextval('public.order_index_sequence')::integer;
$function$;

CREATE OR REPLACE FUNCTION public.parse_order_metric_date(raw_date text, fallback_date timestamp with time zone)
 RETURNS date
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
    v_clean text := pg_catalog.btrim(COALESCE(raw_date, ''));
BEGIN
    IF v_clean = '' THEN
        RETURN COALESCE(fallback_date, pg_catalog.now())::date;
    END IF;

    IF v_clean ~ '^\d{4}-\d{2}-\d{2}' THEN
        BEGIN
            RETURN (pg_catalog.substr(v_clean, 1, 10))::date;
        EXCEPTION WHEN OTHERS THEN
            RETURN COALESCE(fallback_date, pg_catalog.now())::date;
        END;
    END IF;

    IF v_clean ~ '^\d{2}/\d{2}/\d{4}' THEN
        BEGIN
            RETURN pg_catalog.to_date(pg_catalog.substr(v_clean, 1, 10), 'DD/MM/YYYY');
        EXCEPTION WHEN OTHERS THEN
            RETURN COALESCE(fallback_date, pg_catalog.now())::date;
        END;
    END IF;

    BEGIN
        RETURN (v_clean::timestamptz)::date;
    EXCEPTION WHEN OTHERS THEN
        RETURN COALESCE(fallback_date, pg_catalog.now())::date;
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_auto_generate_sku()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    v_prefix TEXT;
    v_next_num INT;
BEGIN
    IF NEW.code IS NULL OR NEW.code = '' OR NEW.code LIKE '%-' THEN
        v_prefix := public.fn_generate_sku_prefix(NEW.description);

        SELECT COALESCE(MAX(NULLIF(pg_catalog.regexp_replace(pg_catalog.substr(code, 5, 6), '[^0-9]', '', 'g'), '')::INT), 0) + 1
        INTO v_next_num
        FROM public.products
        WHERE code LIKE v_prefix || '-%';

        NEW.code := v_prefix || '-' || pg_catalog.lpad(v_next_num::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$function$;
