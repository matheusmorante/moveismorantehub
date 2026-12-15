BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

ALTER TABLE public.whatsapp_messages
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.order_payments
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.orders
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.product_variations
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.people
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.nfe_documents
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

ALTER TABLE public.app_notifications
  SET (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.05,
    autovacuum_analyze_threshold = 25
  );

COMMIT;

ANALYZE public.whatsapp_messages;
ANALYZE public.order_payments;
ANALYZE public.nfe_documents;
ANALYZE public.app_notifications;
