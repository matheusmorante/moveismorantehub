import { supabase } from '@/pages/utils/supabaseConfig';
import { withAbortTimeout } from '../../../../../../shared-utils/core/withAbortTimeout';
import type Product from '../../../types/product.type';
import { upsertLocalProducts } from '../drafts/productLegacyCacheQueries';
import { getLocalProducts } from '../drafts/productLocalCache';
import { mapFromDB } from '../mapping/productMapper';
import { TABLE_NAME } from '../mutations/productSkuService';
import { applyCompositionAvailability } from './compositionAvailability';
import {
  FULL_PRODUCT_COLUMNS,
  isUuid,
  PRODUCT_LINK_CONFIRMATION_COLUMNS,
  PRODUCT_LINK_CONFIRMATION_WITH_VARIATION_COLUMNS,
  toProductLinkConfirmation,
  type ProductLinkConfirmation,
} from './productQueryProjections';

export const getFullProduct = async (id: string): Promise<Product | null> => {
  try {
    if (isUuid(id)) {
      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select(FULL_PRODUCT_COLUMNS)
        .eq('id', id)
        .maybeSingle();

      if (!error && data) {
        const mapped = (await applyCompositionAvailability([mapFromDB(data)]))[0];
        upsertLocalProducts([mapped]);
        return mapped;
      }
    }
  } catch (error) {
    console.error('[ProductService] Erro ao buscar produto detalhado do Supabase:', error);
  }

  const product = getLocalProducts().find((cached) => String(cached.id) === String(id));
  return product ? (await applyCompositionAvailability([product]))[0] : null;
};

/** Confere somente os dados usados ao vincular um produto a um código de fornecedor. */
export const getProductLinkConfirmation = async (
  id: string,
  variationId?: string
): Promise<ProductLinkConfirmation | null> => {
  try {
    if (isUuid(id)) {
      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select(
          variationId
            ? PRODUCT_LINK_CONFIRMATION_WITH_VARIATION_COLUMNS
            : PRODUCT_LINK_CONFIRMATION_COLUMNS
        )
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (data) return toProductLinkConfirmation(mapFromDB(data), variationId);
    }
  } catch (error) {
    console.error('[ProductService] Erro ao conferir produto para vínculo do fornecedor:', error);
  }

  // Preserva fallback offline sem regravar produto parcial no cache nem consultar estoque de composição.
  const cachedProduct = getLocalProducts().find((product) => String(product.id) === String(id));
  return cachedProduct ? toProductLinkConfirmation(cachedProduct, variationId) : null;
};

export const getFullProductsByIds = async (ids: string[]): Promise<Map<string, Product>> => {
  const uniqueIds = Array.from(new Set(ids.map((id) => String(id || '').trim()).filter(Boolean)));
  const result = new Map<string, Product>();
  if (!uniqueIds.length) return result;

  const uuidIds = uniqueIds.filter((id) => isUuid(id));

  if (uuidIds.length) {
    try {
      const { data, error } = await withAbortTimeout(
        supabase.from(TABLE_NAME).select(FULL_PRODUCT_COLUMNS).in('id', uuidIds),
        'products:full-by-ids'
      );
      if (error) throw error;

      const mapped = await applyCompositionAvailability(
        ((data || []) as Record<string, unknown>[]).map((row) => mapFromDB(row))
      );
      for (const product of mapped) {
        result.set(String(product.id), product);
      }
      upsertLocalProducts(mapped);
    } catch (error) {
      console.error('[ProductService] Erro ao buscar produtos detalhados em lote:', error);
      const fallbackProducts = await Promise.all(uniqueIds.map((id) => getFullProduct(id)));
      for (const product of fallbackProducts) {
        if (product?.id) result.set(String(product.id), product);
      }
      return result;
    }
  }

  const missingIds = uniqueIds.filter((id) => !result.has(id));
  if (missingIds.length) {
    if (result.size) {
      const fallbackProducts = await Promise.all(missingIds.map((id) => getFullProduct(id)));
      for (const product of fallbackProducts) {
        if (product?.id) result.set(String(product.id), product);
      }
    }

    const stillMissingIds = uniqueIds.filter((id) => !result.has(id));
    const localProducts = getLocalProducts();
    const cachedProducts = stillMissingIds
      .map((id) => localProducts.find((product) => String(product.id) === id))
      .filter((product): product is Product => Boolean(product));
    const availableCachedProducts = await applyCompositionAvailability(cachedProducts);
    for (const product of availableCachedProducts) {
      if (product.id) result.set(String(product.id), product);
    }
  }

  return result;
};
