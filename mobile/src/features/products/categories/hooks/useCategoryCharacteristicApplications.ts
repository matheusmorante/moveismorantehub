import { useCallback, useRef, useState } from 'react';
import type { CharacteristicCategoryApplication } from '../../../../../../shared-utils/catalog/categoryCharacteristicApplication';
import { fetchMobileCharacteristicApplications } from '../../services/categories/mobileCharacteristicCategoryApplications';

export const useCategoryCharacteristicApplications = () => {
  const [applications, setApplications] = useState<CharacteristicCategoryApplication[]>([]);
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [applicationsLoadFailed, setApplicationsLoadFailed] = useState(false);
  const request = useRef(0);

  const resetApplications = useCallback(() => {
    request.current += 1;
    setApplications([]);
    setLoadingApplications(false);
    setApplicationsLoadFailed(false);
  }, []);

  const loadApplications = useCallback(async (categoryId?: string, categoryName = '') => {
    const requestId = ++request.current;
    setApplications([]);
    setLoadingApplications(true);
    setApplicationsLoadFailed(false);
    try {
      const result = await fetchMobileCharacteristicApplications(categoryId, categoryName);
      if (requestId === request.current) setApplications(result);
    } catch (error) {
      if (requestId === request.current) {
        console.warn('Erro ao carregar aplicações das características:', error);
        setApplicationsLoadFailed(true);
      }
    } finally {
      if (requestId === request.current) setLoadingApplications(false);
    }
  }, []);

  return { applications, setApplications, loadingApplications, applicationsLoadFailed, loadApplications, resetApplications };
};
