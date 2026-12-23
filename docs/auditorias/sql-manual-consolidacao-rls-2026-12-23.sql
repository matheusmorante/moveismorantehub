-- Script manual para o SQL Editor do Supabase (projeto: hkoxhourxwlddgsfdgws)
-- Motivo: `apply_migration` via MCP sofre timeout (3m0s) com `DROP POLICY`.
-- Objetivo: consolidar as politicas permissivas redundantes apontadas pelo
-- advisor `multiple_permissive_policies` (163 achados em 23/12/2026),
-- preservando 100% da semantica efetiva de acesso (mesmos roles, USING e WITH CHECK)
-- e preservando os guards verificados por:
--   - `public.cleanup_stale_dashboard_drafts` (products UPDATE/ALL qual='true' para public/authenticated; people UPDATE/ALL qual='true' para public; services DELETE/ALL qual='true' para authenticated)
--   - `public.get_dashboard_metrics` (orders SELECT/ALL qual='true' para public; order_items SELECT/ALL qual='true' para authenticated)
--   - `public.get_dashboard_sales_summary` (orders SELECT/ALL qual='true' para public)
--   - nenhuma politica RESTRICTIVE adicionada nessas tabelas.
--
-- Instrucoes: revise, execute no SQL Editor (preferencialmente fora do pico)
-- e ao final rode: SELECT * FROM ... (query de verificacao no fim do arquivo).
-- Tambem envolve `is_administrator()` em `(SELECT public.is_administrator())`
-- nas politicas recriadas para evitar novos avisos `auth_rls_initplan`.

BEGIN;

-- 1. Tabelas com politica ALL (true/true) + politicas SELECT/INSERT redundantes (mesmo escopo)
DROP POLICY IF EXISTS "Escrita permissiva accounts_receivable" ON public.accounts_receivable;
DROP POLICY IF EXISTS "Leitura permissiva accounts_receivable" ON public.accounts_receivable;

DROP POLICY IF EXISTS "Allow public read category_attributes" ON public.category_attributes;

DROP POLICY IF EXISTS "Leitura compartilhada dos resumos de entrega" ON public.delivery_summaries;

DROP POLICY IF EXISTS "Permitir leitura de goods_receipt_items para anon e autenticado" ON public.goods_receipt_items;

DROP POLICY IF EXISTS "Permitir leitura para anon e autenticado" ON public.inbound_invoice_items;

DROP POLICY IF EXISTS "Permitir leitura para autenticados em inbound_invoices" ON public.inbound_invoices;

DROP POLICY IF EXISTS "Escrita permissiva inventory_moves" ON public.inventory_moves;
DROP POLICY IF EXISTS "Leitura permissiva inventory_moves" ON public.inventory_moves;

DROP POLICY IF EXISTS "nfe_documents_authenticated_read" ON public.nfe_documents;

-- Guard get_dashboard_metrics exige order_items SELECT/ALL authenticated qual='true':
-- "Permitir escrita de order_items" e ALL para {anon,authenticated,service_role} USING (true) CHECK (true).
DROP POLICY IF EXISTS "Permitir leitura de order_items para anon e autenticado" ON public.order_items;

DROP POLICY IF EXISTS "Permitir leitura de order_payments para anon e autenticado" ON public.order_payments;

DROP POLICY IF EXISTS "public_read_post_share_tokens" ON public.post_share_tokens;

DROP POLICY IF EXISTS "Permitir leitura de purchase_items" ON public.purchase_items;

DROP POLICY IF EXISTS "Permitir leitura de sefaz_nsu_control" ON public.sefaz_nsu_control;

-- 2. Composicoes (3 politicas onde ALL public true/true ja cobre tudo)
DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.composition_variation_items;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.composition_variation_items;

DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.composition_variations;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.composition_variations;

DROP POLICY IF EXISTS "Enable all access for authenticated users" ON public.compositions;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.compositions;

-- 3. product_images (ALL public true/true ja cobre authenticated e leitura publica)
DROP POLICY IF EXISTS "Permitir gestão de imagens para autenticados" ON public.product_images;
DROP POLICY IF EXISTS "Leitura pública de imagens" ON public.product_images;

-- 4. product_variations (6 politicas -> 4 politicas sem sobreposicao, preservando acesso efetivo)
DROP POLICY IF EXISTS "allow_all_product_variations" ON public.product_variations;
DROP POLICY IF EXISTS "allow_select" ON public.product_variations;
DROP POLICY IF EXISTS "allow_insert" ON public.product_variations;
DROP POLICY IF EXISTS "allow_update" ON public.product_variations;
DROP POLICY IF EXISTS "allow_delete" ON public.product_variations;
-- Mantem "allow_public_select" (SELECT public USING true)
CREATE POLICY "product_variations_authenticated_insert" ON public.product_variations
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "product_variations_authenticated_update" ON public.product_variations
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "product_variations_authenticated_delete" ON public.product_variations
  FOR DELETE TO authenticated USING (true);

-- 5. Tabelas com SELECT amplo + FOR ALL (separar FOR ALL em INSERT/UPDATE/DELETE)

-- products (preserva guard cleanup_stale_dashboard_drafts: UPDATE authenticated qual='true')
DROP POLICY IF EXISTS "Permitir gestão de produtos para autenticados" ON public.products;
CREATE POLICY "products_authenticated_insert" ON public.products
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "products_authenticated_update" ON public.products
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "products_authenticated_delete" ON public.products
  FOR DELETE TO authenticated USING (true);

-- categories
DROP POLICY IF EXISTS "Permitir gestão de categorias para autenticados" ON public.categories;
CREATE POLICY "categories_authenticated_insert" ON public.categories
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "categories_authenticated_update" ON public.categories
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "categories_authenticated_delete" ON public.categories
  FOR DELETE TO authenticated USING (true);

-- category_relationships
DROP POLICY IF EXISTS "Permitir gestão de relacionamentos para autenticados" ON public.category_relationships;
CREATE POLICY "category_relationships_authenticated_insert" ON public.category_relationships
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "category_relationships_authenticated_update" ON public.category_relationships
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "category_relationships_authenticated_delete" ON public.category_relationships
  FOR DELETE TO authenticated USING (true);

-- api_configurations
DROP POLICY IF EXISTS "Permitir inserção e atualização de api_configurations para " ON public.api_configurations;
CREATE POLICY "api_configurations_authenticated_insert" ON public.api_configurations
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "api_configurations_authenticated_update" ON public.api_configurations
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "api_configurations_authenticated_delete" ON public.api_configurations
  FOR DELETE TO authenticated USING (true);

-- product_materials
DROP POLICY IF EXISTS "product_materials_authenticated_write" ON public.product_materials;
CREATE POLICY "product_materials_authenticated_insert" ON public.product_materials
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "product_materials_authenticated_update" ON public.product_materials
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "product_materials_authenticated_delete" ON public.product_materials
  FOR DELETE TO authenticated USING (true);

-- settings
DROP POLICY IF EXISTS "Administrators manage settings" ON public.settings;
CREATE POLICY "settings_admin_insert" ON public.settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "settings_admin_update" ON public.settings
  FOR UPDATE TO authenticated USING ((SELECT public.is_administrator())) WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "settings_admin_delete" ON public.settings
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

-- ncm_aliases
DROP POLICY IF EXISTS "Administrators manage NCM aliases" ON public.ncm_aliases;
CREATE POLICY "ncm_aliases_admin_insert" ON public.ncm_aliases
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "ncm_aliases_admin_update" ON public.ncm_aliases
  FOR UPDATE TO authenticated USING ((SELECT public.is_administrator())) WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "ncm_aliases_admin_delete" ON public.ncm_aliases
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

-- ncm_correlations
DROP POLICY IF EXISTS "Administrators manage NCM correlations" ON public.ncm_correlations;
CREATE POLICY "ncm_correlations_admin_insert" ON public.ncm_correlations
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "ncm_correlations_admin_update" ON public.ncm_correlations
  FOR UPDATE TO authenticated USING ((SELECT public.is_administrator())) WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY "ncm_correlations_admin_delete" ON public.ncm_correlations
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

-- ncms
DROP POLICY IF EXISTS "Modificação de NCMs restrita a service_role" ON public.ncms;
CREATE POLICY "ncms_service_role_insert" ON public.ncms
  FOR INSERT TO public WITH CHECK (((SELECT auth.role()) = 'service_role'::text));
CREATE POLICY "ncms_service_role_update" ON public.ncms
  FOR UPDATE TO public USING (((SELECT auth.role()) = 'service_role'::text));
CREATE POLICY "ncms_service_role_delete" ON public.ncms
  FOR DELETE TO public USING (((SELECT auth.role()) = 'service_role'::text));

-- materials
DROP POLICY IF EXISTS "Admin gerencia materiais" ON public.materials;
CREATE POLICY "materials_admin_insert" ON public.materials
  FOR INSERT TO public WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "materials_admin_update" ON public.materials
  FOR UPDATE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "materials_admin_delete" ON public.materials
  FOR DELETE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));

-- opportunities
DROP POLICY IF EXISTS "Admin gerencia oportunidades" ON public.opportunities;
CREATE POLICY "opportunities_admin_insert" ON public.opportunities
  FOR INSERT TO public WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "opportunities_admin_update" ON public.opportunities
  FOR UPDATE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "opportunities_admin_delete" ON public.opportunities
  FOR DELETE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));

-- facebook_catalog_settings
DROP POLICY IF EXISTS "Admin gerencia configurações do catálogo" ON public.facebook_catalog_settings;
CREATE POLICY "facebook_catalog_settings_admin_insert" ON public.facebook_catalog_settings
  FOR INSERT TO public WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "facebook_catalog_settings_admin_update" ON public.facebook_catalog_settings
  FOR UPDATE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text)) WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "facebook_catalog_settings_admin_delete" ON public.facebook_catalog_settings
  FOR DELETE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));

-- store_style_settings
DROP POLICY IF EXISTS "Admin gerencia as configurações de estilo" ON public.store_style_settings;
CREATE POLICY "store_style_settings_admin_insert" ON public.store_style_settings
  FOR INSERT TO public WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "store_style_settings_admin_update" ON public.store_style_settings
  FOR UPDATE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text)) WITH CHECK (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));
CREATE POLICY "store_style_settings_admin_delete" ON public.store_style_settings
  FOR DELETE TO public USING (((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text));

-- promotions
DROP POLICY IF EXISTS "promotions_authenticated_write" ON public.promotions;
CREATE POLICY "promotions_authenticated_insert" ON public.promotions
  FOR INSERT TO authenticated WITH CHECK ((SELECT app_private.has_manage_promotions_permission()));
CREATE POLICY "promotions_authenticated_update" ON public.promotions
  FOR UPDATE TO authenticated USING ((SELECT app_private.has_manage_promotions_permission())) WITH CHECK ((SELECT app_private.has_manage_promotions_permission()));
CREATE POLICY "promotions_authenticated_delete" ON public.promotions
  FOR DELETE TO authenticated USING ((SELECT app_private.has_manage_promotions_permission()));

-- promotion_items
DROP POLICY IF EXISTS "promotion_items_authenticated_write" ON public.promotion_items;
CREATE POLICY "promotion_items_authenticated_insert" ON public.promotion_items
  FOR INSERT TO authenticated WITH CHECK ((SELECT app_private.has_manage_promotions_permission()));
CREATE POLICY "promotion_items_authenticated_update" ON public.promotion_items
  FOR UPDATE TO authenticated USING ((SELECT app_private.has_manage_promotions_permission())) WITH CHECK ((SELECT app_private.has_manage_promotions_permission()));
CREATE POLICY "promotion_items_authenticated_delete" ON public.promotion_items
  FOR DELETE TO authenticated USING ((SELECT app_private.has_manage_promotions_permission()));

COMMIT;

-- Verificacao pos-execucao (deve reduzir drasticamente as linhas retornadas;
-- tambem verifique `get_issues` -> `multiple_permissive_policies` e
-- os guards de dashboard/rascunhos):
-- SELECT tablename, cmd, count(*)
-- FROM pg_policies
-- WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
-- GROUP BY tablename, cmd
-- HAVING count(*) > 1
-- ORDER BY tablename, cmd;
--
-- Nota: `api_usage_daily`, `api_usage_logs`, `attribute_dependency_alternatives`,
-- `site_element_announcement_bars` e `site_element_models` foram inspecionadas e
-- ja tem roles disjuntos (`anon` vs `authenticated`), sem sobreposicao real por role.
