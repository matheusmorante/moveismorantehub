import { supabase } from '@/pages/utils/supabaseConfig';
import { notifySubscribers, saveLocalProducts } from '../../drafts/productLocalCache';
import { MAX_VARIATION_IMAGES, validateProductImageLimits } from '../../mapping/productImageHelpers';
import { mapToDB } from '../../mapping/productToDbMapper';
import { resolveVariationSkuForPersistence } from '../../queries/productVariationSkuAvailabilityService';
import { triggerProductMetaCatalogSync } from '../../catalog/productMetaCatalogSync';
import { normalizeProductGalleryImages, syncProductGalleryImages } from '../productGalleryPersistence';
import { invalidateProductQueries, updateProduct } from '../productMutationService';
import {
  applyVariationRequiredCategoryAttributes,
  isUuidPattern,
  resolveParentProduct,
} from './variationParentResolver';
import {
  buildNormalizedVariationForPersistence,
  buildVariationDbRecord,
  mergeAndDeduplicateVariations,
  upsertVariationRecordWithSkuRetry,
} from './variationRecordBuilder';

export interface SaveVariationOptions {
  /** Galeria do produto pai em edição, usada quando há fotos pendentes antes de concluir a variação. */
  parentImages?: readonly string[];
}

/** Salva ou atualiza uma variação individual no cache local e na tabela `product_variations`. */
export const saveVariation = async (
  productId: string,
  variation: any,
  options?: SaveVariationOptions
): Promise<void> => {
  try {
    const { products, index, parent } = await resolveParentProduct(productId);
    const hasParentImagesUpdate = Array.isArray(options?.parentImages);
    const nextParentImages = hasParentImagesUpdate
      ? normalizeProductGalleryImages(options?.parentImages)
      : undefined;
    if (nextParentImages !== undefined) parent.images = nextParentImages;

    let variations = parent.variations || [];
    if (variations.length === 0) {
      const { data: dbVars } = await supabase
        .from('product_variations')
        .select('*')
        .eq('product_id', productId);
      if (dbVars && dbVars.length > 0) {
        variations = dbVars;
        parent.variations = dbVars;
      }
    }

    const { varIndex, variationToSave } = buildNormalizedVariationForPersistence(
      productId,
      parent,
      variations,
      variation
    );
    variationToSave.attributes = (await applyVariationRequiredCategoryAttributes(
      parent,
      variationToSave
    )) as any;

    const siblingVariations = variations.filter(
      (item: any) => String(item.id) !== String(variationToSave.id)
    );
    const skuResolution = await resolveVariationSkuForPersistence({
      parentCode: String(parent.code || '000000'),
      variationId: String(variationToSave.id),
      requestedSku: variationToSave.sku,
      siblingVariations,
    });
    variationToSave.sku = skuResolution.sku;

    const deduplicatedVariations = mergeAndDeduplicateVariations(
      variations,
      varIndex,
      variationToSave
    );
    if (deduplicatedVariations.length === 1) {
      deduplicatedVariations[0] = { ...deduplicatedVariations[0], images: [...(parent.images || [])] };
    } else if (deduplicatedVariations.some((item) => (item.images || []).length > MAX_VARIATION_IMAGES)) {
      throw new Error(`Cada variação pode vincular no máximo ${MAX_VARIATION_IMAGES} fotos.`);
    }

    if (hasParentImagesUpdate) {
      validateProductImageLimits({
        ...parent,
        images: nextParentImages,
        variations: deduplicatedVariations,
      });
    }

    if (isUuidPattern(productId) && isUuidPattern(variationToSave.id)) {
      const targetVariationForImages =
        deduplicatedVariations.find((item: any) => String(item.id) === String(variationToSave.id)) ||
        variationToSave;
      const varRecord = buildVariationDbRecord(
        productId,
        parent,
        variationToSave,
        targetVariationForImages.images || []
      );

      await upsertVariationRecordWithSkuRetry({
        varRecord,
        variationToSave,
        deduplicatedVariations,
        parentCode: String(parent.code || '000000'),
        siblingVariations,
        skuResolution,
      });

      if (nextParentImages !== undefined) await syncProductGalleryImages(productId, nextParentImages);

      const { error: metadataError } = await supabase
        .from('products')
        .update({
          updated_at: new Date().toISOString(),
          has_variations: deduplicatedVariations.length > 1,
          technical_specs: mapToDB({
            technicalSpecs: parent.technicalSpecs,
            variations: deduplicatedVariations,
          }).technical_specs,
          ...(nextParentImages !== undefined ? { images: nextParentImages } : {}),
        })
        .eq('id', productId);
      if (metadataError) throw metadataError;

      if (nextParentImages !== undefined) parent.images = [...nextParentImages];
      parent.hasVariations = deduplicatedVariations.length > 1;
      parent.variations = deduplicatedVariations;
      parent.updatedAt = new Date().toISOString();
      products[index] = parent;
      saveLocalProducts(products);
      notifySubscribers(products);
      invalidateProductQueries();
      void triggerProductMetaCatalogSync(productId);
    } else {
      await updateProduct(
        productId,
        {
          variations: deduplicatedVariations,
          ...(nextParentImages !== undefined ? { images: nextParentImages } : {}),
        },
        { deferQueryInvalidation: true }
      );
    }
  } catch (error) {
    console.error('Erro ao salvar variação: ', error);
    throw error;
  }
};
