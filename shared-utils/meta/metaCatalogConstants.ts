export interface MetaCatalogProductSource {
  id: string;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  whatsapp_description?: string | null;
  status?: string | null;
  active?: boolean | null;
  deleted?: boolean | null;
  deleted_at?: string | null;
  opportunity_id?: string | null;
  sales_price?: number | null;
  unit_price?: number | null;
  price?: number | string | null;
  promo_price?: number | string | null;
  stock?: number | null;
  images?: string[] | null;
  brand?: string | null;
  group_name?: string | null;
  sku?: string | null;
  code?: string | null;
  is_draft?: boolean | null;
  slug?: string | null;
  is_salvado?: boolean | null;
  product_kind?: string | null;
  material?: string | null;
  condition?: string | null;
  activeCampaignNames?: readonly string[] | null;
  product_categories?: Array<{
    categories?: { name?: string | null; type?: string | null } | null;
  }> | null;
}

export interface MetaCatalogVariationSource {
  id: string;
  product_id: string;
  status?: string | null;
  active?: boolean | null;
  name?: string | null;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
  code?: string | null;
  image_url?: string | null;
  sales_price?: number | null;
  price?: number | string | null;
  promo_price?: number | string | null;
  stock?: number | null;
  attributes?: unknown;
  use_parent_price?: boolean | null;
  use_parent_promo_price?: boolean | null;
  use_parent_name?: boolean | null;
  use_parent_description?: boolean | null;
  activeCampaignNames?: readonly string[] | null;
}

export interface MetaCatalogOpportunitySource {
  id: string;
  name?: string | null;
  slug?: string | null;
  observations?: string | null;
}

export interface MetaCatalogItem {
  id: string;
  code: string;
  name: string;
  description: string;
  sales_price: number;
  promo_price?: number | null;
  opportunityName?: string | null;
  stock?: number | null;
  active: true;
  status: 'published';
  isPublished: true;
  images: string[];
  brand: string;
  group_name?: string | null;
  productType?: string;
  condition?: string;
  is_salvado?: boolean;
  material?: string;
  color?: string;
  size?: string;
  slug?: string;
  url?: string;
  isVariation?: boolean;
  productId?: string;
  activeCampaignNames?: readonly string[];
}

export const META_CATALOG_GLOBAL_PREFIX = `🚚📦 Entrega rápida (1 a 5 dias úteis) para Curitiba e Região, consulte conosco a disponibilidade e o valor do frete

💳 Pagamento parcelado nas bandeiras VISA, MASTER, MASTERCARD, MAESTRO, HIPERCARD, ELO, em até 10x sem juros no cartão de crédito

💳 Parcelamos em até 12x no crediário, sujeito à análise e aprovação de crédito.

🚨⚠️ Aceitamos Senff com juros.

✅ À vista tem desconto no pix, débito ou dinheiro!


✅ Sem taxa de frete para endereços próximos.


✅ Montagem Incluída para a retirada ou entrega.


✅ Atendimento Via WhatsApp

https://wa.me/5541997493547


🛒 VEJA MAIS DOS NOSSOS PRODUTOS CLICANDO NO LINK ABAIXO:

https://moveismorante.com.br

___________________________________

Móveis Morante

▶ CNPJ: 44.512 248/0001-07

🕒 Aberto: Seg a Sex ( 9h às 18h ) e Sab ( 9h às 17h )

🗺📍Rua Cascavel, 306, Guaraituba, Colombo - PR

____________________________________`;

export const META_CATALOG_WHATSAPP_BASE_DESCRIPTION = `🏠 *Móveis Morante*
📍 R. Cascavel, 306 - Guaraituba, Colombo - PR
⌚ Seg a Sex: 9h às 18h | Sáb: 9h às 17h
📞 (41) 99749-3547

――――――――――――`;
