import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Product from '../../../../../types/product.type';
import type { ProductListFilters } from '../../types';
import { fetchProductsPage } from '@/pages/utils/productService/productService';
import { flattenProductsForList } from '../../utils/catalog/productListTransformers';
import { toggleProductSelection } from '../../utils/selection/productSelection';
import { shouldClearQueryListSnapshot } from '@/pages/utils/shared/queryListSnapshot';
import { isTestProduct } from '@/pages/utils/hmlTestData';
import { useAuth } from '@/context/AuthContext';
import { canPerform } from '@/pages/utils/auth/permissionService';
import { getProfileRoles } from '@/pages/utils/auth/accessRoles';
import {
  productListQueryFiltersFormSchema,
  type ProductListPageSize,
} from '../../../../../../../../shared-utils/listingFormSchemas';
import { useZodForm } from '@/hooks/useZodForm';
import { useProductsListMutations } from '../actions/useProductsListMutations';

const EMPTY_PRODUCTS: Product[] = [];

export const useProducts = (filters?: ProductListFilters) => {
  const { profile } = useAuth();
  const canDeleteProducts = canPerform(
    'deleteProducts',
    profile ? getProfileRoles(profile) : []
  );
  const queryClient = useQueryClient();
  const [serverProducts, setServerProducts] = useState<Product[]>([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [serverSnapshotKey, setServerSnapshotKey] = useState('');
  const [serverSnapshotFiltersKey, setServerSnapshotFiltersKey] = useState('');
  const [mutationLoading, setMutationLoading] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage: ProductListPageSize = 15;
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);

  const queryFilters = useMemo(() => {
    const hasSearch = Boolean(filters?.search && filters.search.trim().length > 0);
    return {
      showTrash: filters?.showTrash,
      search: filters?.search,
      category: filters?.category,
      activeOnly: hasSearch ? undefined : filters?.activeOnly,
      status: filters?.status,
      isDraft: filters?.isDraft,
      includeDeactivated: hasSearch ? true : (filters?.includeDeactivated ?? true),
      itemType: filters?.itemType,
      excludeItemType: filters?.excludeItemType,
      excludeTestProducts: !filters?.showTestProducts,
      sortBy: filters?.sortBy ?? 'updatedAt',
      sortOrder: filters?.sortOrder ?? 'desc',
    };
  }, [
    filters?.showTrash,
    filters?.search,
    filters?.category,
    filters?.activeOnly,
    filters?.status,
    filters?.isDraft,
    filters?.includeDeactivated,
    filters?.itemType,
    filters?.excludeItemType,
    filters?.showTestProducts,
    filters?.sortBy,
    filters?.sortOrder,
  ]);
  const { validateValues: validateProductListQueryFilters } = useZodForm(
    productListQueryFiltersFormSchema,
    queryFilters,
  );

  const queryFiltersKey = JSON.stringify(queryFilters);
  const pageResetFiltersKey = JSON.stringify([
    queryFiltersKey,
    filters?.includeMergedVariations === true,
  ]);
  const previousPageResetFiltersKey = useRef(pageResetFiltersKey);
  const listFiltersChanged = previousPageResetFiltersKey.current !== pageResetFiltersKey;
  const queryPage = listFiltersChanged ? 1 : currentPage;
  const trashEligibilityProfileId =
    canDeleteProducts && !queryFilters.showTrash && queryFilters.isDraft !== true
      ? profile?.id
      : undefined;
  const productPageQueryKey = ['products', queryFilters, queryPage, itemsPerPage, trashEligibilityProfileId] as const;
  const querySnapshotKey = JSON.stringify(productPageQueryKey);

  const { data: queryResult, isLoading: serverLoading, error: queryError } = useQuery({
    queryKey: productPageQueryKey,
    queryFn: async ({ signal }) => {
      const validatedFilters = await validateProductListQueryFilters(queryFilters);
      if (signal.aborted) throw new DOMException('Busca de produtos cancelada.', 'AbortError');
      if (validatedFilters === false) {
        throw new Error('Os filtros da lista de produtos são inválidos.');
      }
      return fetchProductsPage(queryPage, itemsPerPage, validatedFilters, {
        throwOnError: true,
        includeTrashEligibility: Boolean(trashEligibilityProfileId),
        signal,
      });
    },
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
  const failedWithoutCurrentData = shouldClearQueryListSnapshot(queryResult, queryError);
  const hasCurrentQuerySnapshot = serverSnapshotKey === querySnapshotKey;
  const currentServerProducts = hasCurrentQuerySnapshot
    ? serverProducts
    : (queryResult?.data ?? EMPTY_PRODUCTS);
  const currentServerTotal = hasCurrentQuerySnapshot
    ? serverTotal
    : (queryResult?.total ?? (serverSnapshotFiltersKey === queryFiltersKey ? serverTotal : 0));
  const productsForCurrentQuery = failedWithoutCurrentData ? EMPTY_PRODUCTS : currentServerProducts;

  useEffect(() => {
    if (queryResult) {
      setServerProducts(queryResult.data);
      setServerTotal(queryResult.total);
      setServerSnapshotKey(querySnapshotKey);
      setServerSnapshotFiltersKey(queryFiltersKey);
    } else if (shouldClearQueryListSnapshot(queryResult, queryError)) {
      setServerProducts([]);
      setServerTotal(0);
      setServerSnapshotKey(querySnapshotKey);
      setServerSnapshotFiltersKey(queryFiltersKey);
    }
  }, [queryResult, queryError, querySnapshotKey, queryFiltersKey]);

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['products'] });
  }, [queryClient]);

  const removeRestoredProductsFromTrash = useCallback(
    (ids: string[]) => {
      const restoredIds = new Set(ids.map(String));
      setServerProducts((previous) =>
        previous.filter((product) => !restoredIds.has(String(product.id)))
      );
      if (filters?.showTrash) {
        setServerTotal((previous) => Math.max(0, previous - restoredIds.size));
      }
    },
    [filters?.showTrash]
  );

  useEffect(() => {
    previousPageResetFiltersKey.current = pageResetFiltersKey;
    setCurrentPage(1);
    setSelectedProducts([]);
  }, [pageResetFiltersKey]);

  const serverTransformed = useMemo(
    () =>
      flattenProductsForList(productsForCurrentQuery)
        .map((product) => {
          if (product.isParent && product.allVariations) {
            return {
              ...product,
              allVariations: product.allVariations.filter(
                (variation) =>
                  filters?.includeMergedVariations === true || !variation.mergedToVariationId
              ),
            };
          }
          return product;
        })
        .filter((product) => {
          if (filters?.includeMergedVariations === true) return true;
          if (product.isVariation) return !product.mergedToVariationId && !product.isMerged;
          if (product.isParent) return !product.isMerged;
          return !product.mergedToVariationId && !product.isMerged;
        })
        .filter((product) => Boolean(filters?.showTestProducts) || !isTestProduct(product)),
    [productsForCurrentQuery, filters?.includeMergedVariations, filters?.showTestProducts]
  );

  const totalItems = failedWithoutCurrentData ? 0 : currentServerTotal;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));

  useEffect(() => {
    if (queryError) return;
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages, queryError]);

  const paginatedProducts = serverTransformed;
  const hasTestProducts = useMemo(
    () => flattenProductsForList(productsForCurrentQuery).some(isTestProduct),
    [productsForCurrentQuery]
  );

  const toggleSelection = (id: string) => {
    setSelectedProducts((previous) => toggleProductSelection(previous, id, serverTransformed));
  };

  const selectAll = () => {
    const allIdsOnPage = paginatedProducts.map((p) => p.id!).filter(Boolean);
    const allSelected = allIdsOnPage.every((id) => selectedProducts.includes(id));
    if (allSelected) {
      setSelectedProducts((prev) => prev.filter((id) => !allIdsOnPage.includes(id)));
    } else {
      const newSelections = allIdsOnPage.filter((id) => !selectedProducts.includes(id));
      setSelectedProducts((prev) => [...prev, ...newSelections]);
    }
  };

  const clearSelection = () => setSelectedProducts([]);

  const mutations = useProductsListMutations({
    canDeleteProducts,
    productsForCurrentQuery,
    selectedProducts,
    setSelectedProducts,
    setServerProducts,
    setMutationLoading,
    removeRestoredProductsFromTrash,
    refresh,
    queryClient,
  });

  return {
    products: productsForCurrentQuery,
    paginatedProducts,
    hasTestProducts,
    totalItems,
    currentPage,
    itemsPerPage,
    totalPages,
    setCurrentPage,
    loading: serverLoading || mutationLoading,
    error: queryError,
    isServerPagination: true,
    canDeleteProducts,
    selectedProducts,
    toggleSelection,
    selectAll,
    clearSelection,
    ...mutations,
    refresh,
  };
};
