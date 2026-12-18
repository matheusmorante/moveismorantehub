import { supabase } from '@/pages/utils/supabaseConfig';
import { withAbortTimeout } from '../../../../../../shared-utils/core/withAbortTimeout';
import type Product from '../../../types/product.type';

export interface TrashEligibilityEntry {
  can_trash: boolean;
  trash_block_reason: string | null;
}

interface TrashEligibilityRow {
  product_id?: string | number | null;
  can_trash?: boolean | null;
  trash_block_reason?: string | null;
}

export interface ActiveCampaignPriceRow {
  product_id?: string | number | null;
  variation_id?: string | number | null;
  promotion_id?: string | number | null;
  promotion_name?: string | null;
  promotion_discount_percent?: number | null;
}

/** Busca em lote a elegibilidade de exclusão para lixeira e promoções ativas por produto/variação. */
export async function fetchProductsBatchMetadata(
  productUuids: string[],
  includeTrashEligibility: boolean,
  signal?: AbortSignal
): Promise<{
  eligibilityMap: Map<string, TrashEligibilityEntry>;
  campaignByProduct: Map<string, ActiveCampaignPriceRow>;
  campaignByVariation: Map<string, ActiveCampaignPriceRow>;
}> {
  const eligibilityMap = new Map<string, TrashEligibilityEntry>();
  const campaignByProduct = new Map<string, ActiveCampaignPriceRow>();
  const campaignByVariation = new Map<string, ActiveCampaignPriceRow>();

  if (!productUuids.length) {
    return { eligibilityMap, campaignByProduct, campaignByVariation };
  }

  const [eligibilityResult, campaignResult] = await Promise.allSettled([
    includeTrashEligibility
      ? withAbortTimeout(
          supabase.rpc('get_products_trash_eligibility', { p_product_ids: productUuids }),
          'products:trash-eligibility',
          undefined,
          signal
        )
      : Promise.resolve({ data: [] as TrashEligibilityRow[], error: null }),
    withAbortTimeout(
      supabase
        .from('active_campaign_prices')
        .select('product_id, variation_id, promotion_id, promotion_name, promotion_discount_percent')
        .in('product_id', productUuids),
      'products:active-campaign-prices',
      undefined,
      signal
    ),
  ]);

  if (signal?.aborted) throw new DOMException('Busca de produtos cancelada.', 'AbortError');

  if (
    eligibilityResult.status === 'fulfilled' &&
    !eligibilityResult.value.error &&
    Array.isArray(eligibilityResult.value.data)
  ) {
    for (const item of eligibilityResult.value.data as TrashEligibilityRow[]) {
      if (item.product_id) {
        eligibilityMap.set(String(item.product_id), {
          can_trash: Boolean(item.can_trash),
          trash_block_reason: item.trash_block_reason || null,
        });
      }
    }
  } else if (eligibilityResult.status === 'rejected') {
    console.warn(
      '[ProductService] Falha ao verificar elegibilidade de lixeira em lote:',
      eligibilityResult.reason
    );
  }

  if (campaignResult.status === 'fulfilled' && !campaignResult.value.error) {
    for (const campaign of (campaignResult.value.data || []) as ActiveCampaignPriceRow[]) {
      if (campaign.variation_id) {
        campaignByVariation.set(String(campaign.variation_id), campaign);
      } else if (campaign.product_id) {
        campaignByProduct.set(String(campaign.product_id), campaign);
      }
    }
  } else {
    throw campaignResult.status === 'rejected'
      ? campaignResult.reason
      : campaignResult.value.error;
  }

  return { eligibilityMap, campaignByProduct, campaignByVariation };
}

/** Aplica dados de campanha promocional e motivo de bloqueio da lixeira ao produto e suas variações. */
export function enrichProductWithMetadata(
  product: Product,
  eligibilityMap: Map<string, TrashEligibilityEntry>,
  campaignByProduct: Map<string, ActiveCampaignPriceRow>,
  campaignByVariation: Map<string, ActiveCampaignPriceRow>
): Product {
  const productCampaign = campaignByProduct.get(String(product.id || ''));
  const currentProduct: Product = productCampaign
    ? {
        ...product,
        promotionId: String(productCampaign.promotion_id),
        promotionName: String(productCampaign.promotion_name || ''),
        promotionDiscountPercent: Number(productCampaign.promotion_discount_percent || 0),
      }
    : product;

  currentProduct.variations = currentProduct.variations?.map((variation) => {
    const campaign = campaignByVariation.get(String(variation.id));
    return campaign
      ? {
          ...variation,
          promotionId: String(campaign.promotion_id),
          promotionName: String(campaign.promotion_name || ''),
          promotionDiscountPercent: Number(campaign.promotion_discount_percent || 0),
        }
      : variation;
  });

  const eligibility = product.id ? eligibilityMap.get(product.id) : undefined;
  if (eligibility) {
    currentProduct.can_trash = eligibility.can_trash;
    currentProduct.trash_block_reason = eligibility.trash_block_reason;
  } else {
    currentProduct.can_trash = false;
    currentProduct.trash_block_reason = currentProduct.isDraft
      ? 'Rascunhos devem ser descartados diretamente'
      : 'Validando elegibilidade...';
  }

  return currentProduct;
}
