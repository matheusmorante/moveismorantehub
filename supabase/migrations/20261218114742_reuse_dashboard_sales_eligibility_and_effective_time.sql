-- Compute the effective time and eligibility once for each order,
-- including when a trigger asks for all five output fields.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.dashboard_sales_contribution(public.orders)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '169d4fe68da58c1e6b37e9903f4f7967'
      AND NOT p.prosecdef AND p.provolatile = 'i' AND NOT p.proisstrict AND p.proretset
      AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Recheck dashboard sales contribution and permissions';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.dashboard_sales_contribution(p_order public.orders)
 RETURNS TABLE(occurred_at timestamp with time zone, metric_date date, revenue numeric, sale_count bigint, paid_revenue numeric)
 LANGUAGE sql
 IMMUTABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
  WITH normalized AS (
    SELECT public.dashboard_order_effective_at(payload.body, (p_order).created_at) AS occurred_at,
      pg_catalog.lower(pg_catalog.btrim(COALESCE(NULLIF((p_order).status, ''), 'draft'))) AS status,
      COALESCE(NULLIF((p_order).order_type, ''), 'sale') AS order_type,
      CASE WHEN (p_order).total_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN 0
        ELSE COALESCE((p_order).total_amount, 0) END AS amount,
      pg_catalog.lower(pg_catalog.btrim(COALESCE((p_order).marketing_origin, ''))) AS origin,
      NOT COALESCE((p_order).deleted, false)
        AND ((p_order).order_number IS NOT NULL OR (p_order).status IS NOT NULL)
        AND NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', payload.body))
        AND NOT public.is_nfe_hml_test_order((p_order).id, (p_order).status, (p_order).deleted, payload.body)
        AND COALESCE(payload.body #>> '{testArtifact,isTest}', 'false') <> 'true'
        AND COALESCE((p_order).id, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
        AND COALESCE((p_order).order_number, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
        AND COALESCE((p_order).customer_name, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)' AS eligible
    -- Reuse the same decoded order for the date and all eligibility checks.
    FROM (SELECT (p_order).order_data #> '{}'::text[] AS body OFFSET 0) AS payload
    OFFSET 0
  ), fact AS (
    SELECT occurred_at, amount, origin, CASE
      WHEN eligible AND status IN ('scheduled', 'fulfilled') AND order_type IN ('sale', 'showroom') THEN 1
      WHEN eligible AND status = 'fulfilled' AND order_type = 'return' THEN -1
      ELSE 0 END AS factor
    FROM normalized
    -- Share the factor across revenue, count and paid revenue.
    OFFSET 0
  )
  SELECT occurred_at, (occurred_at AT TIME ZONE 'America/Sao_Paulo')::date, factor * amount,
    CASE WHEN factor = 1 THEN 1::bigint ELSE 0::bigint END,
    CASE WHEN origin = 'paid' OR pg_catalog.strpos(origin, 'trafego') > 0
      OR pg_catalog.strpos(origin, 'tráfego') > 0 OR pg_catalog.strpos(origin, 'ads') > 0
      OR pg_catalog.strpos(origin, 'facebook') > 0 OR pg_catalog.strpos(origin, 'instagram') > 0
      OR pg_catalog.strpos(origin, 'google') > 0 THEN factor * amount ELSE 0 END
  FROM fact;
$function$;
