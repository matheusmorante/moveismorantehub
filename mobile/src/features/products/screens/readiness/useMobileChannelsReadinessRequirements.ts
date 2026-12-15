import { useEffect, useState } from 'react';
import {
  getProductCategoryIds,
  type CatalogCharacteristicRequirement,
} from '../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { fetchMobileProductTechnicalFields } from '../../services/categories/mobileProductTechnicalService';

/**
 * Loads category requirements used by mobile channels readiness modal when visible.
 */
export function useMobileChannelsReadinessRequirements(
  visible: boolean,
  isStockistOnly: boolean,
  hideCatalogPublicationStatus: boolean,
  formData: Record<string, any>
) {
  const [requirementsState, setRequirementsState] = useState<{
    categoryKey: string;
    status: 'idle' | 'loading' | 'ready' | 'error';
    requirements: CatalogCharacteristicRequirement[];
  }>({
    categoryKey: '',
    status: 'idle',
    requirements: [],
  });

  const categoryIds = getProductCategoryIds(formData || {});
  const categoryKey = categoryIds.slice().sort().join('|');

  useEffect(() => {
    if (!visible || isStockistOnly || hideCatalogPublicationStatus || !categoryKey) return;
    let cancelled = false;
    const targetCategoryIds = categoryKey.split('|').filter(Boolean);
    setRequirementsState((prev) =>
      prev.categoryKey === categoryKey && prev.status === 'ready'
        ? prev
        : { categoryKey, status: 'loading', requirements: [] }
    );
    void (async () => {
      try {
        const requirements = await withTimeout(
          fetchMobileProductTechnicalFields({
            categoryIds: targetCategoryIds,
            requireCategoryLinks: true,
            includeOptionValues: false,
          }),
          15_000,
          null,
          'produto:requisitos-canais-form-mobile'
        );
        if (!cancelled) {
          const normalizedRequirements: CatalogCharacteristicRequirement[] = (requirements || []).map(
            (field) => ({ ...field, data_type: field.data_type ?? undefined })
          );
          setRequirementsState({
            categoryKey,
            status: requirements ? 'ready' : 'error',
            requirements: normalizedRequirements,
          });
        }
      } catch {
        if (!cancelled) {
          setRequirementsState({ categoryKey, status: 'error', requirements: [] });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, isStockistOnly, hideCatalogPublicationStatus, categoryKey]);

  const hasLoadedCategoryReqs =
    Boolean(categoryKey) &&
    requirementsState.categoryKey === categoryKey &&
    requirementsState.status === 'ready';

  return {
    requirementsStatus: requirementsState.status,
    requirements: hasLoadedCategoryReqs ? requirementsState.requirements : [],
    categoryRequirementsVerified: !categoryKey || requirementsState.status !== 'error',
  };
}
