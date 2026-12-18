# Definições anteriores das métricas dos pedidos

Referência para reversão seletiva de [SCE-483](roadmap-otimizacao-consumo-supabase.md#sce-483--custo-diário-por-pedido) e [SCE-484](roadmap-otimizacao-consumo-supabase.md#sce-484--contribuição-de-vendas-no-painel). As funções são independentes. Este documento fica fora das migrations.

Antes de restaurar uma delas, conferir o projeto, histórico, contrato, proprietário, permissões e a impressão do corpo instalado. Se houver alteração posterior, reconciliar o código primeiro. Usar uma nova migration com verificação da versão de origem, restrita à função correspondente. Após aplicar, comparar novamente a definição e os privilégios. As impressões abaixo usam MD5 de `pg_proc.prosrc` com quebras LF. Nenhum recálculo histórico é necessário para reverter a implementação.

## Custo diário

A [versão 20261217185304](../../supabase/migrations/20261217185304_aggregate_dashboard_item_costs_per_order.sql) instalou `2f8b29474cd103a36af0f4fec5e641d8`. O corpo anterior reproduz `a82c9d79a3b88f857d91436bfed5f665`.

```sql
CREATE OR REPLACE FUNCTION public.refresh_dashboard_metric_day(p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_revenue numeric(14,2) := 0;
  v_cost numeric(14,2) := 0;
  v_orders integer := 0;
  v_without_cost integer := 0;
BEGIN
  WITH normalized AS (
    SELECT
      o.id,
      o.status,
      lower(COALESCE(o.order_data->>'orderType', o.order_type, 'sale')) AS order_type,
      public.parse_order_metric_date(o.order_data->>'date', o.created_at) AS metric_date,
      COALESCE(
        NULLIF(o.order_data #>> '{paymentsSummary,totalOrderValue}', '')::numeric,
        COALESCE(o.total_amount, 0)
      ) AS order_value,
      COALESCE(o.order_data->'items', '[]'::jsonb) AS items,
      COALESCE(o.deleted, false) AS deleted,
      o.order_data
    FROM public.orders o
  ), eligible AS (
    SELECT *,
      CASE
        WHEN lower(COALESCE(status, order_data->>'status', '')) IN ('scheduled', 'fulfilled')
          AND order_type IN ('sale', 'showroom') THEN 1
        WHEN lower(COALESCE(status, order_data->>'status', '')) = 'fulfilled'
          AND order_type = 'return' THEN -1
        ELSE 0
      END AS revenue_factor
    FROM normalized
    WHERE NOT deleted
      AND metric_date = p_day
      AND NOT public.is_nfe_hml_test_order(id, status, deleted, order_data)
      AND NOT public.test_artifact_is_test(jsonb_build_object('order_data', order_data))
  ), item_costs AS (
    SELECT
      e.id,
      e.revenue_factor,
      COALESCE(SUM(
        COALESCE(NULLIF(item->>'quantity', '')::numeric, 0) *
        COALESCE(NULLIF(COALESCE(item->>'unitCost', item->>'costPrice'), '')::numeric, 0)
      ) FILTER (WHERE COALESCE(item->>'isTemporaryProduct', 'false') <> 'true'
          AND item->>'productId' IS NOT NULL), 0) AS order_cost,
      COUNT(*) FILTER (
        WHERE COALESCE(item->>'isTemporaryProduct', 'false') <> 'true'
          AND item->>'productId' IS NOT NULL
          AND COALESCE(item->>'unitCost', item->>'costPrice') IS NULL
      ) AS missing_cost
    FROM eligible e
    LEFT JOIN LATERAL jsonb_array_elements(e.items) item ON true
    WHERE e.revenue_factor <> 0
    GROUP BY e.id, e.revenue_factor
  )
  SELECT
    COALESCE(SUM(e.order_value * e.revenue_factor), 0),
    COALESCE(SUM(c.order_cost * e.revenue_factor), 0),
    COUNT(*) FILTER (WHERE e.revenue_factor = 1),
    COALESCE(SUM(c.missing_cost), 0)
  INTO v_revenue, v_cost, v_orders, v_without_cost
  FROM eligible e
  LEFT JOIN item_costs c ON c.id = e.id
  WHERE e.revenue_factor <> 0;

  INSERT INTO public.dashboard_daily_metrics(metric_date, revenue, orders, cost, profit, items_without_cost, updated_at)
  VALUES (p_day, v_revenue, v_orders, v_cost, v_revenue - v_cost, v_without_cost, now())
  ON CONFLICT (metric_date) DO UPDATE SET
    revenue = EXCLUDED.revenue,
    orders = EXCLUDED.orders,
    cost = EXCLUDED.cost,
    profit = EXCLUDED.profit,
    items_without_cost = EXCLUDED.items_without_cost,
    updated_at = now();
END;
$function$;
```

## Contribuição por pedido

A [versão 20261218114742](../../supabase/migrations/20261218114742_reuse_dashboard_sales_eligibility_and_effective_time.sql) instalou `e60643533a4987bde7051f9254ff70d2`. O corpo anterior reproduz `169d4fe68da58c1e6b37e9903f4f7967`. O tipo do parâmetro foi qualificado com o schema `public`.

```sql
CREATE OR REPLACE FUNCTION public.dashboard_sales_contribution(p_order public.orders)
 RETURNS TABLE(occurred_at timestamp with time zone, metric_date date, revenue numeric, sale_count bigint, paid_revenue numeric)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  WITH normalized AS (
    SELECT public.dashboard_order_effective_at((p_order).order_data, (p_order).created_at) AS occurred_at,
      (public.dashboard_order_effective_at((p_order).order_data, (p_order).created_at)
        AT TIME ZONE 'America/Sao_Paulo')::date AS metric_date,
      pg_catalog.lower(pg_catalog.btrim(COALESCE(NULLIF((p_order).status, ''), 'draft'))) AS status,
      COALESCE(NULLIF((p_order).order_type, ''), 'sale') AS order_type,
      CASE WHEN (p_order).total_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN 0
        ELSE COALESCE((p_order).total_amount, 0) END AS amount,
      pg_catalog.lower(pg_catalog.btrim(COALESCE((p_order).marketing_origin, ''))) AS origin,
      NOT COALESCE((p_order).deleted, false)
        AND ((p_order).order_number IS NOT NULL OR (p_order).status IS NOT NULL)
        AND NOT public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', (p_order).order_data))
        AND NOT public.is_nfe_hml_test_order((p_order).id, (p_order).status, (p_order).deleted, (p_order).order_data)
        AND COALESCE((p_order).order_data #>> '{testArtifact,isTest}', 'false') <> 'true'
        AND COALESCE((p_order).id, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
        AND COALESCE((p_order).order_number, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)'
        AND COALESCE((p_order).customer_name, '') !~* '^[[:space:]]*(TEST_AUT_|NFEHML26P[0-9]*)|[[]?[[:space:]]*HML[[:space:]]*NF[[:space:]]*TEST([^[:alnum:]_]|$)' AS eligible
  ), fact AS (
    SELECT *, CASE
      WHEN eligible AND status IN ('scheduled', 'fulfilled') AND order_type IN ('sale', 'showroom') THEN 1
      WHEN eligible AND status = 'fulfilled' AND order_type = 'return' THEN -1
      ELSE 0 END AS factor
    FROM normalized
  )
  SELECT occurred_at, metric_date, factor * amount,
    CASE WHEN factor = 1 THEN 1::bigint ELSE 0::bigint END,
    CASE WHEN origin = 'paid' OR pg_catalog.strpos(origin, 'trafego') > 0
      OR pg_catalog.strpos(origin, 'tráfego') > 0 OR pg_catalog.strpos(origin, 'ads') > 0
      OR pg_catalog.strpos(origin, 'facebook') > 0 OR pg_catalog.strpos(origin, 'instagram') > 0
      OR pg_catalog.strpos(origin, 'google') > 0 THEN factor * amount ELSE 0 END
  FROM fact;
$function$;
```
