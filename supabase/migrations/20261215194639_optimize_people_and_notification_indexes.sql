BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS idx_people_employee_active_email_trgm
  ON public.people USING gin (email gin_trgm_ops)
  WHERE (person_type = 'employees'::text) AND ((deleted IS NULL) OR (deleted = false));

CREATE INDEX IF NOT EXISTS idx_people_active_phone_trgm
  ON public.people USING gin (phone gin_trgm_ops)
  WHERE ((deleted IS NULL) OR (deleted = false)) AND (phone IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_products_active_live
  ON public.products (id)
  WHERE (active IS TRUE AND deleted_at IS NULL);

CREATE INDEX IF NOT EXISTS idx_product_variations_zero_stock_product_id
  ON public.product_variations (product_id)
  WHERE (stock = 0 OR stock IS NULL);

CREATE INDEX IF NOT EXISTS idx_desire_matches_unnotified_product
  ON public.desire_matches (product_id)
  WHERE (notified IS FALSE);

CREATE INDEX IF NOT EXISTS idx_inventory_moves_audit_observation_date
  ON public.inventory_moves (date DESC, id)
  WHERE (observation LIKE '%inventoryAudit%');

CREATE INDEX IF NOT EXISTS idx_orders_scheduled_active
  ON public.orders (order_type, id)
  WHERE (status = 'scheduled'::text AND COALESCE(deleted, false) = false);

COMMIT;

ANALYZE public.people;
ANALYZE public.products;
ANALYZE public.product_variations;
ANALYZE public.desire_matches;
ANALYZE public.inventory_moves;
ANALYZE public.orders;
