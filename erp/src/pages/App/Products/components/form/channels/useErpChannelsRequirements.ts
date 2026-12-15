import { useEffect, useState } from 'react';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import {
  getProductCategoryIds,
  type CatalogCharacteristicGroup,
  type CatalogCharacteristicRequirement,
} from '../../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { fetchTechnicalFieldDefinitions } from '../../../services/technicalFieldService';
import type Product from '../../../../../types/product.type';

/**
 * Loads category requirements and characteristic groups needed for ERP channel readiness.
 */
export function useErpChannelsRequirements(
  isOpen: boolean,
  isStockistOnly: boolean,
  formData: Partial<Product>,
  onClose: () => void
) {
  const [requirementsState, setRequirementsState] = useState<{
    categoryKey: string;
    status: 'idle' | 'loading' | 'ready' | 'error';
    requirements: CatalogCharacteristicRequirement[];
    groups: CatalogCharacteristicGroup[];
  }>({
    categoryKey: '',
    status: 'idle',
    requirements: [],
    groups: [],
  });

  const categoryIds = getProductCategoryIds(formData);
  const categoryKey = categoryIds.slice().sort().join('|');

  useEffect(() => {
    if (!isOpen || isStockistOnly || !categoryKey) return;
    let cancelled = false;
    const targetCategoryIds = categoryKey.split('|').filter(Boolean);
    setRequirementsState((prev) =>
      prev.categoryKey === categoryKey && prev.status === 'ready'
        ? prev
        : { categoryKey, status: 'loading', requirements: [], groups: [] }
    );
    void (async () => {
      try {
        const [requirements, groupData] = await Promise.all([
          withTimeout(
            fetchTechnicalFieldDefinitions('product-form', {
              categoryIds: targetCategoryIds,
              forceRefresh: false,
              requireCategoryLinks: true,
              includeOptionValues: false,
            }),
            15000,
            null,
            'produto:requisitos-canais-form'
          ),
          withTimeout(fetchCharacteristicGroups(), 15000, null, 'produto:grupos-canais-form'),
        ]);
        if (!cancelled) {
          setRequirementsState({
            categoryKey,
            status: requirements && groupData ? 'ready' : 'error',
            requirements: requirements || [],
            groups: groupData?.groups || [],
          });
        }
      } catch {
        if (!cancelled) {
          setRequirementsState({ categoryKey, status: 'error', requirements: [], groups: [] });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isStockistOnly, categoryKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const hasLoadedCategoryReqs =
    Boolean(categoryKey) &&
    requirementsState.categoryKey === categoryKey &&
    requirementsState.status === 'ready';

  return {
    categoryKey,
    requirementsStatus: requirementsState.status,
    requirements: hasLoadedCategoryReqs ? requirementsState.requirements : [],
    groups: hasLoadedCategoryReqs ? requirementsState.groups : [],
    categoryRequirementsVerified: !categoryKey || requirementsState.status !== 'error',
  };
}
