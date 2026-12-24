BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.credit_applications
  ADD COLUMN IF NOT EXISTS document_type text CHECK (document_type IS NULL OR length(document_type) <= 60),
  ALTER COLUMN occupation DROP NOT NULL;

GRANT INSERT (document_type) ON public.credit_applications TO anon, authenticated;
GRANT UPDATE (document_type) ON public.credit_applications TO authenticated;

COMMIT;
