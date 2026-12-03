import { queryClient } from '@/lib/queryClient';
import { invalidateProductCatalogStatsCache } from '@/pages/App/Products/ProductList/services/productCatalogStatsService';
import { supabase } from '@/pages/utils/supabaseConfig';
import {
  assertOwnedByTestContext,
  getTestArtifactContext,
  stampTestArtifact,
} from '../../../../../../shared-utils/testing/testArtifactContext';
import { isIdentifiedTestArtifact } from '../../../../../../shared-utils/testing/testArtifactPolicy';
import type Product from '../../../types/product.type';
import {
  isTestProduct,
  isTestProductCatalogPublicationBlocked,
  TEST_PRODUCT_CATALOG_PUBLICATION_ERROR,
} from '../../hmlTestData';
import { ensureDefaultVariation } from '../productVariationDefaults';
import {
  checkProductLinkedToSales,
  moveProductToTrash,
  restoreProductFromTrash,
} from '../queries/productDependencyCheck';
import { persistProductDraft } from '../drafts/productDraftPersistence';
import { isProductDraft } from '../drafts/productDraftSnapshot';
import { validateProductImageLimits } from '../mapping/productImageHelpers';
import { getLocalProducts, notifySubscribers, saveLocalProducts } from '../drafts/productLocalCache';
import { mapFromDB, mapToDB } from '../mapping/productMapper';
import {
  ensureUuidFormat,
  omitCompositionAvailabilityStock,
  syncProductToSupabase,
} from './productPersistenceService';
import { checkSkusUniquenessBatch, getNextSequentialProductCode, TABLE_NAME } from './productSkuService';
import { formatProductTextData } from '../mapping/productValidation';
import { triggerProductMetaCatalogSync } from '../catalog/productMetaCatalogSync';
import { isSalvadoProduct } from '../productKindRules';

export const invalidateProductQueries = () => {
  try {
    invalidateProductCatalogStatsCache();
    queryClient.invalidateQueries({ queryKey: ['products'] });
  } catch {
    // Failsafe para testes headless
  }
};

export type ProductMutationOptions = {
  deferQueryInvalidation?: boolean;
  isTestArtifact?: boolean;
  preserveVariationIds?: boolean;
};

export const saveProduct = async (
  product: Product,
  forceInsert = false,
  options: ProductMutationOptions = {}
): Promise<string> => {
  const testIdentity = options.isTestArtifact ? getTestArtifactContext() : null;
  if (options.isTestArtifact && !testIdentity) {
    throw new Error('O modo de artefato de teste exige operador autorizado nesta execução.');
  }
  if (testIdentity) {
    Object.assign(product, stampTestArtifact(product, 'technicalSpecs', testIdentity));
  }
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
  const legacyId = !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    product.id || ''
  )
    ? product.id
    : undefined;
  const resolvedId = ensureUuidFormat(product);

  if (!product.code || product.code === '000000') {
    product.code = await getNextSequentialProductCode();
  }

  if (isProductDraft(product)) {
    product.id = resolvedId;
    await persistProductDraft(product);
    const drafts = getLocalProducts();
    const index = drafts.findIndex((draft) => draft.id === resolvedId);
    if (index === -1) drafts.push(product);
    else drafts[index] = product;
    saveLocalProducts(drafts);
    notifySubscribers();
    return resolvedId;
  }

  const existingLocalProduct = products.find((item) => String(item.id) === String(resolvedId));
  const isContextBound = Boolean(getTestArtifactContext());
  if (isContextBound && isIdentifiedTestArtifact(existingLocalProduct))
    assertOwnedByTestContext(existingLocalProduct);

  const skusToValidate: string[] = [];
  if (product.code) skusToValidate.push(product.code);
  if (product.variations?.length) {
    product.variations.forEach((v) => {
      if (v.sku) skusToValidate.push(v.sku);
    });
  }

  if (skusToValidate.length > 0) {
    const duplicates = await checkSkusUniquenessBatch(skusToValidate, resolvedId, legacyId);
    const duplicateSkus = Object.keys(duplicates);
    if (duplicateSkus.length > 0) {
      if (product.code && duplicateSkus.includes(product.code) && existingLocalProduct?.code !== product.code) {
        const previousCode = product.code;
        const reserved = await getNextSequentialProductCode();
        product.code = product.itemType === 'composition' ? `${reserved}-COMP` : reserved;
        // Rebase only SKUs derived from the old family code; custom SKUs remain intact.
        product.variations?.forEach((variation) => {
          if (variation.sku?.startsWith(`${previousCode}-`)) {
            variation.sku = `${product.code}${variation.sku.slice(previousCode.length)}`;
          }
        });
      }
    }
  }

  const isUuid = (val?: string) =>
    Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
  if (product.variations?.length) {
    product.variations.forEach((v) => {
      if (!isUuid(v.id)) {
        v.id = crypto.randomUUID();
      }
    });
  }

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
  notifySubscribers();

  // Sincronizar com Supabase e aguardar conclusão
  await syncProductToSupabase(newProduct, { insertOnly: options.isTestArtifact === true });
  invalidateProductQueries();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('product-updated', { detail: { productId: resolvedId } }));
  }
  triggerProductMetaCatalogSync(resolvedId);
  return resolvedId;
};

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
  const productForValidation = productForValidationInput.variations?.length === 1
    ? ensureDefaultVariation(productForValidationInput)
    : productForValidationInput;
  validateProductImageLimits(productForValidation, existingProduct);
  formatProductTextData(productToUpdate as Product);
  if (productToUpdate.id && String(productToUpdate.id) !== String(id)) {
    throw new Error('Não é permitido alterar o ID de um produto existente.');
  }
  const legacyId = undefined;
  const dummyProduct = { ...productToUpdate, id };
  const resolvedId = ensureUuidFormat(dummyProduct);
  if (productToUpdate.id) productToUpdate.id = resolvedId;

  if (getTestArtifactContext()) {
    const { data: databaseArtifact, error: artifactError } = await supabase
      .from(TABLE_NAME)
      .select('id,technical_specs')
      .eq('id', resolvedId)
      .maybeSingle();
    if (artifactError) throw artifactError;
    if (!databaseArtifact) throw new Error('O produto não existe para esta execução de teste.');
    if (isIdentifiedTestArtifact(databaseArtifact)) assertOwnedByTestContext(databaseArtifact);
  }

  const skusToValidate: string[] = [];
  if (productToUpdate.code && productToUpdate.code !== existingProduct?.code) {
    skusToValidate.push(productToUpdate.code);
  }
  if (productToUpdate.variations?.length) {
    productToUpdate.variations.forEach((v) => {
      const previous = existingProduct?.variations?.find((candidate) => candidate.id === v.id);
      if (v.sku && v.sku !== previous?.sku) skusToValidate.push(v.sku);
    });
  }

  if (skusToValidate.length > 0) {
    const duplicates = await checkSkusUniquenessBatch(skusToValidate, resolvedId, legacyId);
    const duplicateSkus = Object.keys(duplicates);
    if (duplicateSkus.length > 0) {
      throw new Error(
        `SKU já utilizado: ${duplicateSkus.join(', ')}. Escolha o código comercial desejado; ele não será alterado automaticamente.`
      );
    }
  }

  const requestsCatalogPublication =
    productToUpdate.status === 'published' ||
    productToUpdate.variations?.some((variation) => variation.status === 'published');
  if (requestsCatalogPublication) {
    const { data: databaseProduct, error } = await supabase
      .from(TABLE_NAME)
      .select('code, observations, product_variations(sku, name)')
      .eq('id', resolvedId)
      .maybeSingle();
    if (error) throw error;

    const existingProduct = index === -1 ? undefined : products[index];
    const publicationCandidate = {
      ...databaseProduct,
      ...existingProduct,
      ...productToUpdate,
      variations: [
        ...(databaseProduct?.product_variations ?? []),
        ...(existingProduct?.variations ?? []),
        ...(productToUpdate.variations ?? []),
      ],
    };
    if (
      [databaseProduct, existingProduct, productToUpdate, publicationCandidate].some(isTestProduct)
    ) {
      throw new Error(TEST_PRODUCT_CATALOG_PUBLICATION_ERROR);
    }
  }

  if (
    isProductDraft(productToUpdate) ||
    (index !== -1 && isProductDraft(products[index]) && productToUpdate.isDraft !== false)
  ) {
    const draft = { ...products[index], ...productToUpdate, id: resolvedId } as Product;
    await persistProductDraft(draft);
    if (index === -1) products.push(draft);
    else products[index] = draft;
    saveLocalProducts(products);
    notifySubscribers();
    return;
  }
  if (index === -1) {
    const persistenceProduct = omitCompositionAvailabilityStock({ ...productToUpdate, id: resolvedId });
    const dbUpdate = mapToDB(persistenceProduct);
    delete dbUpdate.id;
    delete dbUpdate.variations;
    delete dbUpdate.category;
    delete dbUpdate.ecommerce_description;
    delete dbUpdate.whatsapp_description;
    delete dbUpdate.whatsapp_template;
    delete dbUpdate.ecommerce_template;
    delete dbUpdate.initial_stock_entries;
    delete dbUpdate.meta_title;
    delete dbUpdate.meta_description;
    delete dbUpdate.seo_description;

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .update(dbUpdate)
      .eq('id', resolvedId)
      .select('*')
      .single();
    if (error) throw error;

    if (Array.isArray(persistenceProduct.variations) && persistenceProduct.variations.length > 0) {
      for (const v of persistenceProduct.variations) {
        if (v.id && (isSalvadoProduct(productToUpdate) || v.stock !== undefined)) {
          await supabase
            .from('product_variations')
            .update({
              stock: isSalvadoProduct(productToUpdate) ? null : parseInt(String(v.stock), 10),
            })
            .eq('id', v.id);
        }
      }
    }
    const fullProduct = mapFromDB(data) as Product;
    const currentProducts = getLocalProducts();
    currentProducts.push(fullProduct);
    saveLocalProducts(currentProducts);
    notifySubscribers();
    triggerProductMetaCatalogSync(resolvedId);
    return;
  }

  const currentItem = products[index];

  const updatedProduct = ensureDefaultVariation({
    ...currentItem,
    ...productToUpdate,
    id: resolvedId,
    updatedAt: new Date().toISOString(),
  } as Product);

  products[index] = updatedProduct;
  saveLocalProducts(products);
  notifySubscribers();

  // Sincronizar com Supabase e aguardar conclusão
  await syncProductToSupabase(updatedProduct);
  if (!options.deferQueryInvalidation) invalidateProductQueries();
  triggerProductMetaCatalogSync(resolvedId);
};

export const bulkMoveToTrash = async (
  ids: string[],
  options: ProductMutationOptions = {}
): Promise<{
  successCount: number;
  errorCount: number;
  errors: string[];
  deactivatedIds: string[];
}> => {
  try {
    const errors: string[] = [];
    const deactivatedIds: string[] = [];

    for (const id of ids) {
      try {
        const res = await moveProductToTrash(id, { deferQueryInvalidation: true });
        if (res.success) {
          deactivatedIds.push(id);
        } else {
          errors.push(`Produto ID ${id}: ${res.message}`);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Falha ao mover para a lixeira';
        errors.push(`Produto ID ${id}: ${message}`);
      }
    }

    if (deactivatedIds.length > 0 && !options.deferQueryInvalidation) {
      invalidateProductQueries();
    }

    return {
      successCount: deactivatedIds.length,
      errorCount: errors.length,
      errors,
      deactivatedIds,
    };
  } catch (error) {
    console.error('Erro no bulkMoveToTrash:', error);
    throw error;
  }
};

export const bulkRestoreProducts = async (ids: string[]): Promise<void> => {
  try {
    for (const id of ids) {
      await restoreProductFromTrash(id, { deferQueryInvalidation: true });
    }
    invalidateProductQueries();
  } catch (error) {
    console.error('Erro no bulkRestoreProducts:', error);
    throw error;
  }
};

export const bulkPermanentDeleteProducts = async (
  ids: string[]
): Promise<{ successCount: number; errorCount: number; errors: string[] }> => {
  try {
    const { data: moves } = await supabase
      .from('inventory_moves')
      .select('product_id')
      .in('product_id', ids);

    const idsWithMoves = new Set(moves?.map((m: any) => String(m.product_id)));
    const idsToProcess = ids.filter((id) => !idsWithMoves.has(id));
    const idsWithOrders = new Set<string>();

    for (const id of idsToProcess) {
      const linkedOrderId = await checkProductLinkedToSales(id);
      if (linkedOrderId) idsWithOrders.add(id);
    }

    const idsToDelete = idsToProcess.filter((id) => !idsWithOrders.has(id));

    const errors: string[] = [];
    if (idsWithMoves.size > 0)
      errors.push(
        `${idsWithMoves.size} produto(s) possuem movimentações de estoque (entradas/saídas).`
      );
    if (idsWithOrders.size > 0)
      errors.push(
        `${idsWithOrders.size} produto(s) possuem pedidos de venda ou assistência vinculados.`
      );

    if (idsToDelete.length > 0) {
      let products = getLocalProducts();
      products = products.filter((p) => !idsToDelete.includes(String(p.id)));
      saveLocalProducts(products);
      notifySubscribers();
    }

    return {
      successCount: idsToDelete.length,
      errorCount: ids.length - idsToDelete.length,
      errors,
    };
  } catch (error) {
    console.error('Erro no bulkPermanentDeleteProducts:', error);
    throw error;
  }
};
