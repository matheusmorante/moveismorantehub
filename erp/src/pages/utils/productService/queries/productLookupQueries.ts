import { supabase } from '@/pages/utils/supabaseConfig';
import { getLocalProducts } from '../drafts/productLocalCache';
import { applyProductFiltersAndSort, type ProductQueryFilterOptions } from '../mapping/productFilterBuilder';
import {
  mapProductVariationBarcodeCandidate,
  PRODUCT_VARIATION_BARCODE_CANDIDATE_COLUMNS,
  type ProductVariationBarcodeMatch,
} from './productVariationBarcodeCandidateMapper';
import {
  mapPreviewProductOptionRow,
  type ProductPreviewOption,
  type ProductPreviewRow,
} from './productQueryProjections';
import { TABLE_NAME } from '../mutations/productSkuService';

/** Carrega opções compactas paginadas usadas nos seletores do módulo de Publicações. */
export const fetchPreviewProductOptionsPage = async (
  page: number,
  pageSize: number,
  options?: ProductQueryFilterOptions
): Promise<{ data: ProductPreviewOption[]; hasMore: boolean }> => {
  try {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const projection = 'id,name,title:marketplace_title,description';
    const baseQuery = supabase.from(TABLE_NAME).select(projection);

    const { data, error } = await applyProductFiltersAndSort(
      baseQuery,
      { ...options, searchVariationsAsEmbed: false },
      { orderColumn: 'created_at', ascending: false, from, to }
    );

    if (error) {
      console.error('[ProductService] Erro na lista compacta de produtos de prévia:', error);
      return { data: [], hasMore: false };
    }

    const rows = Array.isArray(data) ? (data as ProductPreviewRow[]) : [];
    return {
      data: rows.map(mapPreviewProductOptionRow),
      hasMore: rows.length === pageSize,
    };
  } catch (error) {
    console.error('[ProductService] Exceção na lista compacta de produtos de prévia:', error);
    return { data: [], hasMore: false };
  }
};

/** Busca GTIN na coluna de detalhes das variações, sem depender de coluna dedicada. */
export const findProductByVariationBarcode = async (
  barcode: string
): Promise<ProductVariationBarcodeMatch | null> => {
  const normalizedBarcode = String(barcode || '').replace(/\D/g, '');
  if (!normalizedBarcode) return null;
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select(PRODUCT_VARIATION_BARCODE_CANDIDATE_COLUMNS)
    .contains('technical_specs', { variationDetails: [{ barcode: normalizedBarcode }] })
    .or('deleted.eq.false,deleted.is.null')
    .limit(20);
  if (error) throw error;

  for (const row of data || []) {
    const candidate = mapProductVariationBarcodeCandidate(row, normalizedBarcode);
    if (candidate) return candidate;
  }

  const cachedMatch = getLocalProducts().find((product) =>
    product.variations?.some(
      (variation) => String(variation.barcode || '').replace(/\D/g, '') === normalizedBarcode
    )
  );
  const variation = cachedMatch?.variations?.find(
    (candidate) => String(candidate.barcode || '').replace(/\D/g, '') === normalizedBarcode
  );
  return cachedMatch && variation ? { product: cachedMatch, variation } : null;
};
