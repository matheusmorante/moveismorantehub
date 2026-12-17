SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE INDEX IF NOT EXISTS idx_people_live_phone_last8
  ON public.people (pg_catalog.right(pg_catalog.regexp_replace(phone, '[^0-9]', '', 'g'), 8))
  WHERE (deleted IS NULL OR deleted = false) AND NULLIF(phone, '') IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_search_unaccent_name_trgm
  ON public.products USING gin (public.immutable_unaccent(name) public.gin_trgm_ops)
  WHERE active = true AND deleted = false AND is_draft = false;

CREATE INDEX IF NOT EXISTS idx_products_search_unaccent_code_trgm
  ON public.products USING gin (public.immutable_unaccent(code) public.gin_trgm_ops)
  WHERE active = true AND deleted = false AND is_draft = false;

CREATE INDEX IF NOT EXISTS idx_products_search_unaccent_category_trgm
  ON public.products USING gin (public.immutable_unaccent(category) public.gin_trgm_ops)
  WHERE active = true AND deleted = false AND is_draft = false;

CREATE INDEX IF NOT EXISTS idx_product_variations_search_unaccent_name_trgm
  ON public.product_variations USING gin (public.immutable_unaccent(name) public.gin_trgm_ops)
  WHERE active = true;

CREATE INDEX IF NOT EXISTS idx_product_variations_search_unaccent_sku_trgm
  ON public.product_variations USING gin (public.immutable_unaccent(sku) public.gin_trgm_ops)
  WHERE active = true;

CREATE INDEX IF NOT EXISTS idx_attributes_normalized_unit_name
  ON public.attributes (
    pg_catalog.translate(
      pg_catalog.lower(pg_catalog.btrim(name)),
      'áàâãäéèêëíìîïóòôõöúùûüç',
      'aaaaaeeeeiiiiooooouuuuc'
    )
  )
  WHERE NULLIF(pg_catalog.btrim(unit), '') IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_order_id_item_index
  ON public.order_items (order_id, item_index, id);

ALTER TABLE public.order_items SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ALTER TABLE public.whatsapp_ai_message_jobs SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ALTER TABLE public.inventory_moves SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 25
);

ALTER TABLE public.supabase_telemetry SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 50,
  autovacuum_analyze_scale_factor = 0.05,
  autovacuum_analyze_threshold = 50
);

ANALYZE public.people;
ANALYZE public.products;
ANALYZE public.product_variations;
ANALYZE public.attributes;
ANALYZE public.order_items;
ANALYZE public.whatsapp_ai_message_jobs;
ANALYZE public.inventory_moves;
