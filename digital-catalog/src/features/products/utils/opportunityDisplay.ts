import { getOpportunityTitleColor } from '@/lib/product-card-style';
import {
  resolveCatalogOpportunitySeal,
  type CatalogOpportunityKind,
} from '../../../../../shared-utils/productOpportunityRules';

export type OpportunityVisualKind = CatalogOpportunityKind;

export interface ProductOpportunityLike {
  name?: string | null;
  slug?: string | null;
  badge_color?: string | null;
  border_color?: string | null;
  border_style?: string | null;
  badge_animation?: string | null;
  title_color?: string | null;
}

export interface OpportunityBadgeImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface OpportunityVisualMeta {
  kind: OpportunityVisualKind;
  label: string;
  badgeImage: OpportunityBadgeImage | null;
  backgroundColor: string;
}

/**
 * Classifies an opportunity consistently for both catalog cards and product detail pages.
 */
export function resolveOpportunityVisualMeta(
  opportunity?: ProductOpportunityLike | null
): OpportunityVisualMeta | null {
  const seal = resolveCatalogOpportunitySeal(opportunity);
  if (!seal) return null;

  const badgeImage: OpportunityBadgeImage | null =
    seal.kind !== 'custom' && seal.imagePath && seal.width && seal.height
      ? {
          src: seal.imagePath,
          alt: seal.alt,
          width: seal.width,
          height: seal.height,
        }
      : null;

  if (seal.kind === 'salvados') {
    return {
      kind: seal.kind,
      label: seal.label,
      badgeImage,
      backgroundColor: '#EA580C',
    };
  }

  if (seal.kind === 'liquidacao') {
    return {
      kind: seal.kind,
      label: seal.label,
      badgeImage,
      backgroundColor: '#FACC15',
    };
  }

  const rawName = (opportunity?.name || '').trim();
  return {
    kind: seal.kind,
    label: seal.label,
    badgeImage,
    backgroundColor: getOpportunityTitleColor({
      name: rawName,
      slug: opportunity?.slug || undefined,
      badge_color: opportunity?.badge_color,
    }),
  };
}
