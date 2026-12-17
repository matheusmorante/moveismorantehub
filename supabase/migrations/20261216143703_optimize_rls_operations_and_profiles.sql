BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

ALTER POLICY "Enable all access for authenticated users" ON public.composition_variation_items
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "Enable all access for authenticated users" ON public.composition_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "Enable all access for authenticated users" ON public.compositions
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "dashboard_daily_metrics_read_authenticated" ON public.dashboard_daily_metrics
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND CASE
          WHEN COALESCE(pg_catalog.cardinality(p.roles), 0) > 0 THEN p.roles && ARRAY['administrator'::text, 'manager'::text]
          ELSE p.role = ANY (ARRAY['administrator'::text, 'manager'::text])
        END
    )
  );

ALTER POLICY "inbound_supplier_item_mapping_components_authenticated_read" ON public.inbound_supplier_item_mapping_components
  USING ((SELECT auth.uid()) IS NOT NULL);
ALTER POLICY "inbound_supplier_item_mappings_authenticated_read" ON public.inbound_supplier_item_mappings
  USING ((SELECT auth.uid()) IS NOT NULL);

ALTER POLICY "order_delivery_operations_insert" ON public.order_delivery_operations
  WITH CHECK (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  );
ALTER POLICY "order_delivery_operations_update" ON public.order_delivery_operations
  USING (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  )
  WITH CHECK (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  );

ALTER POLICY "Authenticated users can insert own profile" ON public.profiles
  WITH CHECK ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));
ALTER POLICY "Authenticated users can view own profile" ON public.profiles
  USING ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));
ALTER POLICY "Users update own profile or administrators" ON public.profiles
  USING ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()))
  WITH CHECK ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));

COMMIT;
