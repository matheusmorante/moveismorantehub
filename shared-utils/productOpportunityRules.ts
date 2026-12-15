export interface BasicOpportunityOption {
  readonly id: string;
  readonly name?: string | null;
  readonly slug?: string | null;
  readonly image_url?: string | null;
}

export type CatalogOpportunityKind = 'salvados' | 'liquidacao' | 'ultima_unidade' | 'custom';

export interface CatalogOpportunitySeal {
  readonly kind: CatalogOpportunityKind;
  readonly label: string;
  readonly imagePath: string | null;
  readonly alt: string;
  readonly width: number | null;
  readonly height: number | null;
}

/**
 * Resolves the canonical seal metadata used by the Digital Catalog for an opportunity,
 * falling back to `image_url` only for custom opportunities outside the catalog presets.
 */
export function resolveCatalogOpportunitySeal(
  opportunity?: Pick<BasicOpportunityOption, 'name' | 'slug' | 'image_url'> | null,
): CatalogOpportunitySeal | null {
  if (!opportunity) return null;

  const rawName = (opportunity.name || '').trim();
  const lowerName = rawName.toLowerCase();
  const slug = (opportunity.slug || '').trim().toLowerCase();

  if (slug === 'salvado' || lowerName.includes('salvado')) {
    return {
      kind: 'salvados',
      label: 'Queima dos Salvados',
      imagePath: '/images/queima-salvados-badge.png',
      alt: 'Queima dos Salvados',
      width: 1956,
      height: 804,
    };
  }

  if (slug === 'liquidacao' || lowerName.includes('liquida')) {
    return {
      kind: 'liquidacao',
      label: 'Mega Liquidação',
      imagePath: '/images/mega-liquidacao-badge.png',
      alt: 'Mega Liquidação',
      width: 2164,
      height: 727,
    };
  }

  if (slug === 'mostruario' || /últimas?\s+(?:unidades?|peças?)/i.test(rawName)) {
    return {
      kind: 'ultima_unidade',
      label: 'Última Unidade',
      imagePath: '/images/ultima-unidade-badge.png',
      alt: 'Última Unidade',
      width: 2172,
      height: 724,
    };
  }

  return {
    kind: 'custom',
    label: rawName,
    imagePath: opportunity.image_url?.trim() || null,
    alt: rawName || 'Selo de oportunidade',
    width: null,
    height: null,
  };
}

/**
 * Identifies whether an opportunity represents the "Queima dos Salvados" stock flow.
 */
export function isSalvadoOpportunity(
  opportunity?: Pick<BasicOpportunityOption, 'name' | 'slug'> | null,
): boolean {
  const slug = opportunity?.slug?.trim().toLowerCase();
  return slug === 'salvado' || Boolean(opportunity?.name?.toLowerCase().includes('salvado'));
}

/**
 * Finds the first active opportunity matching "Salvado" in a list.
 */
export function findSalvadoOpportunity<T extends BasicOpportunityOption>(
  opportunities: readonly T[],
): T | undefined {
  return opportunities.find((opportunity) => isSalvadoOpportunity(opportunity));
}

/**
 * Filters opportunities available for selection according to the product stock origin.
 * Salvado opportunities are hidden when the product is conventional or has no origin yet.
 */
export function filterOpportunitiesForProductKind<T extends BasicOpportunityOption>(
  opportunities: readonly T[],
  productKind?: string | null,
): T[] {
  if (!productKind || productKind === 'normal') {
    return opportunities.filter((opportunity) => !isSalvadoOpportunity(opportunity));
  }
  return [...opportunities];
}
