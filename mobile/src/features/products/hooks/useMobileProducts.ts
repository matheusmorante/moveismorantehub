import { useMobileProductActivationActions } from './useMobileProductActivationActions';
import { useMobileProductTrashActions } from './useMobileProductTrashActions';
import { useMobileProductsQueryState } from './mobile-products/useMobileProductsQueryState';
import { useMobileProductsMutations } from './mobile-products/useMobileProductsMutations';

/** Hook principal de listagem, filtros, publicação no catálogo e ações CRUD de produtos mobile. */
export function useMobileProducts(
  mode: 'standard' | 'composition' = 'standard',
  enabled = true,
  canViewCompositions = false,
  isAdministrator = false,
  profileReady = true,
  { includeTrashEligibility = true }: { includeTrashEligibility?: boolean } = {}
) {
  const query = useMobileProductsQueryState({
    mode,
    enabled,
    canViewCompositions,
    isAdministrator,
    profileReady,
    includeTrashEligibility,
  });

  const { handleToggleActive } = useMobileProductActivationActions({
    products: query.products,
    setProducts: query.setProducts,
    currentPage: query.currentPage,
    loadProducts: query.loadProducts,
  });

  const { handleMoveToTrash, handleRestoreFromTrash } = useMobileProductTrashActions({
    currentPage: query.currentPage,
    loadProducts: query.loadProducts,
  });

  const mutations = useMobileProductsMutations({
    products: query.products,
    setProducts: query.setProducts,
    setTotalItems: query.setTotalItems,
    currentPage: query.currentPage,
    loadProducts: query.loadProducts,
    reloadCurrentProductPage: query.reloadCurrentProductPage,
  });

  return {
    products: profileReady ? query.products : [],
    loading: query.loading || (enabled && !profileReady),
    loadError: query.loadError,
    refreshing: query.refreshing,
    searchTerm: query.searchTerm,
    statusFilter: query.statusFilter,
    showDeactivated: query.showDeactivated,
    showTrash: query.showTrash,
    categoryFilter: query.categoryFilter,
    catalogStatusFilter: query.catalogStatusFilter,
    generalTypeFilter: query.generalTypeFilter,
    showMergedProducts: query.showMergedProducts,
    showTestProducts: query.canShowTestProducts,
    currentPage: query.currentPage,
    totalItems: profileReady ? query.totalItems : 0,
    totalPages: query.totalPages,
    itemsPerPage: query.itemsPerPage,
    setSearchTerm: query.setSearchTerm,
    submitSearchTerm: query.submitSearchTerm,
    resetFilters: query.resetFilters,
    setStatusFilter: query.setStatusFilter,
    setShowDeactivated: query.setShowDeactivated,
    setShowTrash: query.setShowTrash,
    setCategoryFilter: query.setCategoryFilter,
    setCatalogStatusFilter: query.setCatalogStatusFilter,
    setGeneralTypeFilter: query.setGeneralTypeFilter,
    setShowMergedProducts: query.setShowMergedProducts,
    onToggleTestProducts: () => query.setShowTestProducts((value) => !value),
    onToggleMergedProducts: () => query.setShowMergedProducts((prev) => !prev),
    setCurrentPage: query.setCurrentPage,
    refresh: query.refresh,
    retry: query.retry,
    handleToggleCatalog: mutations.handleToggleCatalog,
    handleToggleActive,
    handleDelete: mutations.handleDelete,
    handleMoveToTrash,
    handleRestoreFromTrash,
    handleSave: mutations.handleSave,
    handleAutoSave: mutations.handleAutoSave,
  };
}
