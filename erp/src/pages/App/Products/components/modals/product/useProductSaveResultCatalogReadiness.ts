import { useEffect, useState } from 'react';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import {
  checkEcomLegibility,
  getProductCategoryIds,
  type CatalogCharacteristicGroup,
  type CatalogCharacteristicRequirement,
  type EcomLegibilityResult,
} from '../../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import type Product from '../../../../../types/product.type';
import { fetchTechnicalFieldDefinitions } from '../../../services/technicalFieldService';

export interface CatalogReadinessState {
  productId: string;
  status: 'checking' | 'ready' | 'error';
  result?: EcomLegibilityResult;
  requirements?: CatalogCharacteristicRequirement[];
  characteristicGroups?: CatalogCharacteristicGroup[];
}

/**
 * Fetches category requirements and characteristic groups to evaluate Digital Catalog readiness.
 */
export function useProductSaveResultCatalogReadiness(
  product: Product | undefined,
  currentProductId: string,
  canPublishToCatalog: boolean
) {
  const [catalogReadiness, setCatalogReadiness] = useState<CatalogReadinessState>({
    productId: '',
    status: 'checking',
  });

  useEffect(() => {
    if (!product || !canPublishToCatalog) return;
    let cancelled = false;
    const productId = product.id || '';
    setCatalogReadiness({ productId, status: 'checking' });
    void (async () => {
      try {
        const [requirements, groupData] = await Promise.all([
          withTimeout(
            fetchTechnicalFieldDefinitions('product-form', {
              categoryIds: getProductCategoryIds(product),
              forceRefresh: true,
              requireCategoryLinks: true,
              includeOptionValues: false,
            }),
            15000,
            null,
            'produto:verificar-requisitos-do-catalogo'
          ),
          withTimeout(
            fetchCharacteristicGroups(),
            15000,
            null,
            'produto:verificar-grupos-de-características'
          ),
        ]);
        if (!requirements) throw new Error('Requisitos de categoria indisponíveis.');
        if (!groupData) throw new Error('Aplicações dos grupos indisponíveis.');
        const result = checkEcomLegibility(product as any, requirements, {
          characteristicGroups: groupData.groups,
        });
        if (!cancelled) {
          setCatalogReadiness({
            productId,
            status: 'ready',
            result,
            requirements,
            characteristicGroups: groupData.groups,
          });
        }
      } catch {
        if (!cancelled) setCatalogReadiness({ productId, status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [product, canPublishToCatalog]);

  return catalogReadiness.productId === currentProductId
    ? catalogReadiness
    : { productId: currentProductId, status: 'checking' as const };
}
