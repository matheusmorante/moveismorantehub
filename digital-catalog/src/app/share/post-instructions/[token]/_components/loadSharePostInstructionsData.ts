import { supabase } from '@/lib/supabase/client';

export interface SharePostInstructionsData {
  token: string;
  revokedOrMissing: boolean;
  productName: string;
  productPrice: number;
  productOldPrice: number;
  productCatalogUrl: string;
  productImages: {
    primary?: { url: string; variationName?: string } | null;
    primaryVariation?: { name?: string } | null;
    openView?: { url: string } | null;
    variations?: Array<{ variationId?: string; url: string; variationName?: string }>;
  };
  validation: { valid: boolean };
  activeCampaigns: Array<{
    id: string;
    name: string;
    slug?: string | null;
    instructions?: string | null;
  }>;
  allModels: Array<{
    id: string;
    campaign_id?: string | null;
    opportunity_id?: string | null;
    element_type?: string | null;
    generated_asset_url?: string | null;
    name?: string | null;
    prompt?: string | null;
    instructions?: string | null;
  }>;
  officialBadgeUrl: string | null;
  officialBadgeName: string;
  officialLogoUrl: string;
  promptConstants: {
    absoluteFidelityRule: string;
    officialAssetMasterRule: string;
    officialLogoStrictInstructions: string;
    officialBadgeStrictInstructions: string;
    renderedImagesSection: string;
  };
}

type ShareCampaignModelRow = SharePostInstructionsData['allModels'][number];

const SHARE_PRODUCT_COLUMNS =
  'id, name, price, promo_price, slug, opportunity_id, images, product_images(image_url, is_main), product_variations(id, name, image_url)';

/** Valida o token de compartilhamento e carrega produto, imagens, campanhas e assets oficiais. */
export async function loadSharePostInstructionsData(
  token: string
): Promise<SharePostInstructionsData | null> {
  const { data: shareToken } = await supabase
    .from('post_share_tokens')
    .select('token, revoked_at, product_id, variation_id')
    .eq('token', token)
    .maybeSingle();

  if (!shareToken || shareToken.revoked_at) return null;

  const [{ data: rawProduct }, { data: campaigns }] = await Promise.all([
    supabase
      .from('products')
      .select(SHARE_PRODUCT_COLUMNS)
      .eq('id', shareToken.product_id)
      .maybeSingle(),
    supabase
      .from('post_creator_campaigns')
      .select('id, name, slug, instructions, formats')
      .eq('active', true)
      .order('created_at', { ascending: false }),
  ]);
  const product = rawProduct as Record<string, any> | null;

  const {
    resolveProductImages,
    renderProductImagesPromptSection,
    ABSOLUTE_FIDELITY_RULE,
    OFFICIAL_MORANTE_LOGO_URL,
    OFFICIAL_QUEIMA_BADGE_URL,
    OFFICIAL_ASSET_MASTER_RULE,
    OFFICIAL_LOGO_STRICT_INSTRUCTIONS,
    buildOfficialBadgeStrictInstructions,
  } = await import('@/services/postProductImageResolver');

  const { productImages, validation } = resolveProductImages({
    product,
    selectedVariationId: shareToken.variation_id,
  });

  const productName = product?.name || 'Produto Móveis Morante';
  const productPrice = product?.sale_price || product?.price || 0;
  const productOldPrice = product?.old_price || 0;
  const productCatalogUrl = `https://moveismorante.com.br/produto/${product?.slug || shareToken.product_id}${shareToken.variation_id ? `?var=${shareToken.variation_id}` : ''}`;

  const activeCampaigns = campaigns || [];
  const productOpportunityId = product?.opportunity_id || null;
  const activeCampaignIds = activeCampaigns.map((campaign) => campaign.id).filter(Boolean);

  let models: ShareCampaignModelRow[] = [];
  if (activeCampaignIds.length > 0 || productOpportunityId) {
    let modelsQuery = supabase
      .from('campaign_element_models')
      .select(
        'id, campaign_id, opportunity_id, element_type, generated_asset_url, name, prompt, instructions'
      );

    if (activeCampaignIds.length > 0 && productOpportunityId) {
      modelsQuery = modelsQuery.or(
        `campaign_id.in.(${activeCampaignIds.join(',')}),opportunity_id.eq.${productOpportunityId}`
      );
    } else if (activeCampaignIds.length > 0) {
      modelsQuery = modelsQuery.in('campaign_id', activeCampaignIds);
    } else {
      modelsQuery = modelsQuery.eq('opportunity_id', productOpportunityId);
    }

    const { data } = await modelsQuery;
    models = (data || []) as ShareCampaignModelRow[];
  }

  const allModels = models.filter((model) => {
    if (model.element_type === 'BADGE') {
      if (!productOpportunityId) return false;
      return model.opportunity_id === productOpportunityId;
    }
    return true;
  });

  let officialBadgeUrl: string | null = null;
  let officialBadgeName = 'Selo Oficial';
  if (productOpportunityId) {
    const oppBadgeModel = allModels.find(
      (model) => model.element_type === 'BADGE' && model.opportunity_id === productOpportunityId
    );
    officialBadgeUrl =
      oppBadgeModel?.generated_asset_url ||
      product?.opportunity?.image_url ||
      OFFICIAL_QUEIMA_BADGE_URL;
    officialBadgeName = oppBadgeModel?.name || product?.opportunity?.name || 'Selo Oficial';
  }

  return {
    token,
    revokedOrMissing: false,
    productName,
    productPrice,
    productOldPrice,
    productCatalogUrl,
    productImages,
    validation,
    activeCampaigns,
    allModels,
    officialBadgeUrl,
    officialBadgeName,
    officialLogoUrl: OFFICIAL_MORANTE_LOGO_URL,
    promptConstants: {
      absoluteFidelityRule: ABSOLUTE_FIDELITY_RULE,
      officialAssetMasterRule: OFFICIAL_ASSET_MASTER_RULE,
      officialLogoStrictInstructions: OFFICIAL_LOGO_STRICT_INSTRUCTIONS,
      officialBadgeStrictInstructions: officialBadgeUrl
        ? buildOfficialBadgeStrictInstructions(officialBadgeUrl, officialBadgeName)
        : '',
      renderedImagesSection: renderProductImagesPromptSection(productImages),
    },
  };
}
