import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Product from '../../../../../types/product.type';
import type { ProductListFilters } from '../../types';
import { fetchProductsPage, activateProduct } from '@/pages/utils/productService/productService';
import { toast } from 'react-toastify';
import { flattenProductsForList } from '../../utils/catalog/productListTransformers';
import { toggleProductSelection } from '../../utils/selection/productSelection';
import { updateProductActivationState } from '../../utils/activation/productActivationState';
import { updateProductCatalogState } from '../../utils/catalog/productCatalogState';
import { persistAndInvalidateProductList } from './productQueryMutations';
import { shouldClearQueryListSnapshot } from '@/pages/utils/shared/queryListSnapshot';
import { validateErpActivationRequirements } from '../activation/useProductsActivationValidation';
import { persistProductActiveState } from '../activation/useProductsActivePersistence';
import { isTestProduct } from '@/pages/utils/hmlTestData';
import { useAuth } from '@/context/AuthContext';
import { canPerform } from '@/pages/utils/auth/permissionService';
import { getProfileRoles } from '@/pages/utils/auth/accessRoles';
import { fetchTechnicalFieldDefinitions } from '@/pages/App/Products/services/technicalFieldService';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { getProductCategoryIds } from '../../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { getProductCatalogMutationFailureNotice } from '../../../../../../../../shared-utils/productCatalogPermission';
import {
  productListQueryFiltersFormSchema,
  type ProductListPageSize,
} from '../../../../../../../../shared-utils/listingFormSchemas';
import { useZodForm } from '@/hooks/useZodForm';
import {
  resolveCatalogEntities,
  validateCatalogPublication,
  persistCatalogStatus,
} from '../actions/useProductsCatalogActions';
import {
  discardProductDraft,
  deactivateSingleProduct,
  deleteProductPermanently,
  executeMoveProductToTrash,
  executeRestoreProductFromTrash,
  executeBulkTrash,
  executeBulkRestore,
  executeBulkPermanentDelete,
} from '../actions/useProductsDeletionActions';

const EMPTY_PRODUCTS: Product[] = [];

export const useProducts = (filters?: ProductListFilters) => {
  const { profile } = useAuth();
  const canDeleteProducts = canPerform(
    'deleteProducts',
    profile ? getProfileRoles(profile) : []
  );
  // ═══════════════════════════════════════════════
  // SERVER PAGINATION state (TanStack Query + Backend Supabase .range)
  // ═══════════════════════════════════════════════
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
    queryFn: async () => {
      const validatedFilters = await validateProductListQueryFilters(queryFilters);
      if (validatedFilters === false) {
        throw new Error('Os filtros da lista de produtos são inválidos.');
      }
      return fetchProductsPage(queryPage, itemsPerPage, validatedFilters, {
        throwOnError: true,
        includeTrashEligibility: Boolean(trashEligibilityProfileId),
      });
    },
    staleTime: 60 * 1000, // 1 minuto de cache fresco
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
      // A cópia local serve para otimizações de mutação, mas não pode vazar
      // resultados da chave anterior quando uma nova busca falha.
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

  // Reset pagination and selection when filters change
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
          if (filters?.includeMergedVariations === true) {
            return true;
          }
          if (product.isVariation) {
            return !product.mergedToVariationId && !product.isMerged;
          }
          if (product.isParent) {
            return !product.isMerged;
          }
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

  // ─── Ações de exclusão e ativação ───────────────────
  const handleDelete = async (id: string) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir ou desativar produtos.');
      return;
    }
    const targetProduct = productsForCurrentQuery.find(
      (p) => String(p.id) === String(id) || String((p as any).realId) === String(id)
    );
    const isDraft = Boolean(targetProduct?.isDraft) || targetProduct?.status === 'draft';

    if (isDraft) {
      await discardProductDraft(id, refresh);
    } else {
      await deactivateSingleProduct(id);
    }
  };

  const handleRestore = async (id: string) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite reativar produtos.');
      return;
    }
    await executeRestoreProductFromTrash(id, refresh);
  };

  const handleMoveToTrash = async (product: Product) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite mover produtos para a lixeira.');
      return;
    }
    await executeMoveProductToTrash(product, refresh);
  };

  const handlePermanentDelete = async (id: string) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir produtos.');
      return;
    }
    await deleteProductPermanently(id, refresh);
  };

  const handleBulkTrash = async () => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir ou desativar produtos.');
      return;
    }
    await executeBulkTrash(selectedProducts, setSelectedProducts, setMutationLoading);
  };

  const handleBulkRestore = async () => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite reativar produtos.');
      return;
    }
    await executeBulkRestore(
      selectedProducts,
      removeRestoredProductsFromTrash,
      setSelectedProducts,
      setMutationLoading
    );
  };

  const handleBulkPermanentDelete = async () => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir produtos.');
      return;
    }
    await executeBulkPermanentDelete(
      selectedProducts,
      refresh,
      setSelectedProducts,
      setMutationLoading
    );
  };

  // ─── Seleção ───────────────────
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

  // ─── Alternância de Ativo/Inativo ERP ───────────────────
  const toggleActive = async (id: string, currentStatus: boolean) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir ou desativar produtos.');
      return;
    }
    const newActive = !currentStatus;

    if (newActive) {
      const validation = validateErpActivationRequirements(
        id,
        productsForCurrentQuery,
        productsForCurrentQuery
      );
      if (!validation.isValid) {
        if (validation.errorMessage?.includes('rascunho')) {
          toast.warning(validation.errorMessage);
        } else {
          toast.error(validation.errorMessage);
        }
        return;
      }
    }

    // Atualização otimista
    setServerProducts((previous) => updateProductActivationState(previous, id, newActive));

    try {
      await persistAndInvalidateProductList(
        () =>
          persistProductActiveState(id, newActive, productsForCurrentQuery, productsForCurrentQuery),
        () => queryClient.invalidateQueries({ queryKey: ['products'] })
      );
      toast.success(`Produto ${newActive ? 'ativado' : 'desativado'} com sucesso!`);
    } catch (error) {
      console.error('Erro ao alterar status:', error);
      toast.error('Erro ao alterar status do produto no banco.');
      // Reverte em caso de erro
      setServerProducts((previous) => updateProductActivationState(previous, id, currentStatus));
    }
  };

  // ─── Catálogo Digital ───────────────────
  const deactivateCatalog = async (id: string) => {
    try {
      const { parentProduct, variation, isVariation } = await resolveCatalogEntities(
        id,
        productsForCurrentQuery
      );
      const currentStatus = isVariation
        ? variation.status || parentProduct?.status || 'hidden'
        : parentProduct?.status || 'hidden';
      const newStatus = currentStatus === 'published' ? 'hidden' : 'published';

      if (newStatus === 'published') {
        let categoryRequirements: Awaited<ReturnType<typeof fetchTechnicalFieldDefinitions>> | null;
        let characteristicGroups: Awaited<ReturnType<typeof fetchCharacteristicGroups>>['groups'];
        try {
          const [requirementsResult, groupsResult] = await Promise.all([
            withTimeout(
              fetchTechnicalFieldDefinitions('product-form', {
                categoryIds: getProductCategoryIds(parentProduct ?? {}),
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
          categoryRequirements = requirementsResult;
          if (!categoryRequirements) throw new Error('Requisitos de categoria indisponíveis.');
          if (!groupsResult) throw new Error('Grupos de características indisponíveis.');
          characteristicGroups = groupsResult.groups;
        } catch {
          toast.error('Não foi possível verificar as características e grupos ativos do produto. O produto não foi publicado.');
          return;
        }

        const validation = validateCatalogPublication(
          parentProduct,
          variation,
          isVariation,
          categoryRequirements,
          { characteristicGroups }
        );
        if (!validation.isValid) {
          const toastOptions = {
            style: { whiteSpace: 'pre-line' as const },
            autoClose: 7000,
          };
          if (validation.errorMessage?.includes('rascunho')) {
            toast.warning(validation.errorMessage, toastOptions);
          } else {
            toast.error(validation.errorMessage, toastOptions);
          }
          return;
        }
      }

      await persistAndInvalidateProductList(
        () =>
          persistCatalogStatus(id, newStatus, parentProduct, variation, productsForCurrentQuery),
        () => queryClient.invalidateQueries({ queryKey: ['products'] })
      );

      setServerProducts((previous) => updateProductCatalogState(previous, id, newStatus));
      if (isVariation) {
        toast.success(
          `Variação ${newStatus === 'published' ? 'publicada no Catálogo Digital.' : 'ocultada do Catálogo Digital.'}`
        );
      } else {
        toast.success(
          `Catálogo Digital: Produto ${newStatus === 'published' ? 'publicado' : 'ocultado'} com sucesso! 🚀`
        );
      }
    } catch (error) {
      console.error('Erro ao alternar catálogo:', error);
      const failureNotice = getProductCatalogMutationFailureNotice(error);
      toast.error(failureNotice.message);
    }
  };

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
    handleDelete,
    handleRestore,
    handleMoveToTrash,
    handlePermanentDelete,
    selectedProducts,
    toggleSelection,
    selectAll,
    clearSelection,
    handleBulkTrash,
    handleBulkRestore,
    handleBulkPermanentDelete,
    toggleActive,
    deactivateCatalog,
    refresh,
  };
};
