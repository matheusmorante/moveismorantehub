BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

DROP POLICY IF EXISTS "allow_all_products" ON public.products;
DROP POLICY IF EXISTS "allow_public_select_products" ON public.products;
DROP POLICY IF EXISTS "allow_public_select_variations" ON public.product_variations;
DROP POLICY IF EXISTS "Permitir leitura pública de imagens" ON public.product_images;
DROP POLICY IF EXISTS "Allow all showroom" ON public.showroom_assemblies;

ALTER POLICY "Admin gerencia configurações do catálogo" ON public.facebook_catalog_settings
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text)
  WITH CHECK ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Admin gerencia materiais" ON public.materials
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Modificação de NCMs restrita a service_role" ON public.ncms
  USING ((SELECT auth.role()) = 'service_role'::text);
ALTER POLICY "Admin gerencia oportunidades" ON public.opportunities
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Admin gerencia as configurações de estilo" ON public.store_style_settings
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text)
  WITH CHECK ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Permitir leitura para administradores autenticados" ON public.product_analytics
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "allow_delete" ON public.product_categories
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_insert" ON public.product_categories
  WITH CHECK ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_update" ON public.product_categories
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "allow_delete" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_insert" ON public.product_variations
  WITH CHECK ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_select" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_update" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);

COMMIT;
