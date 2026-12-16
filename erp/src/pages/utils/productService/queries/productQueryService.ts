import { supabase } from '@/pages/utils/supabaseConfig';
import { PRODUCT_VARIATION_FILTER_EMBED } from '../../../../../../shared-utils/productListSearch';
import type Product from '../../../types/product.type';
import { getProductSalesStats, searchHistoricalItems } from './productAnalyticsQueryService';
import { applyCompositionAvailability } from './compositionAvailability';
import {
  applyProductFiltersAndSort,
  type ProductQueryFilterOptions,
} from '../mapping/productFilterBuilder';
import { mapFromDB } from '../mapping/productMapper';
import {
  getProductByCode,
  getProductsByIds,
  initializeProductsIfEmpty,
} from '../drafts/productLegacyCacheQueries';
import {
  FULL_PRODUCT_COLUMNS,
  isUuid,
  LIGHT_COLUMNS,
  LIGHT_COLUMNS_WITH_CATS,
  SALES_ORDER_AUTOCOMPLETE_COLUMNS,
  type ProductLinkConfirmation,
  type ProductPreviewOption,
} from './productQueryProjections';
import { type ProductVariationBarcodeMatch } from './productVariationBarcodeCandidateMapper';
import { TABLE_NAME } from '../mutations/productSkuService';
import { fetchProductsBatchMetadata } from './productBatchMetadata';
import {
  getFullProduct,
  getFullProductsByIds,
  getProductLinkConfirmation,
} from './productDetailQueries';
import {
  fetchPreviewProductOptionsPage,
  findProductByVariationBarcode,
} from './productLookupQueries';
import {
  buildProductsPageFilters,
  mapProductsPageRows,
  resolvePageProjection,
  SORT_COLUMN_MAP,
  type RawProductRow,
} from './productPageMapper';

export {
  getProductSalesStats,
  searchHistoricalItems,
  applyCompositionAvailability,
  initializeProductsIfEmpty,
  getProductsByIds,
  getProductByCode,
  getFullProduct,
  getFullProductsByIds,
  getProductLinkConfirmation,
  fetchPreviewProductOptionsPage,
  findProductByVariationBarcode,
  LIGHT_COLUMNS,
  LIGHT_COLUMNS_WITH_CATS,
  SALES_ORDER_AUTOCOMPLETE_COLUMNS,
  FULL_PRODUCT_COLUMNS,
};
export type { ProductPreviewOption, ProductLinkConfirmation, ProductVariationBarcodeMatch };

/** Consulta produtos paginados no Supabase com filtros, metadados em lote e disponibilidade de composição. */
export const fetchProductsPage = async (
  page: number,
  pageSize: number,
  options?: ProductQueryFilterOptions,
  requestOptions: {
    throwOnError?: boolean;
    includeTrashEligibility?: boolean;
    includeTotal?: boolean;
    productProjection?: 'componentAutocomplete' | 'salesOrderAutocomplete';
    includeCompositions?: boolean;
    searchVariationsAsEmbed?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<{ data: Product[]; total: number }> => {
  try {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const orderColumn = SORT_COLUMN_MAP[options?.sortBy || 'created_at'] || 'created_at';
    const ascending = (options?.sortOrder || 'desc') === 'asc';

    const isComponentAutocomplete = requestOptions.productProjection === 'componentAutocomplete';
    const isSalesOrderAutocomplete = requestOptions.productProjection === 'salesOrderAutocomplete';
    const searchVariationsAsEmbed = Boolean(requestOptions.searchVariationsAsEmbed && options?.search);
    const projection = resolvePageProjection(requestOptions.productProjection);

    const baseQuery = supabase.from(TABLE_NAME).select(
      searchVariationsAsEmbed ? `${projection},${PRODUCT_VARIATION_FILTER_EMBED}` : projection,
      requestOptions.includeTotal === false ? {} : { count: 'exact' }
    );

    const { data, error, count } = await applyProductFiltersAndSort(
      baseQuery,
      buildProductsPageFilters({
        options,
        isComponentAutocomplete,
        isSalesOrderAutocomplete,
        includeCompositions: requestOptions.includeCompositions,
        searchVariationsAsEmbed,
      }),
      { orderColumn, ascending, from, to },
      requestOptions.signal
    );

    if (requestOptions.signal?.aborted) {
      throw new DOMException('Busca de produtos cancelada.', 'AbortError');
    }
    if (error) {
      console.error('[ProductService] Erro na paginação do BD:', error);
      if (requestOptions.throwOnError) throw error;
      return { data: [], total: 0 };
    }

    const rows = (data || []) as RawProductRow[];
    const productUuids = rows.map((row) => row.id).filter(isUuid);
    const batchMetadata = await fetchProductsBatchMetadata(
      productUuids,
      requestOptions.includeTrashEligibility !== false,
      requestOptions.signal
    );

    if (requestOptions.signal?.aborted) {
      throw new DOMException('Busca de produtos cancelada.', 'AbortError');
    }

    const mapped = mapProductsPageRows({
      rows,
      isComponentAutocomplete,
      isSalesOrderAutocomplete,
      ...batchMetadata,
    });

    return {
      data:
        isComponentAutocomplete || isSalesOrderAutocomplete
          ? mapped
          : await applyCompositionAvailability(mapped, requestOptions.signal),
      total: count ?? 0,
    };
  } catch (error) {
    if (!requestOptions.signal?.aborted) {
      console.error('[ProductService] Exceção em fetchProductsPage:', error);
    }
    if (requestOptions.throwOnError) throw error;
    return { data: [], total: 0 };
  }
};

/** Lista até 12 nomes semelhantes no catálogo para conferência no cadastro rápido de entrada. */
export const findInboundProductNameMatches = async (name: string): Promise<string[]> => {
  const query = String(name || '').trim();
  if (query.length < 3) return [];
  // A conferência não precisa de contagem, campanhas, estoque de composição ou Lixeira.
  // O rascunho pode ter nomes que ainda não estão nas variações normalizadas.
  const { data, error } = await applyProductFiltersAndSort(
    supabase.from(TABLE_NAME).select(
      'id,name,description,is_draft,status,item_type,draft_product:technical_specs->draftProduct,product_variations(id,product_id,sku,name,use_parent_name)'
    ),
    { search: query, includeDeactivated: true, excludeTestProducts: true },
    { orderColumn: 'created_at', ascending: false, from: 0, to: 11 }
  );
  if (error) throw error;

  const names = new Set<string>();
  const rows = (data ?? []) as (RawProductRow & { draft_product?: unknown })[];
  for (const [index, row] of rows.entries()) {
    const product = mapFromDB({ ...row, technical_specs: { draftProduct: row.draft_product } }, index);
    if (product.name?.trim()) names.add(product.name.trim());
    if (names.size >= 12) break;
    for (const variation of product.variations || []) {
      if (variation.name?.trim()) names.add(variation.name.trim());
      if (names.size >= 12) break;
    }
    if (names.size >= 12) break;
  }
  return [...names];
};
