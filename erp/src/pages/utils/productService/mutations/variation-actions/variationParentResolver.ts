import { supabase } from '@/pages/utils/supabaseConfig';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  fetchRequiredProductCategoryAttributes,
  projectRequiredCategoryAttributesToVariations,
} from '../../../../../../../shared-utils/productCategoryRequiredAttributes';
import { getLocalProducts } from '../../drafts/productLocalCache';

/** Verifica se uma string possui formato UUID válido. */
export const isUuidPattern = (val?: string): boolean =>
  Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

/** Resolve o produto pai da variação a partir do cache local ou remoto (Supabase). */
export async function resolveParentProduct(productId: string) {
  let products = getLocalProducts();
  let index = products.findIndex(
    (p) => String(p.id).toLowerCase() === String(productId).toLowerCase()
  );
  if (index === -1 && isUuidPattern(productId)) {
    const { getFullProduct } = await import('../../queries/productQueryService');
    const remoteParent = await getFullProduct(productId);
    if (remoteParent) {
      products = getLocalProducts();
      index = products.findIndex(
        (p) => String(p.id).toLowerCase() === String(productId).toLowerCase()
      );
      if (index === -1) {
        products = [...products, remoteParent];
        index = products.length - 1;
      }
    }
  }
  if (index === -1) throw new Error('Produto pai não encontrado.');
  return { products, index, parent: products[index] };
}

/** Projeta atributos obrigatórios das categorias do produto pai na variação antes de persistir. */
export async function applyVariationRequiredCategoryAttributes<T extends { attributes: unknown[] }>(
  parent: any,
  variationToSave: T
): Promise<T['attributes']> {
  const categoryIds = Array.isArray(parent.categoryIds)
    ? parent.categoryIds.map(String).filter(Boolean)
    : (parent as any).category_id
      ? [String((parent as any).category_id)]
      : [];
  if (categoryIds.length === 0) return variationToSave.attributes;

  const requiredAttributes = await withTimeout(
    fetchRequiredProductCategoryAttributes(supabase, categoryIds),
    15000,
    null,
    'variacao:carregar-atributos-obrigatorios'
  );
  if (!requiredAttributes) {
    throw new Error(
      'Não foi possível confirmar os atributos obrigatórios da categoria. A variação não foi alterada.'
    );
  }
  const existingSpecs = parent.technicalSpecs || (parent as any).technical_specs || {};
  const [projectedVariation] = projectRequiredCategoryAttributesToVariations([variationToSave as any], {
    categoryIds,
    requiredAttributes,
    parentTechnicalValues: {
      ...(existingSpecs.technicalValues || {}),
      ...(parent.technicalValues || {}),
    },
  });
  return projectedVariation.attributes as T['attributes'];
}
