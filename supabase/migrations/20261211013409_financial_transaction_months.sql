-- Return only the months needed by the finance selector, under the caller's RLS.
CREATE OR REPLACE FUNCTION public.get_financial_transaction_months(p_current_month date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT coalesce(pg_catalog.jsonb_agg(months.month ORDER BY months.month), '[]'::jsonb)
  FROM (
    SELECT DISTINCT pg_catalog.date_trunc('month', transaction_row.date::timestamp)::date AS month
    FROM public.financial_transactions AS transaction_row
    WHERE transaction_row.date < (
      pg_catalog.date_trunc('month', coalesce(p_current_month, CURRENT_DATE)::timestamp)
      + interval '1 month'
    )::date
  ) AS months;
$function$;

REVOKE ALL ON FUNCTION public.get_financial_transaction_months(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_financial_transaction_months(date) TO authenticated, service_role;

COMMENT ON FUNCTION public.get_financial_transaction_months(date)
  IS 'Months with financial transactions through the requested current month, respecting caller permissions.';
