BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DROP INDEX IF EXISTS public.idx_whatsapp_messages_api_id;
DROP INDEX IF EXISTS public.product_variations_merged_to_variation_id_idx;
DROP INDEX IF EXISTS public.idx_nfe_documents_chave_acesso;
DROP INDEX IF EXISTS public.idx_ncms_desc_unaccent_trgm;

COMMIT;
