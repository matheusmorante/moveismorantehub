-- SCE-512: Covering indexes for get_dashboard_digital_catalog_metrics (recent_events + historical_totals)
CREATE INDEX IF NOT EXISTS idx_product_analytics_created_at_cover
  ON public.product_analytics (created_at, event_type)
  INCLUDE (product_id, visitor_id);

CREATE INDEX IF NOT EXISTS idx_product_analytics_product_view_cover
  ON public.product_analytics (product_id, visitor_id)
  WHERE event_type = 'product_view' AND product_id IS NOT NULL;

ANALYZE public.product_analytics;
