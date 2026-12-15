import {
  assertOwnedByTestContext,
  getTestArtifactContext,
  stampTestArtifact,
} from '../../../../../../shared-utils/testing/testArtifactContext';
import { isIdentifiedTestArtifact } from '../../../../../../shared-utils/testing/testArtifactPolicy';
import type Product from '../../../types/product.type';
import {
  isTestProductCatalogPublicationBlocked,
  TEST_PRODUCT_CATALOG_PUBLICATION_ERROR,
} from '../../hmlTestData';
import { triggerProductMetaCatalogSync } from '../catalog/productMetaCatalogSync';
import { persistProductDraft } from '../drafts/productDraftPersistence';
import { isProductDraft } from '../drafts/productDraftSnapshot';
import { getLocalProducts, notifySubscribers, saveLocalProducts } from '../drafts/productLocalCache';
import { validateProductImageLimits } from '../mapping/productImageHelpers';
import { formatProductTextData } from '../mapping/productValidation';
import { ensureDefaultVariation } from '../productVariationDefaults';
import { invalidateProductQueries } from './productMutationGuards';
import { ensureUuidFormat, syncProductToSupabase } from './productPersistenceService';
import { checkSkusUniquenessBatch, getNextSequentialProductCode } from './productSkuService';
import { updateProduct, type ProductMutationOptions } from './productUpdateService';

const hasUuidFormat = (val?: string) =>
  Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

/**
 * Cria ou salva um produto (rascunho ou definitivo), reutilizando a leitura local única
 * para evitar múltiplas desserializações do catálogo em RAM.
 */
export const saveProduct = async (
  product: Product,
  forceInsert = false,
  options: ProductMutationOptions = {}
): Promise<string> => {
  const testIdentity = options.isTestArtifact ? getTestArtifactContext() : null;
  if (options.isTestArtifact && !testIdentity) {
    throw new Error('O modo de artefato de teste exige operador autorizado nesta execução.');
  }
  if (testIdentity) Object.assign(product, stampTestArtifact(product, 'technicalSpecs', testIdentity));
  if (isTestProductCatalogPublicationBlocked(product)) {
    throw new Error(TEST_PRODUCT_CATALOG_PUBLICATION_ERROR);
  }

  const products = getLocalProducts();
  const existingProduct = !forceInsert
    ? products.find((item) => String(item.id) === String(product.id))
    : undefined;
  formatProductTextData(product);
  if (!isProductDraft(product)) {
    Object.assign(product, ensureDefaultVariation(product));
  }
  validateProductImageLimits(product, existingProduct);
  const legacyId = !hasUuidFormat(product.id) ? product.id : undefined;
  const resolvedId = ensureUuidFormat(product);

  if (!product.code || product.code === '000000') {
    product.code = await getNextSequentialProductCode();
  }

  if (isProductDraft(product)) {
    product.id = resolvedId;
    await persistProductDraft(product);
    const index = products.findIndex((draft) => String(draft.id) === String(resolvedId));
    if (index === -1) products.push(product);
    else products[index] = product;
    saveLocalProducts(products);
    notifySubscribers(products);
    return resolvedId;
  }

  const existingLocalProduct = products.find((item) => String(item.id) === String(resolvedId));
  if (getTestArtifactContext() && isIdentifiedTestArtifact(existingLocalProduct)) {
    assertOwnedByTestContext(existingLocalProduct);
  }

  const skusToValidate: string[] = [];
  if (product.code) skusToValidate.push(product.code);
  product.variations?.forEach((v) => {
    if (v.sku) skusToValidate.push(v.sku);
  });

  if (skusToValidate.length > 0) {
    const duplicates = await checkSkusUniquenessBatch(skusToValidate, resolvedId, legacyId);
    const duplicateSkus = Object.keys(duplicates);
    if (
      duplicateSkus.length > 0 &&
      product.code &&
      duplicateSkus.includes(product.code) &&
      existingLocalProduct?.code !== product.code
    ) {
      const previousCode = product.code;
      const reserved = await getNextSequentialProductCode();
      product.code = product.itemType === 'composition' ? `${reserved}-COMP` : reserved;
      product.variations?.forEach((variation) => {
        if (variation.sku?.startsWith(`${previousCode}-`)) {
          variation.sku = `${product.code}${variation.sku.slice(previousCode.length)}`;
        }
      });
    }
  }

  product.variations?.forEach((v) => {
    if (!hasUuidFormat(v.id)) v.id = crypto.randomUUID();
  });

  if (resolvedId && !forceInsert && existingLocalProduct) {
    await updateProduct(resolvedId, product);
    return String(resolvedId);
  }

  const newProduct: Product = {
    ...product,
    id: resolvedId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (options.isTestArtifact && !options.preserveVariationIds) {
    for (const variation of newProduct.variations || []) variation.id = crypto.randomUUID();
  }

  products.push(newProduct);
  saveLocalProducts(products);
  notifySubscribers(products);

  await syncProductToSupabase(newProduct, { insertOnly: options.isTestArtifact === true });
  invalidateProductQueries();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('product-updated', { detail: { productId: resolvedId } }));
  }
  triggerProductMetaCatalogSync(resolvedId);
  return resolvedId;
};
