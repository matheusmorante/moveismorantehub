import { supabase } from '@/pages/utils/supabaseConfig';
import type Product from '../../../types/product.type';
import { triggerProductMetaCatalogSync } from '../catalog/productMetaCatalogSync';
import { getLocalProducts, notifySubscribers, saveLocalProducts } from '../drafts/productLocalCache';
import { mapFromDB, mapToDB } from '../mapping/productMapper';
import { isSalvadoProduct } from '../productKindRules';
import {
  normalizeProductGalleryImages,
  syncProductGalleryImages,
} from './productGalleryPersistence';
import { invalidateProductQueries } from './productMutationGuards';
import { omitCompositionAvailabilityStock } from './productPersistenceService';
import { TABLE_NAME } from './productSkuService';

/**
 * Executa atualização remota direta quando o produto ainda não está presente em `local_products`,
 * garantindo sincronia de `product_images`, campos alterados de `product_variations` e cache local.
 */
export async function updateProductWithoutLocalCache(params: {
  resolvedId: string;
  productToUpdate: Partial<Product>;
  deferQueryInvalidation?: boolean;
}): Promise<void> {
  const { resolvedId, productToUpdate, deferQueryInvalidation } = params;
  const persistenceProduct = omitCompositionAvailabilityStock({
    ...productToUpdate,
    id: resolvedId,
  });
  const normalizedGalleryImages = Array.isArray(persistenceProduct.images)
    ? normalizeProductGalleryImages(persistenceProduct.images)
    : undefined;
  const dbUpdate = mapToDB(
    normalizedGalleryImages !== undefined
      ? { ...persistenceProduct, images: normalizedGalleryImages }
      : persistenceProduct
  );

  for (const computedField of [
    'id',
    'variations',
    'category',
    'ecommerce_description',
    'whatsapp_description',
    'whatsapp_template',
    'ecommerce_template',
    'initial_stock_entries',
    'meta_title',
    'meta_description',
    'seo_description',
  ]) {
    delete dbUpdate[computedField];
  }

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .update(dbUpdate)
    .eq('id', resolvedId)
    .select('*')
    .single();
  if (error) throw error;

  if (normalizedGalleryImages !== undefined) {
    await syncProductGalleryImages(resolvedId, normalizedGalleryImages);
  }

  if (Array.isArray(persistenceProduct.variations) && persistenceProduct.variations.length > 0) {
    for (const variation of persistenceProduct.variations) {
      if (!variation.id) continue;
      const variationPatch: Record<string, unknown> = {};
      if (isSalvadoProduct(productToUpdate) || variation.stock !== undefined) {
        variationPatch.stock = isSalvadoProduct(productToUpdate)
          ? null
          : parseInt(String(variation.stock), 10);
      }
      if (Array.isArray(variation.images)) {
        const cleanVarImages = normalizeProductGalleryImages(variation.images);
        variationPatch.image_url = cleanVarImages.length > 0 ? cleanVarImages.join(',') : null;
      } else if ((variation as any).image_url !== undefined) {
        variationPatch.image_url = (variation as any).image_url || null;
      }
      if (Object.keys(variationPatch).length > 0) {
        const { error: varUpdateError } = await supabase
          .from('product_variations')
          .update(variationPatch)
          .eq('id', variation.id);
        if (varUpdateError) throw varUpdateError;
      }
    }
  }

  const mappedProduct = mapFromDB(data) as Product;
  const hasDatabaseVariations = Array.isArray((data as any)?.product_variations);
  const fullProduct: Product = {
    ...mappedProduct,
    ...(normalizedGalleryImages !== undefined ? { images: normalizedGalleryImages } : {}),
    ...(Array.isArray(persistenceProduct.variations) && !hasDatabaseVariations
      ? { variations: persistenceProduct.variations }
      : {}),
  };
  const currentProducts = getLocalProducts();
  currentProducts.push(fullProduct);
  saveLocalProducts(currentProducts);
  notifySubscribers(currentProducts);
  if (!deferQueryInvalidation) invalidateProductQueries();
  triggerProductMetaCatalogSync(resolvedId);
}
