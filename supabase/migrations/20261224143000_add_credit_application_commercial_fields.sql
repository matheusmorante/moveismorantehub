BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.credit_applications
  ADD COLUMN IF NOT EXISTS service_time text CHECK (service_time IS NULL OR length(service_time) <= 60),
  ADD COLUMN IF NOT EXISTS commercial_phone text CHECK (commercial_phone IS NULL OR length(commercial_phone) <= 30);

GRANT INSERT (service_time, commercial_phone) ON public.credit_applications TO anon, authenticated;
GRANT UPDATE (service_time, commercial_phone) ON public.credit_applications TO authenticated;

COMMIT;
