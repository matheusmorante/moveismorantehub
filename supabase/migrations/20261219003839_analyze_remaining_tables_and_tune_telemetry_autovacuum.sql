-- SCE-517: Tune autovacuum/autoanalyze for remaining active append/update tables
ALTER TABLE public.whatsapp_messages SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 50,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.supabase_product_preview_telemetry SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.attribute_category_applications SET (
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);
ALTER TABLE public.category_attributes SET (
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

-- Refresh planner statistics on operational, catalog, and fiscal tables with last_autoanalyze IS NULL
ANALYZE public.attribute_category_applications;
ANALYZE public.category_attributes;
ANALYZE public.accounts_receivable;
ANALYZE public.delivery_summaries;
ANALYZE public.delivery_summary_audio_cache;
ANALYZE public.nfe_fiscal_snapshots;
ANALYZE public.nfe_operation_drafts;
ANALYZE public.nfe_operation_draft_lines;
ANALYZE public.nfe_document_items;
ANALYZE public.nfe_document_events;
ANALYZE public.nfe_order_edit_replacements;
ANALYZE public.nfe_order_edit_pending_reviews;
ANALYZE public.inbound_manifestation_events;
ANALYZE public.settings;
ANALYZE public.whatsapp_dispatches;
ANALYZE public.inventory_labels;
ANALYZE public.inventory_catalog_deletions;
ANALYZE public.financial_transactions;
ANALYZE public.label_layouts;
ANALYZE public.label_art_configs;
ANALYZE public.post_templates;
ANALYZE public.facebook_catalog_settings;
ANALYZE public.supabase_product_preview_telemetry;
