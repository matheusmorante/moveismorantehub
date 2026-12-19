-- SCE-512b: Enable faster insert-triggered autovacuum on append-only product_analytics
-- so visibility map stays updated and new covering Index Only Scans avoid Heap Fetches.
ALTER TABLE public.product_analytics SET (
  autovacuum_vacuum_insert_scale_factor = 0.05,
  autovacuum_vacuum_insert_threshold = 25,
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_vacuum_threshold = 25
);
