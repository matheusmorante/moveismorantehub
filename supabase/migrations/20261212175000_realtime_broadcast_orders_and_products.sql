-- Infraestrutura Broadcast (realtime.send) para tirar carga de realtime.list_changes
-- sem quebrar clientes legados que ainda assinam postgres_changes.
-- Após aplicar esta migration, os clientes ERP/App podem migrar para canais privados
-- de Broadcast (mesmo padrão de inbound-invoice-list-refresh e app:notifications).

CREATE OR REPLACE FUNCTION private.broadcast_table_refresh()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_topic text := NULLIF(TG_ARGV[0], '');
BEGIN
  IF v_topic IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM realtime.send(
    pg_catalog.jsonb_build_object('table', TG_TABLE_NAME),
    'refresh',
    v_topic,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.broadcast_table_refresh()
  FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'realtime'
      AND tablename = 'messages'
      AND policyname = 'Authenticated users can receive erp operational refresh broadcasts'
  ) THEN
    CREATE POLICY "Authenticated users can receive erp operational refresh broadcasts"
      ON realtime.messages
      FOR SELECT
      TO authenticated
      USING (
        realtime.topic() = ANY (ARRAY[
          'erp-orders-refresh'::text,
          'erp-order-items-refresh'::text,
          'erp-stock-refresh'::text,
          'erp-desire-matches-refresh'::text
        ])
      );
  END IF;
END $$;

DROP TRIGGER IF EXISTS erp_orders_broadcast_refresh ON public.orders;
CREATE TRIGGER erp_orders_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.orders
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-orders-refresh');

DROP TRIGGER IF EXISTS erp_order_items_broadcast_refresh ON public.order_items;
CREATE TRIGGER erp_order_items_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.order_items
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-order-items-refresh');

DROP TRIGGER IF EXISTS erp_products_broadcast_refresh ON public.products;
CREATE TRIGGER erp_products_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.products
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-stock-refresh');

DROP TRIGGER IF EXISTS erp_product_variations_broadcast_refresh ON public.product_variations;
CREATE TRIGGER erp_product_variations_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.product_variations
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-stock-refresh');

DROP TRIGGER IF EXISTS erp_inventory_moves_broadcast_refresh ON public.inventory_moves;
CREATE TRIGGER erp_inventory_moves_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.inventory_moves
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-stock-refresh');

DROP TRIGGER IF EXISTS erp_desire_matches_broadcast_refresh ON public.desire_matches;
CREATE TRIGGER erp_desire_matches_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.desire_matches
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-desire-matches-refresh');
