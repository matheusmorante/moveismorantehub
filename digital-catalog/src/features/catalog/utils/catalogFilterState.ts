import {
  resolveCategoryIdsFromSlugsOrIds,
  resolveOpportunityIdFromSlug,
  resolveSlugFromOpportunityId,
  resolveSlugsFromCategoryIds,
} from '@/lib/slug-utils';

export type CatalogSortBy = 'newest' | 'price-asc' | 'price-desc';

export interface CatalogFilters {
  envs: string[];
  cats: string[];
  search: string;
  minPrice: number;
  maxPrice: number;
  type: string;
  sortBy: CatalogSortBy;
}

export interface CatalogCategoryMeta {
  id: string;
  name: string;
  slug?: string | null;
  type?: string | null;
}

export interface CatalogOpportunityMeta {
  id: string;
  name: string;
  slug?: string | null;
  badge_color?: string | null;
  border_color?: string | null;
  border_style?: string | null;
  badge_animation?: string | null;
  title_color?: string | null;
}

export interface CatalogFilterBadge {
  id: string;
  label: string;
  onRemove: () => void;
}

export const INITIAL_CATALOG_FILTERS: CatalogFilters = {
  envs: [],
  cats: [],
  search: '',
  minPrice: 0,
  maxPrice: 10000,
  type: 'all',
  sortBy: 'newest',
};

const PRICE_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Parses URL search params into normalized storefront filter IDs.
 */
export function parseCatalogFiltersFromSearchParams(
  searchParams: Pick<URLSearchParams, 'get'>,
  categories: readonly CatalogCategoryMeta[],
  opportunities: readonly CatalogOpportunityMeta[]
): CatalogFilters {
  const envsParam = searchParams.get('ambientes') || searchParams.get('envs');
  const catsParam = searchParams.get('categorias') || searchParams.get('cats');
  const search = searchParams.get('search') || '';
  const rawType = searchParams.get('type') || 'all';
  const minPriceParam = searchParams.get('minPrice');
  const maxPriceParam = searchParams.get('maxPrice');

  const rawEnvs = envsParam ? envsParam.split(',') : [];
  const rawCats = catsParam ? catsParam.split(',') : [];

  const mutableCategories = [...categories];
  const mutableOpportunities = [...opportunities];

  const envs =
    categories.length > 0
      ? resolveCategoryIdsFromSlugsOrIds(
          rawEnvs,
          mutableCategories.filter((category) => category.type === 'environment')
        )
      : rawEnvs;
  const cats =
    categories.length > 0
      ? resolveCategoryIdsFromSlugsOrIds(
          rawCats,
          mutableCategories.filter((category) => category.type === 'category')
        )
      : rawCats;
  const type =
    opportunities.length > 0 ? resolveOpportunityIdFromSlug(rawType, mutableOpportunities) : rawType;

  return {
    envs,
    cats,
    search,
    type,
    sortBy: 'newest',
    minPrice: minPriceParam ? parseInt(minPriceParam, 10) : 0,
    maxPrice: maxPriceParam ? parseInt(maxPriceParam, 10) : 10000,
  };
}

/**
 * Builds canonical URLSearchParams when applying a partial filter update.
 */
export function buildCatalogSearchParams(
  currentSearchParamsString: string,
  newFilters: Partial<CatalogFilters>,
  categories: readonly CatalogCategoryMeta[],
  opportunities: readonly CatalogOpportunityMeta[]
): { normalizedPatch: Partial<CatalogFilters>; queryString: string } {
  const isProductSearch =
    typeof newFilters.search === 'string' && newFilters.search.trim().length > 0;
  const normalizedPatch: Partial<CatalogFilters> = isProductSearch
    ? { ...newFilters, envs: [], cats: [] }
    : newFilters;
  const params = new URLSearchParams(currentSearchParamsString);
  const mutableCategories = [...categories];
  const mutableOpportunities = [...opportunities];

  if (normalizedPatch.search !== undefined) {
    if (normalizedPatch.search) {
      params.set('search', normalizedPatch.search);
      params.delete('ambientes');
      params.delete('categorias');
      params.delete('envs');
      params.delete('cats');
    } else {
      params.delete('search');
    }
  }

  if (normalizedPatch.envs !== undefined) {
    if (normalizedPatch.envs.length > 0) {
      params.set(
        'ambientes',
        resolveSlugsFromCategoryIds(normalizedPatch.envs, mutableCategories).join(',')
      );
    } else {
      params.delete('ambientes');
    }
    params.delete('envs');
    if (newFilters.cats === undefined) {
      params.delete('categorias');
      params.delete('cats');
    }
  }

  if (normalizedPatch.cats !== undefined) {
    if (normalizedPatch.cats.length > 0) {
      params.set(
        'categorias',
        resolveSlugsFromCategoryIds(normalizedPatch.cats, mutableCategories).join(',')
      );
    } else {
      params.delete('categorias');
    }
    params.delete('cats');
  }

  if (normalizedPatch.type !== undefined) {
    if (normalizedPatch.type && normalizedPatch.type !== 'all') {
      params.set('type', resolveSlugFromOpportunityId(normalizedPatch.type, mutableOpportunities));
    } else {
      params.delete('type');
    }
  }

  params.delete('sortBy');

  if (normalizedPatch.minPrice !== undefined) {
    if (normalizedPatch.minPrice > 0) params.set('minPrice', String(normalizedPatch.minPrice));
    else params.delete('minPrice');
  }

  if (normalizedPatch.maxPrice !== undefined) {
    if (normalizedPatch.maxPrice < 10000) params.set('maxPrice', String(normalizedPatch.maxPrice));
    else params.delete('maxPrice');
  }

  return { normalizedPatch, queryString: params.toString() };
}

export function buildCatalogPageTitle(
  filters: CatalogFilters,
  categories: readonly CatalogCategoryMeta[],
  opportunities: readonly CatalogOpportunityMeta[]
): string {
  const hasBaseNavigationFilter = filters.envs.length > 0 || filters.cats.length > 0;
  if (hasBaseNavigationFilter) {
    const selectedCategories = categories
      .filter((category) => filters.cats.includes(category.id))
      .map((category) => category.name);
    const selectedEnvironments = categories
      .filter((category) => filters.envs.includes(category.id))
      .map((category) => category.name);
    const labels = [...selectedCategories, ...selectedEnvironments];
    return labels.length > 0 ? `Produtos em ${labels.join(', ')}` : 'Resultados da pesquisa';
  }

  if (filters.type !== 'all') {
    const selectedOpportunity = opportunities.find(
      (opportunity) => String(opportunity.id) === String(filters.type)
    );
    if (selectedOpportunity?.name) return selectedOpportunity.name;
    if (filters.type === 'salvados') return 'Queima dos Salvados';
    if (filters.type === 'liquidacao') return 'Mega Liquidação';
    return 'Ofertas';
  }

  return 'Catálogo de Produtos';
}

export function buildCatalogFilterBadges(
  filters: CatalogFilters,
  onClearPriceRange: () => void
): CatalogFilterBadge[] {
  const hasPriceRange = filters.minPrice > 0 || filters.maxPrice < 10000;
  if (!hasPriceRange) return [];

  const label =
    filters.minPrice > 0 && filters.maxPrice < 10000
      ? `Faixa de preço: ${PRICE_FORMATTER.format(filters.minPrice)} a ${PRICE_FORMATTER.format(filters.maxPrice)}`
      : filters.minPrice > 0
        ? `Faixa de preço: a partir de ${PRICE_FORMATTER.format(filters.minPrice)}`
        : `Faixa de preço: até ${PRICE_FORMATTER.format(filters.maxPrice)}`;

  return [
    {
      id: 'price-range',
      label,
      onRemove: onClearPriceRange,
    },
  ];
}
