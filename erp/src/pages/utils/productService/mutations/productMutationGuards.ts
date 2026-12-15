import { queryClient } from '@/lib/queryClient';
import { supabase } from '@/pages/utils/supabaseConfig';
import { invalidateProductCatalogStatsCache } from '@/pages/App/Products/ProductList/services/productCatalogStatsService';
import { assertOwnedByTestContext } from '../../../../../../shared-utils/testing/testArtifactContext';
import { isIdentifiedTestArtifact } from '../../../../../../shared-utils/testing/testArtifactPolicy';
import type Product from '../../../types/product.type';
import {
  isTestProduct,
  TEST_PRODUCT_CATALOG_PUBLICATION_ERROR,
} from '../../hmlTestData';
import { checkSkusUniquenessBatch, TABLE_NAME } from './productSkuService';

/** Invalida consultas em cache do módulo de produtos no React Query e estatísticas do catálogo. */
export const invalidateProductQueries = () => {
  try {
    invalidateProductCatalogStatsCache();
    queryClient.invalidateQueries({ queryKey: ['products'] });
  } catch {
    // Failsafe para testes headless
  }
};

/** Verifica se um produto de teste em execução possui autorização para alterar o registro remoto. */
export async function assertDatabaseTestArtifactAccess(resolvedId: string): Promise<void> {
  const { data: databaseArtifact, error: artifactError } = await supabase
    .from(TABLE_NAME)
    .select('id,technical_specs')
    .eq('id', resolvedId)
    .maybeSingle();
  if (artifactError) throw artifactError;
  if (!databaseArtifact) throw new Error('O produto não existe para esta execução de teste.');
  if (isIdentifiedTestArtifact(databaseArtifact)) assertOwnedByTestContext(databaseArtifact);
}

/** Garante que nenhum SKU alterado colide com outro produto/variação cadastrado no banco. */
export async function assertUpdatedProductSkusAvailable(params: {
  resolvedId: string;
  productToUpdate: Partial<Product>;
  existingProduct?: Product;
  legacyId?: string;
}): Promise<void> {
  const { resolvedId, productToUpdate, existingProduct, legacyId } = params;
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
  if (skusToValidate.length === 0) return;

  const duplicates = await checkSkusUniquenessBatch(skusToValidate, resolvedId, legacyId);
  const duplicateSkus = Object.keys(duplicates);
  if (duplicateSkus.length > 0) {
    throw new Error(
      `SKU já utilizado: ${duplicateSkus.join(', ')}. Escolha o código comercial desejado; ele não será alterado automaticamente.`
    );
  }
}

/** Bloqueia publicação no Catálogo Digital quando o registro no banco ou payload for item de teste. */
export async function assertCatalogPublicationNotTestArtifact(params: {
  resolvedId: string;
  productToUpdate: Partial<Product>;
  existingProduct?: Product;
}): Promise<void> {
  const { resolvedId, productToUpdate, existingProduct } = params;
  const requestsCatalogPublication =
    productToUpdate.status === 'published' ||
    productToUpdate.variations?.some((variation) => variation.status === 'published');
  if (!requestsCatalogPublication) return;

  const { data: databaseProduct, error } = await supabase
    .from(TABLE_NAME)
    .select('code, observations, product_variations(sku, name)')
    .eq('id', resolvedId)
    .maybeSingle();
  if (error) throw error;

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
  if ([databaseProduct, existingProduct, productToUpdate, publicationCandidate].some(isTestProduct)) {
    throw new Error(TEST_PRODUCT_CATALOG_PUBLICATION_ERROR);
  }
}
