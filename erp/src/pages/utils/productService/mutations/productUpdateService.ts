import {
  getTestArtifactContext,
} from '../../../../../../shared-utils/testing/testArtifactContext';
import { isIdentifiedTestArtifact } from '../../../../../../shared-utils/testing/testArtifactPolicy';
import type Product from '../../../types/product.type';
import { triggerProductMetaCatalogSync } from '../catalog/productMetaCatalogSync';
import { persistProductDraft } from '../drafts/productDraftPersistence';
import { isProductDraft } from '../drafts/productDraftSnapshot';
import { getLocalProducts, notifySubscribers, saveLocalProducts } from '../drafts/productLocalCache';
import { validateProductImageLimits } from '../mapping/productImageHelpers';
import { formatProductTextData } from '../mapping/productValidation';
import { ensureDefaultVariation } from '../productVariationDefaults';
import {
  assertCatalogPublicationNotTestArtifact,
  assertDatabaseTestArtifactAccess,
  assertUpdatedProductSkusAvailable,
  invalidateProductQueries,
} from './productMutationGuards';
import { ensureUuidFormat, syncProductToSupabase } from './productPersistenceService';
import { updateProductWithoutLocalCache } from './productUpdateFallbackService';

export type ProductMutationOptions = {
  deferQueryInvalidation?: boolean;
  isTestArtifact?: boolean;
  preserveVariationIds?: boolean;
};

/** Atualiza um produto existente (rascunho, cache local ou fallback remoto direto). */
export const updateProduct = async (
  id: string,
  productToUpdate: Partial<Product>,
  options: ProductMutationOptions = {}
): Promise<void> => {
  const products = getLocalProducts();
  const index = products.findIndex((p) => String(p.id) === String(id));
  const existingProduct = index === -1 ? undefined : products[index];
  const productForValidationInput: Partial<Product> = {
    ...existingProduct,
    ...productToUpdate,
    images: productToUpdate.images ?? existingProduct?.images,
    variations: productToUpdate.variations ?? existingProduct?.variations,
  };
  const productForValidation =
    productForValidationInput.variations?.length === 1
      ? ensureDefaultVariation(productForValidationInput)
      : productForValidationInput;
  validateProductImageLimits(productForValidation, existingProduct);
  formatProductTextData(productToUpdate as Product);

  if (productToUpdate.id && String(productToUpdate.id) !== String(id)) {
    throw new Error('Não é permitido alterar o ID de um produto existente.');
  }
  const resolvedId = ensureUuidFormat({ ...productToUpdate, id });
  if (productToUpdate.id) productToUpdate.id = resolvedId;

  if (getTestArtifactContext()) {
    await assertDatabaseTestArtifactAccess(resolvedId);
  }
  await assertUpdatedProductSkusAvailable({
    resolvedId,
    productToUpdate,
    existingProduct,
  });
  await assertCatalogPublicationNotTestArtifact({
    resolvedId,
    productToUpdate,
    existingProduct,
  });

  if (
    isProductDraft(productToUpdate) ||
    (index !== -1 && isProductDraft(products[index]) && productToUpdate.isDraft !== false)
  ) {
    const draft = { ...products[index], ...productToUpdate, id: resolvedId } as Product;
    await persistProductDraft(draft);
    if (index === -1) products.push(draft);
    else products[index] = draft;
    saveLocalProducts(products);
    notifySubscribers(products);
    return;
  }

  if (index === -1) {
    await updateProductWithoutLocalCache({
      resolvedId,
      productToUpdate,
      deferQueryInvalidation: options.deferQueryInvalidation,
    });
    return;
  }

  const updatedProduct = ensureDefaultVariation({
    ...products[index],
    ...productToUpdate,
    id: resolvedId,
    updatedAt: new Date().toISOString(),
  } as Product);
  products[index] = updatedProduct;
  saveLocalProducts(products);
  notifySubscribers(products);

  await syncProductToSupabase(updatedProduct);
  if (!options.deferQueryInvalidation) invalidateProductQueries();
  triggerProductMetaCatalogSync(resolvedId);
};

export { isIdentifiedTestArtifact };
