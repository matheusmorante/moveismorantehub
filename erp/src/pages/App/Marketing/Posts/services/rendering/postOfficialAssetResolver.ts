/**
 * postOfficialAssetResolver.ts — Resolução e renderização estrita de Assets Oficiais.
 *
 * Responsabilidade:
 * - Resolver os assets oficiais (Logo e Selo de Oportunidade) com URLs públicas absolutas.
 * - Renderizar a seção textual "ASSETS OFICIAIS (NÃO RECRIAR / NÃO REDESENHAR)".
 * - Garantir que produtos sem oportunidade NÃO recebam qualquer menção ou asset de badge.
 */

import {
  OFFICIAL_MORANTE_LOGO_URL,
  OFFICIAL_QUEIMA_BADGE_URL,
  OFFICIAL_LIQUIDACAO_BADGE_URL,
  OFFICIAL_ASSET_MASTER_RULE,
  buildOfficialLogoStrictInstructions,
  buildOfficialBadgeStrictInstructions,
  normalizeConfiguredAssetUrl,
  normalizeOfficialAssetUrl,
} from '../postOfficialAssetConstants';
import { createOpportunitySealImage } from '../../opportunitySealImage';

export interface ResolvedOfficialAssets {
  logo: {
    name: string;
    url: string;
    role: 'OFFICIAL_ASSET';
    /** Caminho do arquivo local no ZIP. Ex: 'official-assets/logo.png' */
    file?: string | null;
  };
  badge: {
    name: string;
    url: string;
    role: 'OFFICIAL_ASSET';
    opportunityId: string;
    opportunityName?: string;
    /** Caminho do arquivo local no ZIP. Ex: 'official-assets/badge.png' */
    file?: string | null;
  } | null;
}

/**
 * Resolve somente o asset configurado no modelo da Biblioteca de Elementos.
 * `referenceFiles[0]` mantém compatibilidade com selos antigos salvos como anexo.
 */
export function resolveConfiguredBadgeAssetUrl(model: any): string | null {
  const rawUrl =
    model?.generatedAssetUrl ||
    model?.generated_asset_url ||
    model?.referenceFiles?.[0]?.fileUrl ||
    model?.reference_files?.[0]?.fileUrl ||
    model?.reference_files?.[0]?.file_url ||
    null;
  return rawUrl ? normalizeConfiguredAssetUrl(rawUrl) : null;
}

export interface ResolvedOpportunityBadge {
  name: string;
  url: string;
  fallbackUrl?: string;
  opportunityId: string;
  opportunityName: string;
}

/**
 * Extracts normalized opportunity ID, name and object metadata from a product payload.
 */
export function extractProductOpportunityIdentity(
  product?: any | null,
  fallbackOpportunityName?: string
): { oppId: string | null; oppName: string; oppObj: any | null } {
  const oppObj = typeof product?.opportunity === 'object' ? product.opportunity : null;
  const oppId =
    product?.opportunity_id ??
    product?.opportunityId ??
    oppObj?.id ??
    (typeof product?.opportunity === 'string' && product.opportunity.trim()
      ? product.opportunity.trim()
      : null) ??
    (product?.opportunityName?.trim() ? 'opp-by-name' : null);

  const oppName =
    product?.opportunityName ||
    oppObj?.name ||
    fallbackOpportunityName ||
    (typeof product?.opportunity === 'string' ? product.opportunity : '') ||
    '';

  return { oppId, oppName, oppObj };
}

function getModelTimestamp(model: any): number {
  return new Date(
    model?.updatedAt || model?.updated_at || model?.createdAt || model?.created_at || 0
  ).getTime();
}

function resolveLegacyAndOfficialBadgeUrl(
  rawUrl: string | null,
  isQueimaSalvados: boolean,
  isMegaLiquidacao: boolean,
  requireModelPresence: boolean
): string | null {
  if (
    isQueimaSalvados &&
    (rawUrl
      ? rawUrl.includes('1787790409290.png') || rawUrl.includes('1787790000192.png')
      : true)
  ) {
    return OFFICIAL_QUEIMA_BADGE_URL;
  }

  if (
    isMegaLiquidacao &&
    ((rawUrl && rawUrl.includes('344ad767-a385-4854-8042-52c2623f4aef-1787791058007.png')) ||
      (!rawUrl && requireModelPresence))
  ) {
    return OFFICIAL_LIQUIDACAO_BADGE_URL;
  }

  return rawUrl;
}

/**
 * Resolves the official BADGE asset for a product's opportunity using campaign/library models,
 * optionally falling back to opportunity image_url or generated SVG seal for UI copy previews.
 */
export function resolveOpportunityBadgeVisual(params: {
  product?: any | null;
  candidateModels?: any[];
  fallbackUrlOverride?: string | null;
  fallbackOpportunityName?: string;
  allowVisualFallback?: boolean;
}): ResolvedOpportunityBadge | null {
  const {
    product,
    candidateModels = [],
    fallbackUrlOverride = null,
    fallbackOpportunityName,
    allowVisualFallback = false,
  } = params;

  const { oppId, oppName, oppObj } = extractProductOpportunityIdentity(
    product,
    fallbackOpportunityName
  );
  if (!oppId) return null;

  const resolvedOppName = oppName || 'Oportunidade';
  const matchingBadgeModels = candidateModels.filter(
    (m: any) =>
      (m.elementType === 'BADGE' || m.element_type === 'BADGE') &&
      ((oppId && (m.opportunityId === oppId || m.opportunity_id === oppId)) ||
        (oppName && m.name && m.name.toLowerCase().includes(oppName.toLowerCase())))
  );

  const sortedBadgeModels = [...matchingBadgeModels].sort((a: any, b: any) => {
    const urlA = resolveConfiguredBadgeAssetUrl(a);
    const urlB = resolveConfiguredBadgeAssetUrl(b);
    if (urlA && !urlB) return -1;
    if (!urlA && urlB) return 1;
    return getModelTimestamp(b) - getModelTimestamp(a);
  });

  const exactBadgeModel = sortedBadgeModels[0] || null;
  const isQueimaSalvados = /queima|salvad/i.test(`${resolvedOppName} ${oppId}`);
  const isMegaLiquidacao =
    /mega[\s-]*liquida|liquida[çc][ãa]o|344ad767-a385-4854-8042-52c2623f4aef/i.test(
      `${resolvedOppName} ${oppId}`
    );

  if (!exactBadgeModel && !allowVisualFallback) {
    return null;
  }

  let badgeUrl = exactBadgeModel
    ? resolveConfiguredBadgeAssetUrl(exactBadgeModel)
    : fallbackUrlOverride;

  badgeUrl = resolveLegacyAndOfficialBadgeUrl(
    badgeUrl,
    isQueimaSalvados,
    isMegaLiquidacao,
    Boolean(exactBadgeModel)
  );

  if (!badgeUrl) {
    badgeUrl = product?.opportunityImageUrl || oppObj?.image_url || null;
  }

  const sealFallbackUrl = allowVisualFallback
    ? isQueimaSalvados
      ? OFFICIAL_QUEIMA_BADGE_URL
      : isMegaLiquidacao
        ? OFFICIAL_LIQUIDACAO_BADGE_URL
        : createOpportunitySealImage({
            id: String(oppId),
            name: resolvedOppName,
            slug: oppObj?.slug,
            badge_color: oppObj?.badge_color,
            border_color: oppObj?.border_color,
          })
    : null;

  if (!badgeUrl) {
    badgeUrl = sealFallbackUrl;
  }

  if (!badgeUrl) return null;

  return {
    name:
      exactBadgeModel?.name ||
      (isQueimaSalvados
        ? 'Selo Queima dos Salvados'
        : isMegaLiquidacao
          ? 'Selo Mega Liquidação'
          : 'Selo de Oportunidade'),
    url: badgeUrl,
    fallbackUrl: sealFallbackUrl && sealFallbackUrl !== badgeUrl ? sealFallbackUrl : undefined,
    opportunityId: String(oppId),
    opportunityName: resolvedOppName,
  };
}

export function resolveOfficialAssets(params: {
  product?: any | null;
  activeModels?: any[];
  elementModels?: any[];
}): ResolvedOfficialAssets {
  const { product, activeModels = [], elementModels = [] } = params;
  const candidateModels = [...activeModels, ...elementModels];

  // 1. Resolver LOGO oficial (sempre ativo com URL absoluta)
  let logoUrl = OFFICIAL_MORANTE_LOGO_URL;
  const logoModel = candidateModels.find(
    (m: any) =>
      m.elementType === 'LOGO' ||
      m.element_type === 'LOGO' ||
      (/logo|marca/i.test(m.name || '') && !/selo|badge/i.test(m.name || ''))
  );
  if (logoModel?.generatedAssetUrl || logoModel?.generated_asset_url) {
    logoUrl = normalizeOfficialAssetUrl(
      logoModel.generatedAssetUrl || logoModel.generated_asset_url
    );
  }

  // 2. Resolver BADGE oficial (SOMENTE se o produto tiver modelo BADGE correspondente na campanha/biblioteca)
  const resolvedBadge = resolveOpportunityBadgeVisual({
    product,
    candidateModels,
    allowVisualFallback: false,
  });

  const badge: ResolvedOfficialAssets['badge'] = resolvedBadge
    ? {
        name: resolvedBadge.name,
        url: resolvedBadge.url,
        role: 'OFFICIAL_ASSET',
        opportunityId: resolvedBadge.opportunityId,
        opportunityName: resolvedBadge.opportunityName,
      }
    : null;

  return {
    logo: {
      name: 'Logo Oficial Móveis Morante',
      url: logoUrl,
      role: 'OFFICIAL_ASSET',
    },
    badge,
  };
}

const SEP = '='.repeat(50);
const SUB_SEP = '-'.repeat(50);

export function renderOfficialAssetsPromptSection(
  assets: ResolvedOfficialAssets,
  options: { localFilesOnly?: boolean } = {}
): string {
  const lines: string[] = [
    SEP,
    'ASSETS OFICIAIS (NÃO RECRIAR / NÃO REDESENHAR)',
    SEP,
    OFFICIAL_ASSET_MASTER_RULE,
    '',
  ];

  if (!options.localFilesOnly || assets.logo.file) {
    lines.push(buildOfficialLogoStrictInstructions(assets.logo.url, assets.logo.file));
  }

  if (assets.badge && (!options.localFilesOnly || assets.badge.file)) {
    lines.push('');
    lines.push(SUB_SEP);
    lines.push('');
    lines.push(
      buildOfficialBadgeStrictInstructions(
        assets.badge.url,
        assets.badge.opportunityName || 'Oportunidade',
        assets.badge.file || null
      )
    );
  }

  return lines.join('\n');
}
