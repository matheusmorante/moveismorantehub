SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

CREATE INDEX IF NOT EXISTS idx_products_slug_pattern
  ON public.products (slug text_pattern_ops)
  WHERE slug IS NOT NULL;

ALTER TABLE public.dashboard_sales_daily SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ALTER TABLE public.nfe_outbound_attempts SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ALTER TABLE public.attribute_values SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ANALYZE public.products;
ANALYZE public.dashboard_sales_daily;
ANALYZE public.nfe_outbound_attempts;
ANALYZE public.attribute_values;
