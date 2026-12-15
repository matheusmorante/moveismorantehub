import type { Dispatch, SetStateAction } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import type Product from '../../../../../types/product.type';
import { fetchTechnicalFieldDefinitions } from '@/pages/App/Products/services/technicalFieldService';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { getProductCategoryIds } from '../../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { getProductCatalogMutationFailureNotice } from '../../../../../../../../shared-utils/productCatalogPermission';
import { updateProductActivationState } from '../../utils/activation/productActivationState';
import { updateProductCatalogState } from '../../utils/catalog/productCatalogState';
import { persistAndInvalidateProductList } from '../data/productQueryMutations';
import { validateErpActivationRequirements } from '../activation/useProductsActivationValidation';
import { persistProductActiveState } from '../activation/useProductsActivePersistence';
import {
  resolveCatalogEntities,
  validateCatalogPublication,
  persistCatalogStatus,
} from './useProductsCatalogActions';
import {
  discardProductDraft,
  deactivateSingleProduct,
  deleteProductPermanently,
  executeMoveProductToTrash,
  executeRestoreProductFromTrash,
  executeBulkTrash,
  executeBulkRestore,
  executeBulkPermanentDelete,
} from './useProductsDeletionActions';

interface UseProductsListMutationsParams {
  canDeleteProducts: boolean;
  productsForCurrentQuery: Product[];
  selectedProducts: string[];
  setSelectedProducts: Dispatch<SetStateAction<string[]>>;
  setServerProducts: Dispatch<SetStateAction<Product[]>>;
  setMutationLoading: Dispatch<SetStateAction<boolean>>;
  removeRestoredProductsFromTrash: (ids: string[]) => void;
  refresh: () => void;
  queryClient: QueryClient;
}

/** Agrupa ações de exclusão, restauração, ativação ERP e publicação no Catálogo Digital. */
export function useProductsListMutations({
  canDeleteProducts,
  productsForCurrentQuery,
  selectedProducts,
  setSelectedProducts,
  setServerProducts,
  setMutationLoading,
  removeRestoredProductsFromTrash,
  refresh,
  queryClient,
}: UseProductsListMutationsParams) {
  const handleDelete = async (id: string) => {
    if (!canDeleteProducts) {
      toast.error('Seu perfil não permite excluir ou desativar produtos.');
      return;
    }
    const targetProduct = productsForCurrentQuery.find(
      (p) => String(p.id) === String(id) || String((p as any).realId) === String(id)
    );
    const isDraft = Boolean(targetProduct?.isDraft) || targetProduct?.status === 'draft';
    if (isDraft) await discardProductDraft(id, refresh);
    else await deactivateSingleProduct(id);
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
        if (validation.errorMessage?.includes('rascunho')) toast.warning(validation.errorMessage);
        else toast.error(validation.errorMessage);
        return;
      }
    }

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
      setServerProducts((previous) => updateProductActivationState(previous, id, currentStatus));
    }
  };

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
    handleDelete,
    handleRestore,
    handleMoveToTrash,
    handlePermanentDelete,
    handleBulkTrash,
    handleBulkRestore,
    handleBulkPermanentDelete,
    toggleActive,
    deactivateCatalog,
  };
}
