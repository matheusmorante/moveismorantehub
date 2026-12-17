BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

-- Partial covering indexes on public.orders to avoid TOAST order_data decoding on hot RPCs
CREATE INDEX IF NOT EXISTS idx_orders_live_drafts_non_test
  ON public.orders (id)
  INCLUDE (order_number, status, deleted)
  WHERE deleted IS NOT TRUE
    AND (status IS NULL OR pg_catalog.btrim(status) IN ('', 'draft'))
    AND NOT public.order_list_is_test(id, order_number, customer_name, notes, order_data);

CREATE INDEX IF NOT EXISTS idx_orders_erp_live_non_test_cover
  ON public.orders (order_type, (order_data ->> 'date'), created_at DESC, id)
  INCLUDE (status, order_number, customer_name, seller_name, total_amount, scheduled_date, delivery_method)
  WHERE deleted IS NOT TRUE
    AND NOT public.order_list_is_test(id, order_number, customer_name, notes, order_data)
    AND (order_number IS NOT NULL OR status IS NOT NULL);

-- Hot unindexed foreign keys identified by advisor and table telemetry
CREATE INDEX IF NOT EXISTS idx_whatsapp_ai_message_jobs_dispatch_id
  ON public.whatsapp_ai_message_jobs (dispatch_id)
  WHERE dispatch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_conversations_assigned_to
  ON public.whatsapp_conversations (assigned_to)
  WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_material_id
  ON public.products (material_id)
  WHERE material_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_opportunity_id
  ON public.products (opportunity_id)
  WHERE opportunity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_nfe_documents_related_return_order_id
  ON public.nfe_documents (related_return_order_id)
  WHERE related_return_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_product_supplier_codes_product_id
  ON public.product_supplier_codes (product_id);

CREATE INDEX IF NOT EXISTS idx_stock_unavailabilities_product_id
  ON public.stock_unavailabilities (product_id);

CREATE INDEX IF NOT EXISTS idx_stock_unavailabilities_variation_id
  ON public.stock_unavailabilities (variation_id)
  WHERE variation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_goods_receipts_supplier_id
  ON public.goods_receipts (supplier_id)
  WHERE supplier_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inbound_invoices_receipt_id
  ON public.inbound_invoices (receipt_id)
  WHERE receipt_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ncm_product_reviews_actor_id
  ON public.ncm_product_reviews (actor_id)
  WHERE actor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_nfe_document_events_requested_by
  ON public.nfe_document_events (requested_by)
  WHERE requested_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_nfe_operation_drafts_return_order_id
  ON public.nfe_operation_drafts (return_order_id)
  WHERE return_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_categories_parent_id
  ON public.categories (parent_id)
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_category_relationships_child_id
  ON public.category_relationships (child_id);

-- Refresh planner statistics for zeroed/stale hot tables
ANALYZE public.categories;
ANALYZE public.orders;
ANALYZE public.app_notifications;
ANALYZE public.products;
ANALYZE public.order_items;
ANALYZE public.inbound_invoice_items;
ANALYZE public.goods_receipts;
ANALYZE public.goods_receipt_items;
ANALYZE public.purchase_items;
ANALYZE public.purchases;
ANALYZE public.desire_matches;
ANALYZE public.product_supplier_codes;
ANALYZE public.stock_unavailabilities;
ANALYZE public.whatsapp_conversations;
ANALYZE public.whatsapp_ai_message_jobs;

COMMIT;
