-- =============================================================================
-- REVISAO MANUAL: RLS (anon/public + politicas permissivas multiplas)
-- e funcoes SECURITY DEFINER executaveis por anon
-- Projeto Supabase operacional: hkoxhourxwlddgsfdgws (MoranteHub, sa-east-1, PG 17.6.1.113)
-- Data do levantamento ao vivo: 2026-12-18 (~21:20 BRT / 2026-12-19 UTC)
-- =============================================================================
-- AVISO CRITICO — LEIA ANTES DE QUALQUER ACAO:
--   1. ESTE ARQUIVO E SOMENTE PARA REVISAO MANUAL NO SQL EDITOR DO SUPABASE.
--   2. NADA NESTE ARQUIVO FOI EXECUTADO NO BANCO REMOTO.
--   3. NAO MOVER este arquivo para supabase/migrations/ (para nunca ser aplicado
--      automaticamente).
--   4. Todos os blocos de alteracao (DROP/CREATE POLICY, REVOKE/GRANT) estao
--      comentados com bloco SQL para que uma execucao acidental do arquivo
--      inteiro rode apenas as consultas de pre-checagem SOMENTE LEITURA (Secao 0).
--   5. Execute um bloco por vez apos revisar o impacto nos clientes listados,
--      sempre em janela controlada e testando os fluxos ERP / app / catalogo
--      digital / Edge Functions / API fiscal apos cada lote.
--   6. Politica de produto: nao ha CC-e no MoranteHub; nenhuma regra fiscal,
--      snapshot ou reserva de numeracao e alterada aqui sem revisao especifica.
--   7. Nao usar Supabase Local/Docker/CLI; manter idle_in_transaction_session_timeout <= 60s.
--
-- Baseline de advisors (pos SCE-507):
--   - health: 0
--   - performance: unindexed_foreign_keys=25 (0001), no_primary_key=1 (0004),
--     unused_index=117 (0005), multiple_permissive_policies=163 (0006)
--   - security: rls_enabled_no_policy=41 (0008), function_search_path_mutable=18 (0011),
--     extension_in_public=2 (0014), anon_security_definer_function_executable=10 (0028),
--     authenticated_security_definer_function_executable=103 (0029),
--     auth_leaked_password_protection=1
--
-- GUARDS DE ISOLAMENTO DO DASHBOARD (EXIGENCIAS QUE LEVANTAM SQLSTATE 55000!):
--   1. public.get_api_usage_summary_card_aggregates exige em AMBAS
--      public.api_usage_daily e public.api_usage_logs:
--        - NENHUMA policy RESTRICTIVE em SELECT/ALL;
--        - >= 1 policy PERMISSIVE em SELECT/ALL com 'authenticated' = ANY(roles)
--          e qual = 'true'.
--      -> Dropar APENAS a policy de anon; PRESERVAR a policy de authenticated!
--
--   2. public.get_dashboard_metrics exige:
--        - NENHUMA policy RESTRICTIVE em SELECT/ALL em orders e order_items;
--        - >= 1 policy PERMISSIVE em SELECT/ALL em public.orders com
--          'public' = ANY(roles) e qual = 'true';
--        - >= 1 policy PERMISSIVE em SELECT/ALL em public.order_items com
--          'authenticated' = ANY(roles) e qual = 'true'.
--      -> Em order_items, manter SELECT authenticated qual = 'true'.
--      -> Em orders, NAO restringir SELECT de 'public' para 'authenticated'
--         sem antes atualizar o guard dentro de public.get_dashboard_metrics!
--
--   3. public.get_dashboard_digital_catalog_metrics exige:
--        - NENHUMA policy RESTRICTIVE em SELECT/ALL em products,
--          product_variations, categories e product_analytics;
--        - >= 1 policy PERMISSIVE em SELECT/ALL com 'public' = ANY(roles) e
--          qual = 'true' em products, product_variations e categories;
--        - Em product_analytics, manter a policy exata:
--          policyname = 'Permitir leitura para administradores autenticados',
--          cmd = 'SELECT', roles = '{public}',
--          qual = '(( SELECT auth.role() AS role) = ''authenticated''::text)'.
--
-- NOTA SOBRE NOMES TRUNCADOS EM 63 BYTES NO POSTGRESQL (confirmados via octet_length):
--   - api_configurations:
--     "Permitir inserção e atualização de api_configurations para " (63 bytes)
--   - composition_variation_items:
--     "Enable insert/update/delete for anon on composition_variation_i" (63 bytes)
--   - goods_receipt_items:
--     "Permitir leitura de goods_receipt_items para anon e autenticado" (63 bytes)
--   Usar exatamente essas strings entre aspas duplas ao executar DROP POLICY.
-- =============================================================================


-- =============================================================================
-- SECAO 0 — PRE-CHECAGENS (SOMENTE LEITURA — seguras para executar agora)
-- =============================================================================

-- 0.1 Snapshot atual das politicas alvo (62 tabelas com multiple permissive ou anon/public)
SELECT
  tablename,
  policyname,
  octet_length(policyname) AS name_bytes,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (
    'anon' = ANY(roles)
    OR 'public' = ANY(roles)
    OR tablename IN (
      'accounts_receivable', 'api_configurations', 'api_usage_daily',
      'api_usage_logs', 'attribute_dependency_alternatives', 'categories',
      'category_attributes', 'category_relationships', 'composition_variation_items',
      'composition_variations', 'compositions', 'delivery_summaries',
      'facebook_catalog_settings', 'goods_receipt_items', 'inbound_invoice_items',
      'inbound_invoices', 'inventory_moves', 'materials', 'ncm_aliases',
      'ncm_correlations', 'ncms', 'nfe_documents', 'opportunities',
      'order_items', 'order_payments', 'post_share_tokens', 'product_images',
      'product_materials', 'product_variations', 'products', 'promotion_items',
      'promotions', 'purchase_items', 'sefaz_nsu_control', 'settings',
      'site_element_announcement_bars', 'site_element_models', 'store_style_settings'
    )
  )
ORDER BY tablename, cmd, policyname;

-- 0.2 Snapshot atual das 10 funcoes SECURITY DEFINER executaveis por anon
SELECT
  pr.oid,
  pr.proname,
  pg_get_function_identity_arguments(pr.oid) AS identity_args,
  pg_get_userbyid(pr.proowner) AS owner,
  pr.proacl::text AS proacl,
  pr.proconfig,
  has_function_privilege('anon', pr.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', pr.oid, 'EXECUTE') AS auth_exec,
  has_function_privilege('service_role', pr.oid, 'EXECUTE') AS sr_exec,
  has_function_privilege('public', pr.oid, 'EXECUTE') AS public_exec,
  EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgfoid = pr.oid) AS used_by_trigger
FROM pg_proc pr
JOIN pg_namespace n ON n.oid = pr.pronamespace
WHERE n.nspname = 'public'
  AND pr.prosecdef
  AND has_function_privilege('anon', pr.oid, 'EXECUTE')
ORDER BY pr.proname;

-- 0.3 Verificacao dos guards do Dashboard antes de aplicar qualquer mudanca
SELECT
  'api_usage_daily_auth_select_true' AS guard,
  EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'api_usage_daily'
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'PERMISSIVE'
      AND 'authenticated' = ANY(p.roles) AND p.qual = 'true'
  ) AS ok
UNION ALL
SELECT
  'api_usage_logs_auth_select_true',
  EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'api_usage_logs'
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'PERMISSIVE'
      AND 'authenticated' = ANY(p.roles) AND p.qual = 'true'
  )
UNION ALL
SELECT
  'orders_public_select_true',
  EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'orders'
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'PERMISSIVE'
      AND 'public' = ANY(p.roles) AND p.qual = 'true'
  )
UNION ALL
SELECT
  'order_items_auth_select_true',
  EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'order_items'
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'PERMISSIVE'
      AND 'authenticated' = ANY(p.roles) AND p.qual = 'true'
  )
UNION ALL
SELECT
  'catalog_public_select_true_all3',
  (
    SELECT count(*) = 3 FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename IN ('products', 'product_variations', 'categories')
      AND p.cmd IN ('SELECT', 'ALL') AND p.permissive = 'PERMISSIVE'
      AND 'public' = ANY(p.roles) AND p.qual = 'true'
  );


-- =============================================================================
-- SECAO 1A — EXPOSICOES CRITICAS P0: DADOS PESSOAIS, FINANCEIROS, FISCAIS,
--            SEFAZ, LOGS E CONFIGURACOES DE API ABERTOS A anon / public
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1A.1 public.api_usage_logs e public.api_usage_daily
-- Risco: anon pode ler, inserir, alterar e apagar logs e agregados de custo de IA.
-- Callers confirmados:
--   - ERP autenticado: AiUsageDashboardPanel.tsx, openAiQuotaService.ts,
--     AiQuotaManager.ts, aiGatewayUsageLogger.ts, apiUsageTracker.ts
--   - Edge Function (service_role): supabase/functions/mobile-gemini-proxy/quotaService.ts
--   - digital-catalog: nenhum caller direto encontrado.
-- Precondicao: confirmar que nenhuma rota nao autenticada grava direto em
--   api_usage_logs/api_usage_daily usando chave anon.
-- GUARD: PRESERVAR as policies "... para autenticados" (qual = 'true') exigidas
--   por public.get_api_usage_summary_card_aggregates (SQLSTATE 55000).
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permitir acesso a api_usage_logs para anon" ON public.api_usage_logs;
  DROP POLICY IF EXISTS "Permitir acesso a api_usage_daily para anon" ON public.api_usage_daily;
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.2 public.api_configurations
-- Risco: anon le configuracoes/limites/precos de APIs externas.
-- Callers confirmados: apenas erp/src/services/apiMonitoring/apiConfigService.ts.
--   digital-catalog: nenhum caller encontrado.
-- Bonus: remove SELECT duplicado de authenticated e separa ALL em escrita.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permitir leitura de api_configurations para anon" ON public.api_configurations;
  DROP POLICY IF EXISTS "Permitir leitura de api_configurations para autenticados" ON public.api_configurations;
  DROP POLICY IF EXISTS "Permitir inserção e atualização de api_configurations para " ON public.api_configurations;

  CREATE POLICY "api_configurations_authenticated_select"
    ON public.api_configurations FOR SELECT TO authenticated
    USING (true);
  CREATE POLICY "api_configurations_authenticated_insert"
    ON public.api_configurations FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "api_configurations_authenticated_update"
    ON public.api_configurations FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "api_configurations_authenticated_delete"
    ON public.api_configurations FOR DELETE TO authenticated
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.3 public.sefaz_nsu_control
-- Risco CRITICO: anon pode ler e sobrescrever o cursor NSU da distribuicao DF-e!
-- Callers confirmados:
--   - Leitura autenticada: erp/.../sefazInboundSyncService.ts, mobile/.../stockSefazService.ts
--   - Leitura e escrita (upsert): supabase/functions/sefaz-inbound-sync/ (service_role)
-- Nota: se confirmar que ERP/mobile NUNCA escrevem direto, trocar INSERT/UPDATE/DELETE
--   abaixo de "authenticated, service_role" para apenas "service_role".
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permitir tudo em sefaz_nsu_control" ON public.sefaz_nsu_control;
  DROP POLICY IF EXISTS "Permitir leitura de sefaz_nsu_control" ON public.sefaz_nsu_control;

  CREATE POLICY "sefaz_nsu_control_select"
    ON public.sefaz_nsu_control FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "sefaz_nsu_control_insert"
    ON public.sefaz_nsu_control FOR INSERT TO service_role
    WITH CHECK (true);
  CREATE POLICY "sefaz_nsu_control_update"
    ON public.sefaz_nsu_control FOR UPDATE TO service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "sefaz_nsu_control_delete"
    ON public.sefaz_nsu_control FOR DELETE TO service_role
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.4 public.nfe_documents
-- Risco CRITICO: "Permissive nfe_documents" usa roles={public}, ALL, true/true!
-- Callers: ERP/mobile autenticados (leitura/fluxo) e api/nfe/* (service_role).
-- Precondicao: conferir se ERP/mobile fazem INSERT/UPDATE direto em nfe_documents;
--   se sim, manter authenticated na escrita conforme bloco abaixo; se nao, usar
--   apenas service_role na escrita.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permissive nfe_documents" ON public.nfe_documents;
  DROP POLICY IF EXISTS "nfe_documents_authenticated_read" ON public.nfe_documents;

  CREATE POLICY "nfe_documents_select"
    ON public.nfe_documents FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "nfe_documents_insert"
    ON public.nfe_documents FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "nfe_documents_update"
    ON public.nfe_documents FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "nfe_documents_delete"
    ON public.nfe_documents FOR DELETE TO authenticated, service_role
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.5 public.nfe_fiscal_snapshots e public.nfe_sequences (FISCAL-008 / FISCAL-013)
-- Risco CRITICO: ambas estao ALL para {public} com true/true!
-- Callers encontrados no repo: EXCLUSIVAMENTE api/nfe/* (service_role):
--   - nfe_fiscal_snapshots: abandon-hml-attempt, retryAndRecovery,
--     snapshotClassification, transmission, outboundStatus, outboundTransmission,
--     auditContinuationLoader.
--   - nfe_sequences: api/nfe/reserve-number.ts.
--   - erp/src, mobile/src, digital-catalog/src: zero chamadas diretas .from().
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permissive nfe_fiscal_snapshots" ON public.nfe_fiscal_snapshots;
  CREATE POLICY "nfe_fiscal_snapshots_service_role_all"
    ON public.nfe_fiscal_snapshots FOR ALL TO service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Permissive nfe_sequences" ON public.nfe_sequences;
  CREATE POLICY "nfe_sequences_service_role_all"
    ON public.nfe_sequences FOR ALL TO service_role
    USING (true) WITH CHECK (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.6 public.inbound_invoices
-- Risco CRITICO: apesar do registro de 16/11 bloqueando anon nas notas de entrada,
--   as duas policies ao vivo em inbound_invoices ainda estao com roles={public}
--   e qual='true' (inbound_invoice_items e goods_receipt_items ja estao restritas
--   a authenticated, service_role).
-- Callers: ERP/mobile autenticados + api/nfe/inbound-manifestation* (service_role).
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permitir tudo em inbound_invoices" ON public.inbound_invoices;
  DROP POLICY IF EXISTS "Permitir leitura para autenticados em inbound_invoices" ON public.inbound_invoices;

  CREATE POLICY "inbound_invoices_select"
    ON public.inbound_invoices FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "inbound_invoices_insert"
    ON public.inbound_invoices FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "inbound_invoices_update"
    ON public.inbound_invoices FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "inbound_invoices_delete"
    ON public.inbound_invoices FOR DELETE TO authenticated, service_role
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.7 public.people (PII: CPF/CNPJ, telefone, e-mail, endereco)
-- Risco CRITICO: INSERT/SELECT/UPDATE abertos a {public} com qual/with_check = true!
-- Precondicao: confirmar que nenhum fluxo publico (catalogo, webhook sem secret key,
--   formulario de crediario) acessa public.people com role anon.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Escrita permissiva people" ON public.people;
  DROP POLICY IF EXISTS "Leitura permissiva people" ON public.people;
  DROP POLICY IF EXISTS "Atualizacao permissiva people" ON public.people;

  CREATE POLICY "people_select"
    ON public.people FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "people_insert"
    ON public.people FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "people_update"
    ON public.people FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.8 public.orders
-- Risco CRITICO: INSERT/SELECT/UPDATE abertos a {public}!
-- ATENCAO / GUARD get_dashboard_metrics (SQLSTATE 55000):
--   - Etapa 1 (segura sem mexer no guard): restringir INSERT e UPDATE a
--     authenticated, service_role, MANTENDO "Leitura permissiva orders"
--     (roles={public}, qual='true') ate atualizar o guard de get_dashboard_metrics.
--   - Etapa 2 (opcional, posterior): alterar get_dashboard_metrics para aceitar
--     'authenticated' = ANY(p.roles) em orders e entao restringir SELECT de orders.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  -- Etapa 1 (preserva guard atual de get_dashboard_metrics):
  DROP POLICY IF EXISTS "Escrita permissiva orders" ON public.orders;
  DROP POLICY IF EXISTS "Atualizacao permissiva orders" ON public.orders;

  CREATE POLICY "orders_insert"
    ON public.orders FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "orders_update"
    ON public.orders FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.9 public.order_items e public.order_payments
-- Risco CRITICO: ALL + SELECT abertos a {anon, authenticated, service_role}!
-- GUARD get_dashboard_metrics: em order_items, manter SELECT PERMISSIVE para
--   'authenticated' com qual = 'true' (e nenhuma RESTRICTIVE).
-- digital-catalog: zero chamadas diretas a order_items ou order_payments.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Permitir escrita de order_items" ON public.order_items;
  DROP POLICY IF EXISTS "Permitir leitura de order_items para anon e autenticado" ON public.order_items;

  CREATE POLICY "order_items_select"
    ON public.order_items FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "order_items_insert"
    ON public.order_items FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "order_items_update"
    ON public.order_items FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "order_items_delete"
    ON public.order_items FOR DELETE TO authenticated, service_role
    USING (true);

  DROP POLICY IF EXISTS "Permitir escrita de order_payments" ON public.order_payments;
  DROP POLICY IF EXISTS "Permitir leitura de order_payments para anon e autenticado" ON public.order_payments;

  CREATE POLICY "order_payments_select"
    ON public.order_payments FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "order_payments_insert"
    ON public.order_payments FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "order_payments_update"
    ON public.order_payments FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "order_payments_delete"
    ON public.order_payments FOR DELETE TO authenticated, service_role
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1A.10 public.financial_transactions, public.financial_categories, public.rede_transactions
-- Risco CRITICO: dados financeiros e logs Rede expostos a {public} (com DELETE
--   aberto em financial_transactions!).
-- Callers confirmados: ERP/mobile autenticados e Edge rede-gateway (service_role).
--   digital-catalog: zero chamadas.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Exclusão permissiva financial_transactions" ON public.financial_transactions;
  DROP POLICY IF EXISTS "Escrita permissiva financial_transactions" ON public.financial_transactions;
  DROP POLICY IF EXISTS "Leitura permissiva financial_transactions" ON public.financial_transactions;
  DROP POLICY IF EXISTS "Atualização permissiva financial_transactions" ON public.financial_transactions;

  CREATE POLICY "financial_transactions_select"
    ON public.financial_transactions FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "financial_transactions_insert"
    ON public.financial_transactions FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "financial_transactions_update"
    ON public.financial_transactions FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "financial_transactions_delete"
    ON public.financial_transactions FOR DELETE TO authenticated, service_role
    USING (true);

  DROP POLICY IF EXISTS "Escrita permissiva financial_categories" ON public.financial_categories;
  DROP POLICY IF EXISTS "Leitura permissiva financial_categories" ON public.financial_categories;

  CREATE POLICY "financial_categories_select"
    ON public.financial_categories FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "financial_categories_insert"
    ON public.financial_categories FOR INSERT TO authenticated, service_role
    WITH CHECK (true);

  DROP POLICY IF EXISTS "View transaction logs" ON public.rede_transactions;
  CREATE POLICY "rede_transactions_select"
    ON public.rede_transactions FOR SELECT TO authenticated, service_role
    USING (true);
COMMIT;
*/


-- =============================================================================
-- SECAO 1B — EXPOSICOES P1: ESCRITA OPERACIONAL / CATALOGO ABERTA A anon/public
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1B.1 public.compositions, public.composition_variations, public.composition_variation_items
-- Risco ALTO: policies "Enable insert/update/delete for anon on ..." sao na verdade
--   FOR ALL TO public USING (true) WITH CHECK (true)!
--   Nota: composition_variation_items tem nome truncado em 63 bytes.
--   digital-catalog: zero chamadas diretas .from().
--   Preserva SELECT publico (Enable read access for all users) e restringe
--   INSERT/UPDATE/DELETE a authenticated (eliminando tambem a sobreposicao ALL+SELECT).
-- -----------------------------------------------------------------------------
/*
BEGIN;
  -- composition_variation_items
  DROP POLICY IF EXISTS "Enable insert/update/delete for anon on composition_variation_i" ON public.composition_variation_items;
  DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.composition_variation_items;

  CREATE POLICY "composition_variation_items_auth_insert"
    ON public.composition_variation_items FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "composition_variation_items_auth_update"
    ON public.composition_variation_items FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "composition_variation_items_auth_delete"
    ON public.composition_variation_items FOR DELETE TO authenticated
    USING (true);

  -- composition_variations
  DROP POLICY IF EXISTS "Enable insert/update/delete for anon on composition_variations" ON public.composition_variations;
  DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.composition_variations;

  CREATE POLICY "composition_variations_auth_insert"
    ON public.composition_variations FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "composition_variations_auth_update"
    ON public.composition_variations FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "composition_variations_auth_delete"
    ON public.composition_variations FOR DELETE TO authenticated
    USING (true);

  -- compositions
  DROP POLICY IF EXISTS "Enable insert/update/delete for anon on compositions" ON public.compositions;
  DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.compositions;

  CREATE POLICY "compositions_auth_insert"
    ON public.compositions FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "compositions_auth_update"
    ON public.compositions FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "compositions_auth_delete"
    ON public.compositions FOR DELETE TO authenticated
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.2 public.product_images
-- Risco ALTO: "Gestão total de imagens para admin" tem roles={public}, ALL, true/true!
--   Permite que anon apague ou substitua imagens do catalogo.
--   Preserva "Leitura pública de imagens" (SELECT public true) e restringe escrita
--   a authenticated (sem sobreposicao ALL+SELECT).
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Gestão total de imagens para admin" ON public.product_images;
  DROP POLICY IF EXISTS "Permitir gestão de imagens para autenticados" ON public.product_images;

  CREATE POLICY "product_images_auth_insert"
    ON public.product_images FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "product_images_auth_update"
    ON public.product_images FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "product_images_auth_delete"
    ON public.product_images FOR DELETE TO authenticated
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.3 public.category_attributes
-- Bug: "Allow authenticated manage category_attributes" esta com roles={public},
--   qual='true', with_check=null!
--   Preserva "Allow public read category_attributes" (SELECT public true).
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Allow authenticated manage category_attributes" ON public.category_attributes;

  CREATE POLICY "category_attributes_auth_insert"
    ON public.category_attributes FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "category_attributes_auth_update"
    ON public.category_attributes FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "category_attributes_auth_delete"
    ON public.category_attributes FOR DELETE TO authenticated
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.4 public.post_share_tokens
-- Risco ALTO: "allow_all_post_share_tokens" libera ALL true/true para anon!
--   digital-catalog/src/app/share/post-instructions/[token]/ precisa apenas de
--   SELECT com active = true ("public_read_post_share_tokens").
--   ERP postShareService.ts gerencia tokens autenticado.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "allow_all_post_share_tokens" ON public.post_share_tokens;

  CREATE POLICY "post_share_tokens_auth_select"
    ON public.post_share_tokens FOR SELECT TO authenticated
    USING (true);
  CREATE POLICY "post_share_tokens_auth_insert"
    ON public.post_share_tokens FOR INSERT TO authenticated
    WITH CHECK (true);
  CREATE POLICY "post_share_tokens_auth_update"
    ON public.post_share_tokens FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);
  CREATE POLICY "post_share_tokens_auth_delete"
    ON public.post_share_tokens FOR DELETE TO authenticated
    USING (true);
  -- Nota: apos esta mudanca, authenticated ainda tera 2 SELECT (active=true e true).
  --   Se quiser zero alerta 0006, troque roles de "public_read_post_share_tokens"
  --   de {anon, authenticated} para {anon}.
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.5 public.delivery_summaries e public.delivery_summary_audio_cache
-- Callers: apenas mobile autenticado (deliverySummaryService.ts).
--   digital-catalog: zero chamadas.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Atualizacao compartilhada dos resumos de entrega" ON public.delivery_summaries;
  DROP POLICY IF EXISTS "Leitura compartilhada dos resumos de entrega" ON public.delivery_summaries;

  CREATE POLICY "delivery_summaries_select"
    ON public.delivery_summaries FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "delivery_summaries_insert"
    ON public.delivery_summaries FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "delivery_summaries_update"
    ON public.delivery_summaries FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "delivery_summaries_delete"
    ON public.delivery_summaries FOR DELETE TO authenticated, service_role
    USING (true);

  DROP POLICY IF EXISTS "Permite criacao e atualizacao no cache de audio" ON public.delivery_summary_audio_cache;
  DROP POLICY IF EXISTS "Permite leitura publica do cache de audio" ON public.delivery_summary_audio_cache;
  DROP POLICY IF EXISTS "Permite edicao no cache de audio" ON public.delivery_summary_audio_cache;

  CREATE POLICY "delivery_summary_audio_cache_select"
    ON public.delivery_summary_audio_cache FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "delivery_summary_audio_cache_insert"
    ON public.delivery_summary_audio_cache FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "delivery_summary_audio_cache_update"
    ON public.delivery_summary_audio_cache FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.6 public.whatsapp_dispatches, public.product_supplier_codes, public.services
-- Precondicao: antes de whatsapp_dispatches, confirmar que o webhook Meta roda
--   com service_role (e nao com anon). digital-catalog: zero chamadas.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "whatsapp_dispatches_insert" ON public.whatsapp_dispatches;
  DROP POLICY IF EXISTS "whatsapp_dispatches_select" ON public.whatsapp_dispatches;
  DROP POLICY IF EXISTS "whatsapp_dispatches_update" ON public.whatsapp_dispatches;

  CREATE POLICY "whatsapp_dispatches_select"
    ON public.whatsapp_dispatches FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "whatsapp_dispatches_insert"
    ON public.whatsapp_dispatches FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "whatsapp_dispatches_update"
    ON public.whatsapp_dispatches FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "allow_all_product_supplier_codes" ON public.product_supplier_codes;
  CREATE POLICY "product_supplier_codes_auth_all"
    ON public.product_supplier_codes FOR ALL TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow authenticated and anon to delete services" ON public.services;
  DROP POLICY IF EXISTS "Allow authenticated and anon to insert services" ON public.services;
  DROP POLICY IF EXISTS "Allow authenticated and anon to read services" ON public.services;
  DROP POLICY IF EXISTS "Allow authenticated and anon to update services" ON public.services;

  CREATE POLICY "services_select"
    ON public.services FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "services_insert"
    ON public.services FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "services_update"
    ON public.services FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);
  CREATE POLICY "services_delete"
    ON public.services FOR DELETE TO authenticated, service_role
    USING (true);
COMMIT;
*/

-- -----------------------------------------------------------------------------
-- 1B.7 Demais tabelas operacionais com escrita aberta a public / anon
--   (assemblies, showcase_assemblies, showroom_assemblies, inventory_labels,
--    label_art_configs, post_templates) — zero chamadas em digital-catalog.
-- -----------------------------------------------------------------------------
/*
BEGIN;
  DROP POLICY IF EXISTS "Allow all assemblies" ON public.assemblies;
  CREATE POLICY "assemblies_auth_all"
    ON public.assemblies FOR ALL TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow all showcase" ON public.showcase_assemblies;
  CREATE POLICY "showcase_assemblies_auth_all"
    ON public.showcase_assemblies FOR ALL TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow all on showroom_assemblies" ON public.showroom_assemblies;
  CREATE POLICY "showroom_assemblies_auth_all"
    ON public.showroom_assemblies FOR ALL TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow authenticated and anon to insert inventory_labels" ON public.inventory_labels;
  DROP POLICY IF EXISTS "Allow authenticated and anon to read inventory_labels" ON public.inventory_labels;
  DROP POLICY IF EXISTS "Allow authenticated and anon to update inventory_labels" ON public.inventory_labels;
  CREATE POLICY "inventory_labels_auth_select"
    ON public.inventory_labels FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "inventory_labels_auth_insert"
    ON public.inventory_labels FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "inventory_labels_auth_update"
    ON public.inventory_labels FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow public users to insert label art configs" ON public.label_art_configs;
  DROP POLICY IF EXISTS "Allow public users to read label art configs" ON public.label_art_configs;
  DROP POLICY IF EXISTS "Allow public users to update label art configs" ON public.label_art_configs;
  CREATE POLICY "label_art_configs_auth_select"
    ON public.label_art_configs FOR SELECT TO authenticated, service_role
    USING (true);
  CREATE POLICY "label_art_configs_auth_insert"
    ON public.label_art_configs FOR INSERT TO authenticated, service_role
    WITH CHECK (true);
  CREATE POLICY "label_art_configs_auth_update"
    ON public.label_art_configs FOR UPDATE TO authenticated, service_role
    USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "Allow all access to post_templates" ON public.post_templates;
  CREATE POLICY "post_templates_auth_all"
    ON public.post_templates FOR ALL TO authenticated, service_role
    USING (true) WITH CHECK (true);
COMMIT;
*/


-- =============================================================================
-- SECAO 1C — POLICIES anon/public INTENCIONAIS (MANTER — apenas documentar)
--   - app_release_current: SELECT (platform = 'android')
--   - catalog_search_aliases: SELECT (active)
--   - credit_applications: INSERT publico (with_check = true) — avaliar rate-limit/captcha
--     na borda se houver abuso, nao remover sem substituir o fluxo publico.
--   - product_analytics: INSERT publico + SELECT exato exigido por
--     get_dashboard_digital_catalog_metrics.
--   - promotion_items / promotions: SELECT anon limitado a janela ativa agendada.
--   - site_element_announcement_bars / site_element_models: SELECT anon limitado.
--   - attribute_dependency_alternatives: SELECT anon (true) vs authenticated (auth.uid() IS NOT NULL).
--   - inventory_audit_code_allocator_state / inventory_audit_submission_claims:
--     deny-all explicito (false/false).
--   - facebook_catalog_settings: REVISAO SEPARADA — confirmar se a policy
--     "Leitura pública das configurações do catálogo" (SELECT public true) expoe
--     algum token/segredo da Meta Graph API (se sim, mover segredos para Vault/coluna
--     restrita ou RPC server-side antes de manter leitura publica).
--   - Leitura publica do catalogo: categories, category_relationships, materials,
--     opportunities, product_categories, product_images, product_materials,
--     product_variations, products, store_style_settings.
-- =============================================================================


-- =============================================================================
-- SECAO 2 — AS 10 FUNCOES SECURITY DEFINER EXECUTAVEIS POR anon (lint 0028)
--   Owner de todas: postgres.
--   Nota: 6 das 9 abaixo estao com proconfig = null (search_path mutavel, lint 0011).
--     Eventual fixacao de SET search_path deve ser revisada separadamente apos
--     inspecionar o corpo de cada funcao (nao misturada com REVOKE).
-- =============================================================================

-- 2A — Funcoes de TRIGGER (3): revogar de PUBLIC, anon e authenticated
--   (Triggers executam com privilegios do owner postgres; nenhum caller RPC.)
/*
BEGIN;
  REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON FUNCTION public.send_app_notification_push() FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON FUNCTION public.sync_order_items_fallback() FROM PUBLIC, anon, authenticated;
COMMIT;
*/

-- 2B — RPC fiscal de reserva/snapshot (1): ALTO RISCO se exposta a anon!
--   Callers confirmados: exclusivamente api/nfe/* (getSupabaseSecretKey() / service_role).
--   erp/src, mobile/src, digital-catalog/src, supabase/functions: zero chamadas diretas.
--   Precondicao: confirmar que nenhuma rota da API usa anon key ou JWT de usuario
--   para chamar prepare_nfe_fiscal_snapshot antes de revogar de authenticated.
/*
BEGIN;
  REVOKE ALL ON FUNCTION public.prepare_nfe_fiscal_snapshot(
    text, uuid, text, integer, text, integer, jsonb, jsonb
  ) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.prepare_nfe_fiscal_snapshot(
    text, uuid, text, integer, text, integer, jsonb, jsonb
  ) TO service_role;
COMMIT;
*/

-- 2C — RPCs ERP / Mobile (5): revogar PUBLIC e anon; conceder authenticated, service_role
--   ALTO RISCO em anon:
--     - merge_product_variation_into_canonical (mutacao destrutiva; ERP + mobile)
--     - move_variation_to_parent (mutacao estrutural de produto; ERP + mobile)
--     - reconcile_products_suppliers (mutacao em lote; ZERO callers client encontrados —
--       alternativa mais restritiva: conceder apenas TO service_role se confirmar!)
--   Medias:
--     - get_composition_availability (ERP compositionService.ts)
--     - prepare_warranty_term (ERP warrantyTermService.ts)
/*
BEGIN;
  REVOKE ALL ON FUNCTION public.get_composition_availability(uuid) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.get_composition_availability(uuid) TO authenticated, service_role;

  REVOKE ALL ON FUNCTION public.merge_product_variation_into_canonical(uuid, uuid) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.merge_product_variation_into_canonical(uuid, uuid) TO authenticated, service_role;

  REVOKE ALL ON FUNCTION public.move_variation_to_parent(uuid, uuid, jsonb, text, jsonb, uuid) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.move_variation_to_parent(uuid, uuid, jsonb, text, jsonb, uuid) TO authenticated, service_role;

  REVOKE ALL ON FUNCTION public.prepare_warranty_term(text) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.prepare_warranty_term(text) TO authenticated, service_role;

  REVOKE ALL ON FUNCTION public.reconcile_products_suppliers(uuid[], uuid, boolean) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.reconcile_products_suppliers(uuid[], uuid, boolean) TO authenticated, service_role;
  -- Alternativa mais restritiva (se confirmar ausencia de caller no ERP/app):
  --   REVOKE ALL ON FUNCTION public.reconcile_products_suppliers(uuid[], uuid, boolean) FROM PUBLIC, anon, authenticated;
  --   GRANT EXECUTE ON FUNCTION public.reconcile_products_suppliers(uuid[], uuid, boolean) TO service_role;
COMMIT;
*/

-- 2D — MANTER anon (1): NAO REVOGAR!
--   public.public_catalog_product_characteristic_units(uuid) (oid 146508)
--   ACL ja explicito sem PUBLIC: {postgres, anon, authenticated, service_role},
--   STABLE, SET search_path TO ''. Helper de leitura publica do catalogo digital.


-- =============================================================================
-- SECAO 3 — CONSOLIDACAO DAS POLITICAS PERMISSIVAS MULTIPLAS (lint 0006)
--   Cobre o restante das 38 tabelas reportadas (as que nao foram ja consolidadas
--   na Secao 1A/1B). Padrao: remover redundancias e dividir FOR ALL em
--   INSERT / UPDATE / DELETE quando ja existe policy FOR SELECT sobreposta.
--   Todos os predicados originais (is_administrator, has_manage_*, auth.email,
--   auth.role) e os 3 guards do Dashboard sao integralmente preservados.
-- =============================================================================

-- 3.1 Redundancias puras (mesmo papel authenticated/service_role)
--   Nota: os nomes de leitura em goods_receipt_items (truncado em 63 bytes) e
--   inbound_invoice_items citam "anon", mas roles reais no PG sao
--   {authenticated, service_role}.
/*
BEGIN;
  -- accounts_receivable
  DROP POLICY IF EXISTS "Escrita permissiva accounts_receivable" ON public.accounts_receivable;
  DROP POLICY IF EXISTS "Leitura permissiva accounts_receivable" ON public.accounts_receivable;

  -- inventory_moves
  DROP POLICY IF EXISTS "Escrita permissiva inventory_moves" ON public.inventory_moves;
  DROP POLICY IF EXISTS "Leitura permissiva inventory_moves" ON public.inventory_moves;

  -- goods_receipt_items
  DROP POLICY IF EXISTS "Permitir leitura de goods_receipt_items para anon e autenticado" ON public.goods_receipt_items;

  -- inbound_invoice_items
  DROP POLICY IF EXISTS "Permitir leitura para anon e autenticado" ON public.inbound_invoice_items;

  -- purchase_items
  DROP POLICY IF EXISTS "Permitir leitura de purchase_items" ON public.purchase_items;
COMMIT;
*/

-- 3.2 Catalogo com SELECT publico + escrita authenticated (dividir ALL -> I/U/D)
--   GUARD get_dashboard_digital_catalog_metrics: preserva SELECT public true em
--   categories, product_variations e products!
/*
BEGIN;
  -- categories
  DROP POLICY IF EXISTS "Permitir gestão de categorias para autenticados" ON public.categories;
  CREATE POLICY "categories_auth_insert"
    ON public.categories FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "categories_auth_update"
    ON public.categories FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "categories_auth_delete"
    ON public.categories FOR DELETE TO authenticated USING (true);

  -- category_relationships
  DROP POLICY IF EXISTS "Permitir gestão de relacionamentos para autenticados" ON public.category_relationships;
  CREATE POLICY "category_relationships_auth_insert"
    ON public.category_relationships FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "category_relationships_auth_update"
    ON public.category_relationships FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "category_relationships_auth_delete"
    ON public.category_relationships FOR DELETE TO authenticated USING (true);

  -- product_materials
  DROP POLICY IF EXISTS "product_materials_authenticated_write" ON public.product_materials;
  CREATE POLICY "product_materials_auth_insert"
    ON public.product_materials FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "product_materials_auth_update"
    ON public.product_materials FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "product_materials_auth_delete"
    ON public.product_materials FOR DELETE TO authenticated USING (true);

  -- product_variations (elimina 4 redundancias + sobreposicao ALL+SELECT)
  DROP POLICY IF EXISTS "allow_all_product_variations" ON public.product_variations;
  DROP POLICY IF EXISTS "allow_select" ON public.product_variations;
  DROP POLICY IF EXISTS "allow_insert" ON public.product_variations;
  DROP POLICY IF EXISTS "allow_update" ON public.product_variations;
  DROP POLICY IF EXISTS "allow_delete" ON public.product_variations;
  CREATE POLICY "product_variations_auth_insert"
    ON public.product_variations FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "product_variations_auth_update"
    ON public.product_variations FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "product_variations_auth_delete"
    ON public.product_variations FOR DELETE TO authenticated USING (true);

  -- products
  DROP POLICY IF EXISTS "Permitir gestão de produtos para autenticados" ON public.products;
  CREATE POLICY "products_auth_insert"
    ON public.products FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "products_auth_update"
    ON public.products FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "products_auth_delete"
    ON public.products FOR DELETE TO authenticated USING (true);
COMMIT;
*/

-- 3.3 Tabelas admin por auth.email() = 'matheusmorante002@gmail.com'
--   (facebook_catalog_settings, materials, opportunities, store_style_settings)
--   Nota: em materials e opportunities, with_check original era null (no PG, ALL
--   reaproveita qual como WITH CHECK em INSERT/UPDATE); mantemos explicitamente.
/*
BEGIN;
  -- facebook_catalog_settings
  DROP POLICY IF EXISTS "Admin gerencia configurações do catálogo" ON public.facebook_catalog_settings;
  CREATE POLICY "facebook_catalog_settings_admin_insert"
    ON public.facebook_catalog_settings FOR INSERT TO public
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "facebook_catalog_settings_admin_update"
    ON public.facebook_catalog_settings FOR UPDATE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text))
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "facebook_catalog_settings_admin_delete"
    ON public.facebook_catalog_settings FOR DELETE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  -- materials
  DROP POLICY IF EXISTS "Admin gerencia materiais" ON public.materials;
  CREATE POLICY "materials_admin_insert"
    ON public.materials FOR INSERT TO public
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "materials_admin_update"
    ON public.materials FOR UPDATE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text))
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "materials_admin_delete"
    ON public.materials FOR DELETE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  -- opportunities
  DROP POLICY IF EXISTS "Admin gerencia oportunidades" ON public.opportunities;
  CREATE POLICY "opportunities_admin_insert"
    ON public.opportunities FOR INSERT TO public
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "opportunities_admin_update"
    ON public.opportunities FOR UPDATE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text))
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "opportunities_admin_delete"
    ON public.opportunities FOR DELETE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  -- store_style_settings
  DROP POLICY IF EXISTS "Admin gerencia as configurações de estilo" ON public.store_style_settings;
  CREATE POLICY "store_style_settings_admin_insert"
    ON public.store_style_settings FOR INSERT TO public
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "store_style_settings_admin_update"
    ON public.store_style_settings FOR UPDATE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text))
    WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
  CREATE POLICY "store_style_settings_admin_delete"
    ON public.store_style_settings FOR DELETE TO public
    USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));
COMMIT;
*/

-- 3.4 Tabelas com is_administrator() / service_role / has_manage_promotions_permission()
--   (ncm_aliases, ncm_correlations, ncms, settings, promotion_items, promotions)
--   Nota: envolver is_administrator() / has_manage_promotions_permission() em
--   (SELECT ...) evita reavaliacao por linha (opcional; abaixo mantem a expressao
--   exata atual — revisar separado se quiser initplan cacheado).
/*
BEGIN;
  -- ncm_aliases
  DROP POLICY IF EXISTS "Administrators manage NCM aliases" ON public.ncm_aliases;
  CREATE POLICY "ncm_aliases_admin_insert"
    ON public.ncm_aliases FOR INSERT TO authenticated WITH CHECK (is_administrator());
  CREATE POLICY "ncm_aliases_admin_update"
    ON public.ncm_aliases FOR UPDATE TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());
  CREATE POLICY "ncm_aliases_admin_delete"
    ON public.ncm_aliases FOR DELETE TO authenticated USING (is_administrator());

  -- ncm_correlations
  DROP POLICY IF EXISTS "Administrators manage NCM correlations" ON public.ncm_correlations;
  CREATE POLICY "ncm_correlations_admin_insert"
    ON public.ncm_correlations FOR INSERT TO authenticated WITH CHECK (is_administrator());
  CREATE POLICY "ncm_correlations_admin_update"
    ON public.ncm_correlations FOR UPDATE TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());
  CREATE POLICY "ncm_correlations_admin_delete"
    ON public.ncm_correlations FOR DELETE TO authenticated USING (is_administrator());

  -- ncms (escrita service_role, leitura authenticated)
  DROP POLICY IF EXISTS "Modificação de NCMs restrita a service_role" ON public.ncms;
  CREATE POLICY "ncms_service_role_insert"
    ON public.ncms FOR INSERT TO public WITH CHECK (((SELECT auth.role() AS role) = 'service_role'::text));
  CREATE POLICY "ncms_service_role_update"
    ON public.ncms FOR UPDATE TO public
    USING (((SELECT auth.role() AS role) = 'service_role'::text))
    WITH CHECK (((SELECT auth.role() AS role) = 'service_role'::text));
  CREATE POLICY "ncms_service_role_delete"
    ON public.ncms FOR DELETE TO public USING (((SELECT auth.role() AS role) = 'service_role'::text));

  -- settings
  DROP POLICY IF EXISTS "Administrators manage settings" ON public.settings;
  CREATE POLICY "settings_admin_insert"
    ON public.settings FOR INSERT TO authenticated WITH CHECK (is_administrator());
  CREATE POLICY "settings_admin_update"
    ON public.settings FOR UPDATE TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());
  CREATE POLICY "settings_admin_delete"
    ON public.settings FOR DELETE TO authenticated USING (is_administrator());

  -- promotion_items
  DROP POLICY IF EXISTS "promotion_items_authenticated_write" ON public.promotion_items;
  CREATE POLICY "promotion_items_auth_insert"
    ON public.promotion_items FOR INSERT TO authenticated
    WITH CHECK (app_private.has_manage_promotions_permission());
  CREATE POLICY "promotion_items_auth_update"
    ON public.promotion_items FOR UPDATE TO authenticated
    USING (app_private.has_manage_promotions_permission())
    WITH CHECK (app_private.has_manage_promotions_permission());
  CREATE POLICY "promotion_items_auth_delete"
    ON public.promotion_items FOR DELETE TO authenticated
    USING (app_private.has_manage_promotions_permission());

  -- promotions
  DROP POLICY IF EXISTS "promotions_authenticated_write" ON public.promotions;
  CREATE POLICY "promotions_auth_insert"
    ON public.promotions FOR INSERT TO authenticated
    WITH CHECK (app_private.has_manage_promotions_permission());
  CREATE POLICY "promotions_auth_update"
    ON public.promotions FOR UPDATE TO authenticated
    USING (app_private.has_manage_promotions_permission())
    WITH CHECK (app_private.has_manage_promotions_permission());
  CREATE POLICY "promotions_auth_delete"
    ON public.promotions FOR DELETE TO authenticated
    USING (app_private.has_manage_promotions_permission());
COMMIT;
*/

-- 3.5 Sem acao necessaria (roles disjuntas — listadas apenas para rastreabilidade das 38 tabelas):
--   - attribute_dependency_alternatives: anon SELECT (true) vs authenticated SELECT (auth.uid() IS NOT NULL).
--   - site_element_announcement_bars: authenticated ALL (has_manage_site_elements_permission()) vs anon SELECT (janela ativa).
--     (NAO dividir ALL em I/U/D sem criar tambem SELECT para authenticated!)
--   - site_element_models: authenticated ALL (has_manage_site_elements_permission()) vs anon SELECT (carrossel ativo completo).
--     (NAO dividir ALL em I/U/D sem criar tambem SELECT para authenticated!)


-- =============================================================================
-- SECAO 4 — POS-CHECAGEM (SOMENTE LEITURA) E ROLLBACK EXATO
-- =============================================================================

-- 4.1 Pos-checagem (descomentar/rodar apos cada lote):
--   - Re-executar as queries 0.1, 0.2 e 0.3 acima.
--   - Verificar no ERP/app autenticado:
--       * Dashboard principal (get_dashboard_metrics)
--       * Card de uso de APIs (get_api_usage_summary_card_aggregates)
--       * Dashboard catalogo digital (get_dashboard_digital_catalog_metrics)
--       * NF-e de entrada, NF-e de saida, composicoes, entregas, link publico de post.
--   - Verificar se sobraram politicas permissivas multiplas:
/*
SELECT tablename, cmd, count(*) AS policy_cnt, array_agg(policyname ORDER BY policyname) AS names
FROM pg_policies
WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
GROUP BY tablename, cmd
HAVING count(*) > 1
ORDER BY tablename, cmd;
*/

-- 4.2 ROLLBACK — restaura definicoes EXATAS do snapshot de 2026-12-18 (somente se necessario)
/*
BEGIN;
  -- Secao 2 (funcoes SECURITY DEFINER)
  GRANT EXECUTE ON FUNCTION public.handle_new_user() TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.send_app_notification_push() TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.sync_order_items_fallback() TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.prepare_nfe_fiscal_snapshot(text, uuid, text, integer, text, integer, jsonb, jsonb) TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.get_composition_availability(uuid) TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.merge_product_variation_into_canonical(uuid, uuid) TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.move_variation_to_parent(uuid, uuid, jsonb, text, jsonb, uuid) TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.prepare_warranty_term(text) TO PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.reconcile_products_suppliers(uuid[], uuid, boolean) TO PUBLIC, anon, authenticated, service_role;

  -- Secao 1A (exemplos de restauracao exata — descomentar apenas a tabela revertida)
  -- api_usage_logs / api_usage_daily
  CREATE POLICY "Permitir acesso a api_usage_logs para anon" ON public.api_usage_logs FOR ALL TO anon USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir acesso a api_usage_daily para anon" ON public.api_usage_daily FOR ALL TO anon USING (true) WITH CHECK (true);

  -- api_configurations
  DROP POLICY IF EXISTS "api_configurations_authenticated_select" ON public.api_configurations;
  DROP POLICY IF EXISTS "api_configurations_authenticated_insert" ON public.api_configurations;
  DROP POLICY IF EXISTS "api_configurations_authenticated_update" ON public.api_configurations;
  DROP POLICY IF EXISTS "api_configurations_authenticated_delete" ON public.api_configurations;
  CREATE POLICY "Permitir leitura de api_configurations para anon" ON public.api_configurations FOR SELECT TO anon USING (true);
  CREATE POLICY "Permitir leitura de api_configurations para autenticados" ON public.api_configurations FOR SELECT TO authenticated USING (true);
  CREATE POLICY "Permitir inserção e atualização de api_configurations para " ON public.api_configurations FOR ALL TO authenticated USING (true) WITH CHECK (true);

  -- sefaz_nsu_control
  DROP POLICY IF EXISTS "sefaz_nsu_control_select" ON public.sefaz_nsu_control;
  DROP POLICY IF EXISTS "sefaz_nsu_control_insert" ON public.sefaz_nsu_control;
  DROP POLICY IF EXISTS "sefaz_nsu_control_update" ON public.sefaz_nsu_control;
  DROP POLICY IF EXISTS "sefaz_nsu_control_delete" ON public.sefaz_nsu_control;
  CREATE POLICY "Permitir tudo em sefaz_nsu_control" ON public.sefaz_nsu_control FOR ALL TO public USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir leitura de sefaz_nsu_control" ON public.sefaz_nsu_control FOR SELECT TO public USING (true);

  -- nfe_documents / nfe_fiscal_snapshots / nfe_sequences
  DROP POLICY IF EXISTS "nfe_documents_select" ON public.nfe_documents;
  DROP POLICY IF EXISTS "nfe_documents_insert" ON public.nfe_documents;
  DROP POLICY IF EXISTS "nfe_documents_update" ON public.nfe_documents;
  DROP POLICY IF EXISTS "nfe_documents_delete" ON public.nfe_documents;
  CREATE POLICY "Permissive nfe_documents" ON public.nfe_documents FOR ALL TO public USING (true) WITH CHECK (true);
  CREATE POLICY "nfe_documents_authenticated_read" ON public.nfe_documents FOR SELECT TO authenticated USING (true);

  DROP POLICY IF EXISTS "nfe_fiscal_snapshots_service_role_all" ON public.nfe_fiscal_snapshots;
  CREATE POLICY "Permissive nfe_fiscal_snapshots" ON public.nfe_fiscal_snapshots FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "nfe_sequences_service_role_all" ON public.nfe_sequences;
  CREATE POLICY "Permissive nfe_sequences" ON public.nfe_sequences FOR ALL TO public USING (true) WITH CHECK (true);

  -- inbound_invoices
  DROP POLICY IF EXISTS "inbound_invoices_select" ON public.inbound_invoices;
  DROP POLICY IF EXISTS "inbound_invoices_insert" ON public.inbound_invoices;
  DROP POLICY IF EXISTS "inbound_invoices_update" ON public.inbound_invoices;
  DROP POLICY IF EXISTS "inbound_invoices_delete" ON public.inbound_invoices;
  CREATE POLICY "Permitir tudo em inbound_invoices" ON public.inbound_invoices FOR ALL TO public USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir leitura para autenticados em inbound_invoices" ON public.inbound_invoices FOR SELECT TO public USING (true);

  -- people / orders / order_items / order_payments
  DROP POLICY IF EXISTS "people_select" ON public.people;
  DROP POLICY IF EXISTS "people_insert" ON public.people;
  DROP POLICY IF EXISTS "people_update" ON public.people;
  CREATE POLICY "Escrita permissiva people" ON public.people FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Leitura permissiva people" ON public.people FOR SELECT TO public USING (true);
  CREATE POLICY "Atualizacao permissiva people" ON public.people FOR UPDATE TO public USING (true);

  DROP POLICY IF EXISTS "orders_insert" ON public.orders;
  DROP POLICY IF EXISTS "orders_update" ON public.orders;
  CREATE POLICY "Escrita permissiva orders" ON public.orders FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Atualizacao permissiva orders" ON public.orders FOR UPDATE TO public USING (true);

  DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
  DROP POLICY IF EXISTS "order_items_insert" ON public.order_items;
  DROP POLICY IF EXISTS "order_items_update" ON public.order_items;
  DROP POLICY IF EXISTS "order_items_delete" ON public.order_items;
  CREATE POLICY "Permitir escrita de order_items" ON public.order_items FOR ALL TO anon, authenticated, service_role USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir leitura de order_items para anon e autenticado" ON public.order_items FOR SELECT TO anon, authenticated, service_role USING (true);

  DROP POLICY IF EXISTS "order_payments_select" ON public.order_payments;
  DROP POLICY IF EXISTS "order_payments_insert" ON public.order_payments;
  DROP POLICY IF EXISTS "order_payments_update" ON public.order_payments;
  DROP POLICY IF EXISTS "order_payments_delete" ON public.order_payments;
  CREATE POLICY "Permitir escrita de order_payments" ON public.order_payments FOR ALL TO anon, authenticated, service_role USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir leitura de order_payments para anon e autenticado" ON public.order_payments FOR SELECT TO anon, authenticated, service_role USING (true);

  -- financial_transactions / financial_categories / rede_transactions
  DROP POLICY IF EXISTS "financial_transactions_select" ON public.financial_transactions;
  DROP POLICY IF EXISTS "financial_transactions_insert" ON public.financial_transactions;
  DROP POLICY IF EXISTS "financial_transactions_update" ON public.financial_transactions;
  DROP POLICY IF EXISTS "financial_transactions_delete" ON public.financial_transactions;
  CREATE POLICY "Exclusão permissiva financial_transactions" ON public.financial_transactions FOR DELETE TO public USING (true);
  CREATE POLICY "Escrita permissiva financial_transactions" ON public.financial_transactions FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Leitura permissiva financial_transactions" ON public.financial_transactions FOR SELECT TO public USING (true);
  CREATE POLICY "Atualização permissiva financial_transactions" ON public.financial_transactions FOR UPDATE TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "financial_categories_select" ON public.financial_categories;
  DROP POLICY IF EXISTS "financial_categories_insert" ON public.financial_categories;
  CREATE POLICY "Escrita permissiva financial_categories" ON public.financial_categories FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Leitura permissiva financial_categories" ON public.financial_categories FOR SELECT TO public USING (true);

  DROP POLICY IF EXISTS "rede_transactions_select" ON public.rede_transactions;
  CREATE POLICY "View transaction logs" ON public.rede_transactions FOR SELECT TO public USING (true);

  -- Secao 1B
  DROP POLICY IF EXISTS "composition_variation_items_auth_insert" ON public.composition_variation_items;
  DROP POLICY IF EXISTS "composition_variation_items_auth_update" ON public.composition_variation_items;
  DROP POLICY IF EXISTS "composition_variation_items_auth_delete" ON public.composition_variation_items;
  CREATE POLICY "Enable all access for authenticated users" ON public.composition_variation_items FOR ALL TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "Enable insert/update/delete for anon on composition_variation_i" ON public.composition_variation_items FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "composition_variations_auth_insert" ON public.composition_variations;
  DROP POLICY IF EXISTS "composition_variations_auth_update" ON public.composition_variations;
  DROP POLICY IF EXISTS "composition_variations_auth_delete" ON public.composition_variations;
  CREATE POLICY "Enable all access for authenticated users" ON public.composition_variations FOR ALL TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "Enable insert/update/delete for anon on composition_variations" ON public.composition_variations FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "compositions_auth_insert" ON public.compositions;
  DROP POLICY IF EXISTS "compositions_auth_update" ON public.compositions;
  DROP POLICY IF EXISTS "compositions_auth_delete" ON public.compositions;
  CREATE POLICY "Enable all access for authenticated users" ON public.compositions FOR ALL TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "Enable insert/update/delete for anon on compositions" ON public.compositions FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "product_images_auth_insert" ON public.product_images;
  DROP POLICY IF EXISTS "product_images_auth_update" ON public.product_images;
  DROP POLICY IF EXISTS "product_images_auth_delete" ON public.product_images;
  CREATE POLICY "Gestão total de imagens para admin" ON public.product_images FOR ALL TO public USING (true) WITH CHECK (true);
  CREATE POLICY "Permitir gestão de imagens para autenticados" ON public.product_images FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "category_attributes_auth_insert" ON public.category_attributes;
  DROP POLICY IF EXISTS "category_attributes_auth_update" ON public.category_attributes;
  DROP POLICY IF EXISTS "category_attributes_auth_delete" ON public.category_attributes;
  CREATE POLICY "Allow authenticated manage category_attributes" ON public.category_attributes FOR ALL TO public USING (true);

  DROP POLICY IF EXISTS "post_share_tokens_auth_select" ON public.post_share_tokens;
  DROP POLICY IF EXISTS "post_share_tokens_auth_insert" ON public.post_share_tokens;
  DROP POLICY IF EXISTS "post_share_tokens_auth_update" ON public.post_share_tokens;
  DROP POLICY IF EXISTS "post_share_tokens_auth_delete" ON public.post_share_tokens;
  CREATE POLICY "allow_all_post_share_tokens" ON public.post_share_tokens FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "delivery_summaries_select" ON public.delivery_summaries;
  DROP POLICY IF EXISTS "delivery_summaries_insert" ON public.delivery_summaries;
  DROP POLICY IF EXISTS "delivery_summaries_update" ON public.delivery_summaries;
  DROP POLICY IF EXISTS "delivery_summaries_delete" ON public.delivery_summaries;
  CREATE POLICY "Atualizacao compartilhada dos resumos de entrega" ON public.delivery_summaries FOR ALL TO public USING (true) WITH CHECK (true);
  CREATE POLICY "Leitura compartilhada dos resumos de entrega" ON public.delivery_summaries FOR SELECT TO public USING (true);

  DROP POLICY IF EXISTS "delivery_summary_audio_cache_select" ON public.delivery_summary_audio_cache;
  DROP POLICY IF EXISTS "delivery_summary_audio_cache_insert" ON public.delivery_summary_audio_cache;
  DROP POLICY IF EXISTS "delivery_summary_audio_cache_update" ON public.delivery_summary_audio_cache;
  CREATE POLICY "Permite criacao e atualizacao no cache de audio" ON public.delivery_summary_audio_cache FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Permite leitura publica do cache de audio" ON public.delivery_summary_audio_cache FOR SELECT TO public USING (true);
  CREATE POLICY "Permite edicao no cache de audio" ON public.delivery_summary_audio_cache FOR UPDATE TO public USING (true);

  DROP POLICY IF EXISTS "whatsapp_dispatches_select" ON public.whatsapp_dispatches;
  DROP POLICY IF EXISTS "whatsapp_dispatches_insert" ON public.whatsapp_dispatches;
  DROP POLICY IF EXISTS "whatsapp_dispatches_update" ON public.whatsapp_dispatches;
  CREATE POLICY "whatsapp_dispatches_insert" ON public.whatsapp_dispatches FOR INSERT TO anon, authenticated WITH CHECK (true);
  CREATE POLICY "whatsapp_dispatches_select" ON public.whatsapp_dispatches FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "whatsapp_dispatches_update" ON public.whatsapp_dispatches FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "product_supplier_codes_auth_all" ON public.product_supplier_codes;
  CREATE POLICY "allow_all_product_supplier_codes" ON public.product_supplier_codes FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "services_select" ON public.services;
  DROP POLICY IF EXISTS "services_insert" ON public.services;
  DROP POLICY IF EXISTS "services_update" ON public.services;
  DROP POLICY IF EXISTS "services_delete" ON public.services;
  CREATE POLICY "Allow authenticated and anon to delete services" ON public.services FOR DELETE TO anon, authenticated USING (true);
  CREATE POLICY "Allow authenticated and anon to insert services" ON public.services FOR INSERT TO anon, authenticated WITH CHECK (true);
  CREATE POLICY "Allow authenticated and anon to read services" ON public.services FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "Allow authenticated and anon to update services" ON public.services FOR UPDATE TO anon, authenticated USING (true);

  DROP POLICY IF EXISTS "assemblies_auth_all" ON public.assemblies;
  CREATE POLICY "Allow all assemblies" ON public.assemblies FOR ALL TO public USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "showcase_assemblies_auth_all" ON public.showcase_assemblies;
  CREATE POLICY "Allow all showcase" ON public.showcase_assemblies FOR ALL TO public USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "showroom_assemblies_auth_all" ON public.showroom_assemblies;
  CREATE POLICY "Allow all on showroom_assemblies" ON public.showroom_assemblies FOR ALL TO public USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "inventory_labels_auth_select" ON public.inventory_labels;
  DROP POLICY IF EXISTS "inventory_labels_auth_insert" ON public.inventory_labels;
  DROP POLICY IF EXISTS "inventory_labels_auth_update" ON public.inventory_labels;
  CREATE POLICY "Allow authenticated and anon to insert inventory_labels" ON public.inventory_labels FOR INSERT TO anon, authenticated WITH CHECK (true);
  CREATE POLICY "Allow authenticated and anon to read inventory_labels" ON public.inventory_labels FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "Allow authenticated and anon to update inventory_labels" ON public.inventory_labels FOR UPDATE TO anon, authenticated USING (true);

  DROP POLICY IF EXISTS "label_art_configs_auth_select" ON public.label_art_configs;
  DROP POLICY IF EXISTS "label_art_configs_auth_insert" ON public.label_art_configs;
  DROP POLICY IF EXISTS "label_art_configs_auth_update" ON public.label_art_configs;
  CREATE POLICY "Allow public users to insert label art configs" ON public.label_art_configs FOR INSERT TO public WITH CHECK (true);
  CREATE POLICY "Allow public users to read label art configs" ON public.label_art_configs FOR SELECT TO public USING (true);
  CREATE POLICY "Allow public users to update label art configs" ON public.label_art_configs FOR UPDATE TO public USING (true);

  DROP POLICY IF EXISTS "post_templates_auth_all" ON public.post_templates;
  CREATE POLICY "Allow all access to post_templates" ON public.post_templates FOR ALL TO public USING (true) WITH CHECK (true);

  -- Secao 3 (reversao das consolidacoes)
  CREATE POLICY "Escrita permissiva accounts_receivable" ON public.accounts_receivable FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "Leitura permissiva accounts_receivable" ON public.accounts_receivable FOR SELECT TO authenticated USING (true);
  CREATE POLICY "Escrita permissiva inventory_moves" ON public.inventory_moves FOR INSERT TO authenticated WITH CHECK (true);
  CREATE POLICY "Leitura permissiva inventory_moves" ON public.inventory_moves FOR SELECT TO authenticated USING (true);
  CREATE POLICY "Permitir leitura de goods_receipt_items para anon e autenticado" ON public.goods_receipt_items FOR SELECT TO authenticated, service_role USING (true);
  CREATE POLICY "Permitir leitura para anon e autenticado" ON public.inbound_invoice_items FOR SELECT TO authenticated, service_role USING (true);
  CREATE POLICY "Permitir leitura de purchase_items" ON public.purchase_items FOR SELECT TO authenticated, service_role USING (true);

  DROP POLICY IF EXISTS "categories_auth_insert" ON public.categories;
  DROP POLICY IF EXISTS "categories_auth_update" ON public.categories;
  DROP POLICY IF EXISTS "categories_auth_delete" ON public.categories;
  CREATE POLICY "Permitir gestão de categorias para autenticados" ON public.categories FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "category_relationships_auth_insert" ON public.category_relationships;
  DROP POLICY IF EXISTS "category_relationships_auth_update" ON public.category_relationships;
  DROP POLICY IF EXISTS "category_relationships_auth_delete" ON public.category_relationships;
  CREATE POLICY "Permitir gestão de relacionamentos para autenticados" ON public.category_relationships FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "product_materials_auth_insert" ON public.product_materials;
  DROP POLICY IF EXISTS "product_materials_auth_update" ON public.product_materials;
  DROP POLICY IF EXISTS "product_materials_auth_delete" ON public.product_materials;
  CREATE POLICY "product_materials_authenticated_write" ON public.product_materials FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "product_variations_auth_insert" ON public.product_variations;
  DROP POLICY IF EXISTS "product_variations_auth_update" ON public.product_variations;
  DROP POLICY IF EXISTS "product_variations_auth_delete" ON public.product_variations;
  CREATE POLICY "allow_all_product_variations" ON public.product_variations FOR ALL TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY "allow_delete" ON public.product_variations FOR DELETE TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "allow_insert" ON public.product_variations FOR INSERT TO public WITH CHECK (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "allow_select" ON public.product_variations FOR SELECT TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));
  CREATE POLICY "allow_update" ON public.product_variations FOR UPDATE TO public USING (((SELECT auth.role() AS role) = 'authenticated'::text));

  DROP POLICY IF EXISTS "products_auth_insert" ON public.products;
  DROP POLICY IF EXISTS "products_auth_update" ON public.products;
  DROP POLICY IF EXISTS "products_auth_delete" ON public.products;
  CREATE POLICY "Permitir gestão de produtos para autenticados" ON public.products FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "facebook_catalog_settings_admin_insert" ON public.facebook_catalog_settings;
  DROP POLICY IF EXISTS "facebook_catalog_settings_admin_update" ON public.facebook_catalog_settings;
  DROP POLICY IF EXISTS "facebook_catalog_settings_admin_delete" ON public.facebook_catalog_settings;
  CREATE POLICY "Admin gerencia configurações do catálogo" ON public.facebook_catalog_settings FOR ALL TO public USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text)) WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  DROP POLICY IF EXISTS "materials_admin_insert" ON public.materials;
  DROP POLICY IF EXISTS "materials_admin_update" ON public.materials;
  DROP POLICY IF EXISTS "materials_admin_delete" ON public.materials;
  CREATE POLICY "Admin gerencia materiais" ON public.materials FOR ALL TO public USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  DROP POLICY IF EXISTS "opportunities_admin_insert" ON public.opportunities;
  DROP POLICY IF EXISTS "opportunities_admin_update" ON public.opportunities;
  DROP POLICY IF EXISTS "opportunities_admin_delete" ON public.opportunities;
  CREATE POLICY "Admin gerencia oportunidades" ON public.opportunities FOR ALL TO public USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  DROP POLICY IF EXISTS "store_style_settings_admin_insert" ON public.store_style_settings;
  DROP POLICY IF EXISTS "store_style_settings_admin_update" ON public.store_style_settings;
  DROP POLICY IF EXISTS "store_style_settings_admin_delete" ON public.store_style_settings;
  CREATE POLICY "Admin gerencia as configurações de estilo" ON public.store_style_settings FOR ALL TO public USING (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text)) WITH CHECK (((SELECT auth.email() AS email) = 'matheusmorante002@gmail.com'::text));

  DROP POLICY IF EXISTS "ncm_aliases_admin_insert" ON public.ncm_aliases;
  DROP POLICY IF EXISTS "ncm_aliases_admin_update" ON public.ncm_aliases;
  DROP POLICY IF EXISTS "ncm_aliases_admin_delete" ON public.ncm_aliases;
  CREATE POLICY "Administrators manage NCM aliases" ON public.ncm_aliases FOR ALL TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());

  DROP POLICY IF EXISTS "ncm_correlations_admin_insert" ON public.ncm_correlations;
  DROP POLICY IF EXISTS "ncm_correlations_admin_update" ON public.ncm_correlations;
  DROP POLICY IF EXISTS "ncm_correlations_admin_delete" ON public.ncm_correlations;
  CREATE POLICY "Administrators manage NCM correlations" ON public.ncm_correlations FOR ALL TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());

  DROP POLICY IF EXISTS "ncms_service_role_insert" ON public.ncms;
  DROP POLICY IF EXISTS "ncms_service_role_update" ON public.ncms;
  DROP POLICY IF EXISTS "ncms_service_role_delete" ON public.ncms;
  CREATE POLICY "Modificação de NCMs restrita a service_role" ON public.ncms FOR ALL TO public USING (((SELECT auth.role() AS role) = 'service_role'::text));

  DROP POLICY IF EXISTS "settings_admin_insert" ON public.settings;
  DROP POLICY IF EXISTS "settings_admin_update" ON public.settings;
  DROP POLICY IF EXISTS "settings_admin_delete" ON public.settings;
  CREATE POLICY "Administrators manage settings" ON public.settings FOR ALL TO authenticated USING (is_administrator()) WITH CHECK (is_administrator());

  DROP POLICY IF EXISTS "promotion_items_auth_insert" ON public.promotion_items;
  DROP POLICY IF EXISTS "promotion_items_auth_update" ON public.promotion_items;
  DROP POLICY IF EXISTS "promotion_items_auth_delete" ON public.promotion_items;
  CREATE POLICY "promotion_items_authenticated_write" ON public.promotion_items FOR ALL TO authenticated USING (app_private.has_manage_promotions_permission()) WITH CHECK (app_private.has_manage_promotions_permission());

  DROP POLICY IF EXISTS "promotions_auth_insert" ON public.promotions;
  DROP POLICY IF EXISTS "promotions_auth_update" ON public.promotions;
  DROP POLICY IF EXISTS "promotions_auth_delete" ON public.promotions;
  CREATE POLICY "promotions_authenticated_write" ON public.promotions FOR ALL TO authenticated USING (app_private.has_manage_promotions_permission()) WITH CHECK (app_private.has_manage_promotions_permission());
COMMIT;
*/
