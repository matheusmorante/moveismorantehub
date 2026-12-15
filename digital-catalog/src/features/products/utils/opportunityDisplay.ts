import { getOpportunityTitleColor } from '@/lib/product-card-style';

export type OpportunityVisualKind = 'salvados' | 'liquidacao' | 'ultima_unidade' | 'custom';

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
  if (!opportunity) return null;

  const rawName = (opportunity.name || '').trim();
  const lowerName = rawName.toLowerCase();
  const slug = (opportunity.slug || '').trim().toLowerCase();

  if (slug === 'salvado' || lowerName.includes('salvado')) {
    return {
      kind: 'salvados',
      label: 'Queima dos Salvados',
      badgeImage: {
        src: '/images/queima-salvados-badge.png',
        alt: 'Queima dos Salvados',
        width: 1956,
        height: 804,
      },
      backgroundColor: '#EA580C',
    };
  }

  if (slug === 'liquidacao' || lowerName.includes('liquida')) {
    return {
      kind: 'liquidacao',
      label: 'Mega Liquidação',
      badgeImage: {
        src: '/images/mega-liquidacao-badge.png',
        alt: 'Mega Liquidação',
        width: 2164,
        height: 727,
      },
      backgroundColor: '#FACC15',
    };
  }

  if (slug === 'mostruario' || /últimas?\s+(?:unidades?|peças?)/i.test(rawName)) {
    return {
      kind: 'ultima_unidade',
      label: 'Última Unidade',
      badgeImage: {
        src: '/images/ultima-unidade-badge.png',
        alt: 'Última Unidade',
        width: 2172,
        height: 724,
      },
      backgroundColor: getOpportunityTitleColor({
        name: rawName,
        slug: opportunity.slug || undefined,
        badge_color: opportunity.badge_color,
      }),
    };
  }

  return {
    kind: 'custom',
    label: rawName,
    badgeImage: null,
    backgroundColor: getOpportunityTitleColor({
      name: rawName,
      slug: opportunity.slug || undefined,
      badge_color: opportunity.badge_color,
    }),
  };
}
