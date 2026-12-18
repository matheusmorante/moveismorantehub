import { useCallback, useEffect, useRef, useState } from 'react';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { productListFormSchema } from '../../../../../../shared-utils/listingFormSchemas';
import { isProductVariationSearchTooBroadError } from '../../../../../../shared-utils/productListSearch';
import { resolveMobileProductStatusFilter } from '../../domain/mobileProductListFilters';
import {
  createMobileProductListRequestGuard,
  retryMobileProductListReadOnce,
  resolveMobileProductListPageAfterResult,
  resolveMobileProductListRequestIndicators,
  resolveMobileProductListRequestPage,
  shouldClearMobileProductListSnapshot,
} from '../../domain/mobileProductListRequest';
import { fetchMobileProductsPage } from '../../services/products/mobileProductFetchService';
import { useMobileProductsFilterState } from './useMobileProductsFilterState';

interface UseMobileProductsQueryStateParams {
  mode: 'standard' | 'composition';
  enabled: boolean;
  canViewCompositions: boolean;
  isAdministrator: boolean;
  profileReady: boolean;
  includeTrashEligibility: boolean;
}

/** Gerencia consulta paginada, validação RHF/Zod e ciclos de atualização da lista de produtos mobile. */
export function useMobileProductsQueryState({
  mode,
  enabled,
  canViewCompositions,
  isAdministrator,
  profileReady,
  includeTrashEligibility,
}: UseMobileProductsQueryStateParams) {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [totalItems, setTotalItems] = useState(0);

  const filters = useMobileProductsFilterState({
    mode,
    canViewCompositions,
    isAdministrator,
  });
  const { currentPage, requestFiltersKey, setCurrentPage } = filters;

  const loadRequestGuardRef = useRef(createMobileProductListRequestGuard());
  const successfulSnapshotKeyRef = useRef<string | null>(null);
  const reloadCurrentProductPageRef = useRef<() => Promise<void>>(async () => undefined);
  const previousRequestFiltersKeyRef = useRef(requestFiltersKey);

  const requestPage = resolveMobileProductListRequestPage(
    currentPage,
    requestFiltersKey,
    previousRequestFiltersKeyRef.current
  );

  const { validateValues: validateList } = useZodForm(productListFormSchema, {
    page: filters.currentPage,
    itemsPerPage: filters.itemsPerPage,
    search: filters.appliedSearchTerm,
    statusFilter: filters.statusFilter,
    category: filters.categoryFilter,
    catalogStatus: filters.catalogStatusFilter,
    itemType: mode,
    generalType: filters.generalTypeFilter,
    includeDeactivated: filters.showDeactivated,
    showTrash: filters.showTrash,
    showTestProducts: filters.canShowTestProducts,
    showMergedProducts: filters.showMergedProducts,
  });

  const loadProducts = useCallback(
    async (pull = false, page = 1) => {
      const requestId = loadRequestGuardRef.current.begin();
      const signal = loadRequestGuardRef.current.signal;
      const requestedSnapshotKey = JSON.stringify([
        filters.requestFiltersKey,
        page,
        includeTrashEligibility,
      ]);
      if (!enabled || !profileReady) {
        setProducts([]);
        setTotalItems(0);
        successfulSnapshotKeyRef.current = null;
        setLoadError(null);
        setLoading(enabled && !profileReady);
        setRefreshing(false);
        return;
      }
      const requestIndicators = resolveMobileProductListRequestIndicators(pull);
      if (requestIndicators.loading) setLoading(true);
      setRefreshing(requestIndicators.refreshing);
      setLoadError(null);
      try {
        const values = await validateList(
          {
            page,
            itemsPerPage: filters.itemsPerPage,
            search: filters.appliedSearchTerm,
            statusFilter: filters.statusFilter,
            category: filters.categoryFilter,
            catalogStatus: filters.catalogStatusFilter,
            itemType: mode,
            generalType: filters.generalTypeFilter,
            includeDeactivated: filters.showDeactivated,
            showTrash: filters.showTrash,
            showTestProducts: filters.canShowTestProducts,
            showMergedProducts: filters.showMergedProducts,
          },
          (errors) => {
            if (loadRequestGuardRef.current.isCurrent(requestId)) {
              setLoadError(Object.values(flattenFormErrors(errors))[0]);
            }
          }
        );
        if (!loadRequestGuardRef.current.isCurrent(requestId)) return;
        if (!values) {
          if (
            shouldClearMobileProductListSnapshot(
              successfulSnapshotKeyRef.current,
              requestedSnapshotKey
            )
          ) {
            setProducts([]);
            setTotalItems(0);
          }
          return;
        }
        const { data, total } = await retryMobileProductListReadOnce(
          () =>
            fetchMobileProductsPage(values.page, values.itemsPerPage, {
              signal,
              search: values.search,
              statusFilter: resolveMobileProductStatusFilter(values.statusFilter, values.search),
              includeDeactivated:
                values.includeDeactivated ||
                values.statusFilter === 'disabled' ||
                Boolean(values.search),
              includeMerged: values.showMergedProducts,
              category: values.category || undefined,
              catalogStatus: values.catalogStatus,
              itemType: values.itemType,
              generalType: values.itemType === 'standard' ? values.generalType : 'all',
              canViewCompositions,
              includeTrashEligibility,
              showTrash: values.showTrash,
              showTestProducts: values.showTestProducts,
              sortBy: 'updatedAt',
              throwOnError: true,
            }),
          () => loadRequestGuardRef.current.isCurrent(requestId)
        );
        if (!loadRequestGuardRef.current.isCurrent(requestId)) return;
        setProducts(data);
        setTotalItems(total);
        successfulSnapshotKeyRef.current = requestedSnapshotKey;
      } catch (err) {
        if (!loadRequestGuardRef.current.isCurrent(requestId)) return;
        console.warn('[useMobileProducts] Erro ao carregar:', err);
        if (
          shouldClearMobileProductListSnapshot(
            successfulSnapshotKeyRef.current,
            requestedSnapshotKey
          )
        ) {
          setProducts([]);
          setTotalItems(0);
        }
        setLoadError(
          isProductVariationSearchTooBroadError(err)
            ? err.message
            : 'Não foi possível carregar os produtos.'
        );
      } finally {
        if (loadRequestGuardRef.current.isCurrent(requestId)) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      filters.appliedSearchTerm,
      filters.statusFilter,
      filters.categoryFilter,
      filters.catalogStatusFilter,
      filters.generalTypeFilter,
      filters.showDeactivated,
      filters.showTrash,
      filters.showMergedProducts,
      filters.canShowTestProducts,
      filters.itemsPerPage,
      filters.requestFiltersKey,
      mode,
      canViewCompositions,
      includeTrashEligibility,
      enabled,
      profileReady,
      validateList,
    ]
  );

  useEffect(() => {
    reloadCurrentProductPageRef.current = () => loadProducts(true, filters.currentPage);
  }, [filters.currentPage, loadProducts]);

  useEffect(() => {
    const guard = loadRequestGuardRef.current;
    const filtersChanged = previousRequestFiltersKeyRef.current !== requestFiltersKey;
    if (filtersChanged) {
      previousRequestFiltersKeyRef.current = requestFiltersKey;
      setCurrentPage(1);
    }

    if (enabled && profileReady) {
      loadProducts(false, requestPage);
    } else {
      guard.invalidate();
      setProducts([]);
      setTotalItems(0);
      successfulSnapshotKeyRef.current = null;
      setLoadError(null);
      setLoading(enabled && !profileReady);
      setRefreshing(false);
    }
    return () => {
      guard.invalidate();
    };
  }, [enabled, requestFiltersKey, setCurrentPage, loadProducts, profileReady, requestPage]);

  const totalPages = Math.max(1, Math.ceil(totalItems / filters.itemsPerPage));
  const hasSuccessfulCurrentPageSnapshot =
    successfulSnapshotKeyRef.current ===
    JSON.stringify([filters.requestFiltersKey, filters.currentPage]);
  const pageAfterCurrentResult = resolveMobileProductListPageAfterResult(
    filters.currentPage,
    totalPages,
    hasSuccessfulCurrentPageSnapshot
  );

  useEffect(() => {
    if (pageAfterCurrentResult !== currentPage) {
      setCurrentPage(pageAfterCurrentResult);
    }
  }, [currentPage, setCurrentPage, pageAfterCurrentResult]);

  const reloadCurrentProductPage = useCallback(() => reloadCurrentProductPageRef.current(), []);
  const refresh = useCallback(
    () => loadProducts(true, filters.currentPage),
    [filters.currentPage, loadProducts]
  );
  const retry = useCallback(
    () => loadProducts(false, filters.currentPage),
    [filters.currentPage, loadProducts]
  );

  return {
    products,
    setProducts,
    loading,
    loadError,
    refreshing,
    totalItems,
    setTotalItems,
    totalPages,
    ...filters,
    loadProducts,
    reloadCurrentProductPage,
    refresh,
    retry,
  };
}
