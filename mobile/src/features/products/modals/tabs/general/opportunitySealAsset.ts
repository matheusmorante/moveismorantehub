import type { ImageSourcePropType } from 'react-native';
import {
  resolveCatalogOpportunitySeal,
  type BasicOpportunityOption,
  type CatalogOpportunityKind,
} from '../../../../../../../shared-utils/productOpportunityRules';

const DIGITAL_CATALOG_PUBLIC_BASE_URL = 'https://www.moveismorante.com.br';

function resolveLocalCatalogSealAsset(
  kind: Exclude<CatalogOpportunityKind, 'custom'>,
  fallbackPath: string,
): ImageSourcePropType {
  try {
    switch (kind) {
      case 'salvados':
        return require('../../../../../../assets/seals/queima-salvados-badge.png');
      case 'liquidacao':
        return require('../../../../../../assets/seals/mega-liquidacao-badge.png');
      case 'ultima_unidade':
        return require('../../../../../../assets/seals/ultima-unidade-badge.png');
    }
  } catch {
    return { uri: `${DIGITAL_CATALOG_PUBLIC_BASE_URL}${fallbackPath}` };
  }
}

export interface MobileOpportunitySealSource {
  readonly source: ImageSourcePropType;
  readonly alt: string;
}

/**
 * Resolves the Digital Catalog seal asset for the mobile product form and opportunity selector.
 */
export function resolveMobileOpportunitySealSource(
  opportunity?: Pick<BasicOpportunityOption, 'name' | 'slug' | 'image_url'> | null,
): MobileOpportunitySealSource | null {
  const seal = resolveCatalogOpportunitySeal(opportunity);
  if (!seal || !seal.imagePath) return null;

  if (seal.kind !== 'custom') {
    return {
      source: resolveLocalCatalogSealAsset(seal.kind, seal.imagePath),
      alt: seal.alt,
    };
  }

  return {
    source: { uri: seal.imagePath },
    alt: seal.alt,
  };
}
