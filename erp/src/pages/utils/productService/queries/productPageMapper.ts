import type Product from '../../../types/product.type';
import type { ProductQueryFilterOptions } from '../mapping/productFilterBuilder';
import { mapFromDB } from '../mapping/productMapper';
import {
  mapProductComponentAutocompleteCandidate,
  PRODUCT_COMPONENT_AUTOCOMPLETE_COLUMNS,
} from './productAutocompleteCandidateMapper';
import {
  enrichProductWithMetadata,
  type ActiveCampaignPriceRow,
  type TrashEligibilityEntry,
} from './productBatchMetadata';
import { LIGHT_COLUMNS_WITH_CATS, SALES_ORDER_AUTOCOMPLETE_COLUMNS } from './productQueryProjections';

export type RawProductRow = Record<string, unknown> & {
  id?: unknown;
  variation_details?: unknown;
};

export const SORT_COLUMN_MAP: Record<string, string> = {
  description: 'description',
  unitPrice: 'unit_price',
  stock: 'stock',
  code: 'code',
  createdAt: 'created_at',
  updatedAt: 'product_list_updated_at',
  category: 'category',
};

export const resolvePageProjection = (
  productProjection?: 'componentAutocomplete' | 'salesOrderAutocomplete'
): string => {
  if (productProjection === 'componentAutocomplete') return PRODUCT_COMPONENT_AUTOCOMPLETE_COLUMNS;
  if (productProjection === 'salesOrderAutocomplete') return SALES_ORDER_AUTOCOMPLETE_COLUMNS;
  return LIGHT_COLUMNS_WITH_CATS;
};

export const buildProductsPageFilters = (params: {
  options?: ProductQueryFilterOptions;
  isComponentAutocomplete: boolean;
  isSalesOrderAutocomplete: boolean;
  includeCompositions?: boolean;
  searchVariationsAsEmbed: boolean;
}) => ({
  ...params.options,
  ...(params.isComponentAutocomplete ? { excludeCombos: true } : {}),
  ...(params.isSalesOrderAutocomplete
    ? params.includeCompositions
      ? { excludeCombos: false, productsAndCompositionsOnly: true }
      : { excludeCombos: true, productsOnly: true }
    : {}),
  searchVariationsAsEmbed: params.searchVariationsAsEmbed,
});

export function mapProductsPageRows(params: {
  rows: RawProductRow[];
  isComponentAutocomplete: boolean;
  isSalesOrderAutocomplete: boolean;
  eligibilityMap: Map<string, TrashEligibilityEntry>;
  campaignByProduct: Map<string, ActiveCampaignPriceRow>;
  campaignByVariation: Map<string, ActiveCampaignPriceRow>;
}): Product[] {
  const {
    rows,
    isComponentAutocomplete,
    isSalesOrderAutocomplete,
    eligibilityMap,
    campaignByProduct,
    campaignByVariation,
  } = params;

  return rows.map((row, idx) => {
    const baseProduct = isComponentAutocomplete
      ? mapProductComponentAutocompleteCandidate(row, idx)
      : mapFromDB(
          isSalesOrderAutocomplete
            ? { ...row, technical_specs: { variationDetails: row.variation_details } }
            : row,
          idx
        );
    return enrichProductWithMetadata(
      baseProduct,
      eligibilityMap,
      campaignByProduct,
      campaignByVariation
    );
  });
}
