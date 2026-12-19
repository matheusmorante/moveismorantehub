-- SCE-504: Evita to_jsonb(OLD/NEW) e curto-circuita refresh_dashboard_metric_day
-- em UPDATEs de public.orders que nao alteram entradas das metricas diarias.
CREATE OR REPLACE FUNCTION public.refresh_dashboard_metrics_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old_test boolean := true;
  v_new_test boolean := true;
  v_old_affects_metrics boolean := false;
  v_new_affects_metrics boolean := false;
  v_old_status text;
  v_new_status text;
  v_old_type text;
  v_new_type text;
  v_old_day date;
  v_new_day date;
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.id IS NOT DISTINCT FROM NEW.id
     AND OLD.deleted IS NOT DISTINCT FROM NEW.deleted
     AND OLD.status IS NOT DISTINCT FROM NEW.status
     AND OLD.order_type IS NOT DISTINCT FROM NEW.order_type
     AND OLD.total_amount IS NOT DISTINCT FROM NEW.total_amount
     AND OLD.created_at IS NOT DISTINCT FROM NEW.created_at
     AND OLD.order_data IS NOT DISTINCT FROM NEW.order_data THEN
    RETURN NEW;
  END IF;

  IF TG_OP <> 'INSERT' THEN
    v_old_status := pg_catalog.lower(COALESCE(OLD.status, OLD.order_data->>'status', ''));
    v_old_type := pg_catalog.lower(COALESCE(OLD.order_data->>'orderType', OLD.order_type, 'sale'));
    v_old_affects_metrics := NOT COALESCE(OLD.deleted, false)
      AND (
        (v_old_status IN ('scheduled', 'fulfilled') AND v_old_type IN ('sale', 'showroom'))
        OR (v_old_status = 'fulfilled' AND v_old_type = 'return')
      );

    IF v_old_affects_metrics THEN
      v_old_test := public.is_nfe_hml_test_order(OLD.id, OLD.status, OLD.deleted, OLD.order_data)
        OR public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', OLD.order_data));
      IF NOT v_old_test THEN
        v_old_day := public.parse_order_metric_date(OLD.order_data->>'date', OLD.created_at);
      END IF;
    END IF;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    v_new_status := pg_catalog.lower(COALESCE(NEW.status, NEW.order_data->>'status', ''));
    v_new_type := pg_catalog.lower(COALESCE(NEW.order_data->>'orderType', NEW.order_type, 'sale'));
    v_new_affects_metrics := NOT COALESCE(NEW.deleted, false)
      AND (
        (v_new_status IN ('scheduled', 'fulfilled') AND v_new_type IN ('sale', 'showroom'))
        OR (v_new_status = 'fulfilled' AND v_new_type = 'return')
      );

    IF v_new_affects_metrics THEN
      v_new_test := public.is_nfe_hml_test_order(NEW.id, NEW.status, NEW.deleted, NEW.order_data)
        OR public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', NEW.order_data));
      IF NOT v_new_test THEN
        v_new_day := public.parse_order_metric_date(NEW.order_data->>'date', NEW.created_at);
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE'
     AND v_old_affects_metrics
     AND v_new_affects_metrics
     AND NOT v_old_test
     AND NOT v_new_test
     AND v_old_day IS NOT NULL
     AND v_new_day = v_old_day
     AND OLD.total_amount IS NOT DISTINCT FROM NEW.total_amount
     AND (OLD.order_data #> '{paymentsSummary,totalOrderValue}')
         IS NOT DISTINCT FROM (NEW.order_data #> '{paymentsSummary,totalOrderValue}')
     AND (OLD.order_data -> 'items') IS NOT DISTINCT FROM (NEW.order_data -> 'items')
     AND v_old_status IS NOT DISTINCT FROM v_new_status
     AND v_old_type IS NOT DISTINCT FROM v_new_type THEN
    RETURN NEW;
  END IF;

  IF TG_OP <> 'INSERT' AND v_old_affects_metrics AND NOT v_old_test AND v_old_day IS NOT NULL THEN
    PERFORM public.refresh_dashboard_metric_day(v_old_day);
  END IF;

  IF TG_OP <> 'DELETE' AND v_new_affects_metrics AND NOT v_new_test AND v_new_day IS NOT NULL THEN
    IF NOT v_old_affects_metrics OR v_old_test OR v_new_day IS DISTINCT FROM v_old_day THEN
      PERFORM public.refresh_dashboard_metric_day(v_new_day);
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- SCE-505: Guarda as 4 chamadas jsonb_set com IS DISTINCT FROM para evitar
-- copias/re-TOAST redundantes de order_data e fixa search_path vazio.
CREATE OR REPLACE FUNCTION public.sync_order_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  -- Se o cliente enviou order_data (formato legado ou com snapshots):
  IF NEW.order_data IS NOT NULL AND pg_catalog.jsonb_typeof(NEW.order_data) = 'object' THEN
    -- 1. Colunas físicas: priorizam o valor normalizado passado no UPDATE/INSERT; se nulo, extrai do JSONB
    NEW.order_number := COALESCE(NEW.order_number, NEW.id::text);
    NEW.order_index := COALESCE(
      NEW.order_index,
      CASE WHEN (NEW.order_data->>'orderIndex') ~ '^[0-9]+$' THEN (NEW.order_data->>'orderIndex')::integer ELSE NULL END
    );
    NEW.status := COALESCE(NEW.status, NEW.order_data->>'status', 'draft');
    NEW.order_type := COALESCE(NEW.order_type, NEW.order_data->>'orderType', NEW.order_data->>'order_type', 'sale');
    NEW.customer_id := COALESCE(NEW.customer_id, NEW.order_data->'customerData'->>'id');
    NEW.customer_name := COALESCE(NULLIF(NEW.customer_name, ''), NEW.order_data->'customerData'->>'fullName');
    NEW.seller_name := COALESCE(NEW.seller_name, NEW.order_data->>'seller');

    -- Busca automática do seller_id a partir da tabela profiles caso ainda não informado
    IF NEW.seller_id IS NULL AND NEW.seller_name IS NOT NULL THEN
      SELECT id INTO NEW.seller_id
      FROM public.profiles
      WHERE pg_catalog.lower(pg_catalog.btrim(first_name || ' ' || COALESCE(last_name, '')))
            = pg_catalog.lower(pg_catalog.btrim(NEW.seller_name))
      LIMIT 1;
    END IF;

    NEW.items := COALESCE(NEW.items, NEW.order_data->'items', '[]'::jsonb);
    NEW.total_amount := COALESCE(NEW.total_amount, (NEW.order_data->'paymentsSummary'->>'totalOrderValue')::numeric, 0);
    NEW.payment_method := COALESCE(NEW.payment_method, NEW.order_data->'payments'->0->>'method');
    NEW.channel := COALESCE(NEW.channel, NEW.order_data->>'channel', 'Catálogo Digital');
    NEW.scheduled_date := COALESCE(
      NEW.scheduled_date,
      CASE WHEN (NEW.order_data#>>'{shipping,scheduling,date}') ~ '^\d{4}-\d{2}-\d{2}$'
           THEN (NEW.order_data#>>'{shipping,scheduling,date}')::date ELSE NULL END
    );
    NEW.delivery_method := COALESCE(NEW.delivery_method, NEW.order_data#>>'{shipping,deliveryMethod}', NEW.order_data->>'deliveryMethod');
    NEW.delivery_status := COALESCE(NEW.delivery_status, NEW.order_data->>'deliveryStatus');
    NEW.deleted := COALESCE(NEW.deleted, (NEW.order_data->>'deleted')::boolean, false);
    NEW.stock_processed := COALESCE(NEW.stock_processed, (NEW.order_data->>'stockProcessed')::boolean, false);

    -- 2. Sincronização server-side do JSONB (somente quando divergir, evitando copias/re-TOAST)
    IF NEW.order_data->'status' IS DISTINCT FROM pg_catalog.to_jsonb(NEW.status) THEN
      NEW.order_data := pg_catalog.jsonb_set(NEW.order_data, '{status}', pg_catalog.to_jsonb(NEW.status), true);
    END IF;
    IF NEW.order_data->'orderType' IS DISTINCT FROM pg_catalog.to_jsonb(NEW.order_type) THEN
      NEW.order_data := pg_catalog.jsonb_set(NEW.order_data, '{orderType}', pg_catalog.to_jsonb(NEW.order_type), true);
    END IF;
    IF NEW.order_index IS NOT NULL THEN
      IF NEW.order_data->'orderIndex' IS DISTINCT FROM pg_catalog.to_jsonb(NEW.order_index) THEN
        NEW.order_data := pg_catalog.jsonb_set(NEW.order_data, '{orderIndex}', pg_catalog.to_jsonb(NEW.order_index), true);
      END IF;
      IF NEW.order_data->'orderNumber' IS DISTINCT FROM pg_catalog.to_jsonb(NEW.order_index) THEN
        NEW.order_data := pg_catalog.jsonb_set(NEW.order_data, '{orderNumber}', pg_catalog.to_jsonb(NEW.order_index), true);
      END IF;
    END IF;
  ELSE
    -- Se o cliente enviou apenas colunas estruturadas (sem order_data):
    NEW.order_number := COALESCE(NEW.order_number, NEW.id::text);
    NEW.status := COALESCE(NEW.status, 'draft');
    NEW.order_type := COALESCE(NEW.order_type, 'sale');
    NEW.total_amount := COALESCE(NEW.total_amount, 0);
    NEW.deleted := COALESCE(NEW.deleted, false);
    NEW.stock_processed := COALESCE(NEW.stock_processed, false);
  END IF;

  RETURN NEW;
END;
$function$;
