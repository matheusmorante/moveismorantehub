-- Corrige os nomes, cores, observações e selo oficial das oportunidades
-- para produtos convencionais:
-- 1) id 344ad767-a385-4854-8042-52c2623f4aef (slug: liquidacao) -> Mega Liquidação
--    com o selo inclinado amarelo/raio preto vinculado
-- 2) id 8c15c9fa-f98c-49f1-8116-220c1374c567 (slug: mostruario) -> Última Unidade

UPDATE public.opportunities
SET
  name = 'Mega Liquidação',
  badge_color = 'bg-amber-400',
  title_color = NULL,
  image_url = 'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/mega-liquidacao-oficial.png',
  observations = E'Mega Liquidação\n\nEste produto faz parte da Mega Liquidação, com preço promocional especial por tempo limitado ou enquanto durarem os estoques.'
WHERE id = '344ad767-a385-4854-8042-52c2623f4aef'::uuid;

UPDATE public.opportunities
SET
  name = 'Última Unidade'
WHERE id = '8c15c9fa-f98c-49f1-8116-220c1374c567'::uuid;

-- Garante também o modelo BADGE oficial da Mega Liquidação na Biblioteca de Elementos do Criador de Posts
INSERT INTO public.post_creator_element_models (
  id,
  name,
  element_type,
  content_kind,
  opportunity_id,
  prompt,
  generated_asset_url,
  status
)
SELECT
  '00000000-0000-4000-8000-000000000004'::uuid,
  'Selo Mega Liquidação',
  'BADGE',
  'STATIC_VISUAL',
  '344ad767-a385-4854-8042-52c2623f4aef'::uuid,
  'Posicione o selo oficial Mega Liquidação no canto superior da arte preservando integralmente o desenho amarelo inclinado com raio preto e texto preto.',
  'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/mega-liquidacao-oficial.png',
  'UPDATED'
WHERE EXISTS (
  SELECT 1
  FROM public.opportunities
  WHERE id = '344ad767-a385-4854-8042-52c2623f4aef'::uuid
)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  element_type = EXCLUDED.element_type,
  content_kind = EXCLUDED.content_kind,
  opportunity_id = EXCLUDED.opportunity_id,
  prompt = EXCLUDED.prompt,
  generated_asset_url = EXCLUDED.generated_asset_url,
  status = EXCLUDED.status;
