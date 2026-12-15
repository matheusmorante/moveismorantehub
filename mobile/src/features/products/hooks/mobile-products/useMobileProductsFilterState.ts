import { useCallback, useState } from 'react';
import type { ProductListPageSize } from '../../../../../../shared-utils/listingFormSchemas';
import {
  DEFAULT_MOBILE_PRODUCT_LIST_FILTERS,
  canShowMobileTestProducts,
  resolveMobileProductListResetState,
} from '../../domain/mobileProductListFilters';
import { useMobileProductListSearch } from '../useMobileProductListSearch';

export const DEFAULT_MOBILE_PRODUCTS_PER_PAGE: ProductListPageSize = 15;

interface UseMobileProductsFilterStateParams {
  mode: 'standard' | 'composition';
  canViewCompositions: boolean;
  isAdministrator: boolean;
}

/** Gerencia estados dos filtros, paginação e chave serializada de consulta de produtos mobile. */
export function useMobileProductsFilterState({
  mode,
  canViewCompositions,
  isAdministrator,
}: UseMobileProductsFilterStateParams) {
  const {
    searchTerm,
    appliedSearchTerm,
    setSearchTerm,
    submitSearchTerm,
    resetSearchTerm,
  } = useMobileProductListSearch();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled' | 'draft'>(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.statusFilter
  );
  const [showDeactivated, setShowDeactivated] = useState(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.showDeactivated
  );
  const [showTrash, setShowTrashState] = useState(false);
  const [showMergedProducts, setShowMergedProducts] = useState(false);
  const [showTestProducts, setShowTestProducts] = useState(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.showTestProducts
  );
  const canShowTestProducts = canShowMobileTestProducts(isAdministrator, showTestProducts);
  const [generalTypeFilter, setGeneralTypeFilter] = useState<'all' | 'product' | 'service'>(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.generalTypeFilter
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.categoryFilter
  );
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<'all' | 'published' | 'hidden'>(
    DEFAULT_MOBILE_PRODUCT_LIST_FILTERS.catalogStatusFilter
  );
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage: ProductListPageSize = DEFAULT_MOBILE_PRODUCTS_PER_PAGE;

  const requestFiltersKey = JSON.stringify({
    search: appliedSearchTerm,
    statusFilter,
    category: categoryFilter,
    catalogStatus: catalogStatusFilter,
    generalType: generalTypeFilter,
    includeDeactivated: showDeactivated,
    includeMerged: showMergedProducts,
    itemType: mode,
    canViewCompositions,
    showTrash,
    showTestProducts: canShowTestProducts,
    showMergedProducts,
    itemsPerPage,
  });

  const resetFilters = useCallback(() => {
    const resetState = resolveMobileProductListResetState({
      showTestProducts,
      showMergedProducts,
    });
    resetSearchTerm(resetState.searchTerm);
    setStatusFilter(resetState.statusFilter);
    setShowDeactivated(resetState.showDeactivated);
    setCategoryFilter(resetState.categoryFilter);
    setCatalogStatusFilter(resetState.catalogStatusFilter);
    setGeneralTypeFilter(resetState.generalTypeFilter);
    setShowTestProducts(resetState.showTestProducts);
    setShowMergedProducts(resetState.showMergedProducts);
    setCurrentPage(resetState.currentPage);
  }, [resetSearchTerm, showMergedProducts, showTestProducts]);

  const setShowTrash = useCallback(
    (value: boolean | ((previous: boolean) => boolean)) => {
      const next = typeof value === 'function' ? value(showTrash) : value;
      if (next === showTrash) return;
      setShowTrashState(next);
      setCurrentPage(1);
      setStatusFilter('all');
      setCatalogStatusFilter('all');
      setGeneralTypeFilter('all');
      setShowDeactivated(true);
    },
    [showTrash]
  );

  return {
    searchTerm,
    appliedSearchTerm,
    setSearchTerm,
    submitSearchTerm,
    statusFilter,
    setStatusFilter,
    showDeactivated,
    setShowDeactivated,
    showTrash,
    setShowTrash,
    showMergedProducts,
    setShowMergedProducts,
    setShowTestProducts,
    canShowTestProducts,
    generalTypeFilter,
    setGeneralTypeFilter,
    categoryFilter,
    setCategoryFilter,
    catalogStatusFilter,
    setCatalogStatusFilter,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    requestFiltersKey,
    resetFilters,
  };
}
