export interface BasicOpportunityOption {
  readonly id: string;
  readonly name?: string | null;
}

/**
 * Identifies whether an opportunity represents the "Queima dos Salvados" stock flow.
 */
export function isSalvadoOpportunity(opportunity?: Pick<BasicOpportunityOption, 'name'> | null): boolean {
  return Boolean(opportunity?.name?.toLowerCase().includes('salvado'));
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
