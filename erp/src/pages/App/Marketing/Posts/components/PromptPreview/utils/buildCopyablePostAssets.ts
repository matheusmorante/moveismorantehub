import { PostProductImagesSpec, PostOfficialAssetsSpec } from '../../../types/postSpecification';
import { ElementModel } from '../../../types/postCreator';
import {
  OFFICIAL_PRICING_CONTAINER_EXAMPLE_URL,
  OFFICIAL_FOOTER_BENEFITS_URL,
} from '../../../services/postOfficialAssetConstants';
import { resolveOpportunityBadgeVisual } from '../../../services/rendering/postOfficialAssetResolver';

export interface CopyablePostAssetItem {
  id: string;
  order: number;
  label: string;
  badge: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  url: string;
  fallbackUrl?: string;
  aspectClass?: string;
  canChange?: boolean;
}

interface BuildCopyablePostAssetsParams {
  productImages: PostProductImagesSpec | null;
  officialAssets: PostOfficialAssetsSpec | null;
  product?: any | null;
  models?: ElementModel[];
  elementModels?: ElementModel[];
}

/**
 * Builds the ordered list of copyable product photos and official marketing assets for AI post prompts.
 */
export function buildCopyablePostAssets({
  productImages,
  officialAssets,
  product,
  models = [],
  elementModels = [],
}: BuildCopyablePostAssetsParams): CopyablePostAssetItem[] {
  const items: CopyablePostAssetItem[] = [];
  let orderIndex = 1;

  if (productImages?.primary?.url) {
    items.push({
      id: 'primary',
      order: orderIndex++,
      label: 'Foto Principal',
      badge: '1. PRINCIPAL',
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
      title:
        productImages.primary.variationName ||
        productImages.primaryVariation?.name ||
        'Variação Principal',
      subtitle: 'Móvel fechado (protagonista da arte)',
      url: productImages.primary.url,
      aspectClass: 'object-cover',
    });
  }

  if (productImages?.openView?.url) {
    items.push({
      id: 'open_view',
      order: orderIndex++,
      label: 'Imagem Secundária',
      badge: '2. IMAGEM SECUNDÁRIA',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      title: 'Segunda foto da variação principal',
      subtitle: 'Pode ser aberta, detalhe ou ângulo diferente',
      url: productImages.openView.url,
      aspectClass: 'object-cover',
      canChange: true,
    });
  }

  if (productImages?.variations && productImages.variations.length > 0) {
    const primaryId = productImages.primaryVariation?.id;
    const primaryUrl = productImages.primary?.url;

    productImages.variations
      .filter((v) => (!primaryId || v.variationId !== primaryId) && (!primaryUrl || v.url !== primaryUrl))
      .forEach((variation) => {
        items.push({
          id: `var-${variation.variationId}`,
          order: orderIndex++,
          label: `Variação: ${variation.variationName}`,
          badge: 'VARIAÇÃO ADICIONAL',
          badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          title: variation.variationName,
          subtitle: 'Foto 1 da variação (compor com borda branca fina)',
          url: variation.url,
          aspectClass: 'object-cover',
        });
      });
  }

  if (officialAssets?.logo?.url) {
    items.push({
      id: 'logo',
      order: orderIndex++,
      label: 'Logo Oficial Móveis Morante',
      badge: '3. LOGO OFICIAL',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      title: 'Móveis Morante',
      subtitle: 'Asset oficial (não redesenhar)',
      url: officialAssets.logo.url,
      aspectClass: 'object-contain p-1 bg-white rounded',
    });
  }

  const resolvedBadge = resolveOpportunityBadgeVisual({
    product,
    candidateModels: [...models, ...elementModels],
    fallbackUrlOverride: officialAssets?.badge?.url || null,
    fallbackOpportunityName: officialAssets?.badge?.opportunityName,
    allowVisualFallback: true,
  });

  if (resolvedBadge) {
    items.push({
      id: 'badge',
      order: orderIndex++,
      label: 'Selo de Oportunidade',
      badge: 'SELO DE OPORTUNIDADE',
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      title: resolvedBadge.name,
      subtitle: resolvedBadge.opportunityName
        ? `Oportunidade: ${resolvedBadge.opportunityName}`
        : 'Selo oficial da oportunidade',
      url: resolvedBadge.url,
      fallbackUrl: resolvedBadge.fallbackUrl,
      aspectClass: 'object-contain p-1 bg-slate-900 rounded',
    });
  }

  items.push({
    id: 'pricing_example',
    order: orderIndex++,
    label: 'Exemplo de Precificação e Parcelamento',
    badge: 'PREÇO & PARCELAS',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    title: 'Container de Preço e Parcelamento',
    subtitle: 'Exemplo visual de layout com De/Por e cartão',
    url: OFFICIAL_PRICING_CONTAINER_EXAMPLE_URL,
    aspectClass: 'object-contain p-1 bg-slate-950 rounded',
  });

  items.push({
    id: 'footer_benefits',
    order: orderIndex++,
    label: 'Rodapé Oficial de Benefícios',
    badge: 'RODAPÉ OFICIAL',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    title: 'Faixa de Rodapé Completa',
    subtitle: 'Entrega Rápida, Montagem Inclusa, Compra Segura e Logo',
    url: OFFICIAL_FOOTER_BENEFITS_URL,
    aspectClass: 'object-contain p-1 bg-slate-950 rounded',
  });

  return items;
}
