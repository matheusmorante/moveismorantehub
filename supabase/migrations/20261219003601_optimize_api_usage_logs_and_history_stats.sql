-- SCE-514: Partial covering index for AI quota/usage lookups on api_usage_logs
-- (status='SUCCESS' AND provider IN ('gemini','openai') AND created_at >= ...)
CREATE INDEX IF NOT EXISTS idx_api_usage_logs_ai_success_created_at
  ON public.api_usage_logs (provider, created_at DESC)
  INCLUDE (id, cost_estimated)
  WHERE status = 'SUCCESS';

-- SCE-515: Enable timely autovacuum/autoanalyze on tables with last_autoanalyze IS NULL
-- and 100x-10000x skewed n_live_tup estimates.
ALTER TABLE public.api_usage_logs SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 50,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 50,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 50
);
ALTER TABLE public.order_status_history SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 50,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 50,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 50
);
ALTER TABLE public.ncm_change_events SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 50,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 50
);
ALTER TABLE public.app_notifications SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 25,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.inventory_moves SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 25,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ANALYZE public.api_usage_logs;
ANALYZE public.order_status_history;
ANALYZE public.ncm_change_events;
ANALYZE public.app_notifications;
ANALYZE public.inventory_moves;
