import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import { isProductDraft } from '../../../../../../shared-utils/productDraftSnapshot';
import {
  getProductCategoryIds,
  validateCatalogPublication,
} from '../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { getProductCatalogMutationFailureNotice } from '../../../../../../shared-utils/productCatalogPermission';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { applyMobileProductCatalogStatusToList } from '../../domain/mobileProductListCatalogStatus';
import {
  fetchMobileProductTechnicalFields,
  type MobileProductTechnicalField,
} from '../../services/categories/mobileProductTechnicalService';
import {
  deleteMobileProduct,
  saveMobileProduct,
  toggleMobileProductCatalog,
} from '../../services/products/mobileProductMutationService';
import { triggerMobileProductMetaCatalogSync } from '../../services/catalog/mobileProductMetaCatalogSyncService';

interface UseMobileProductsMutationsParams {
  products: any[];
  setProducts: Dispatch<SetStateAction<any[]>>;
  setTotalItems: Dispatch<SetStateAction<number>>;
  currentPage: number;
  loadProducts: (pull?: boolean, page?: number) => Promise<void>;
  reloadCurrentProductPage: () => Promise<void>;
}

/** Concentra mutações de catálogo digital, exclusão e salvamento de produtos no app mobile. */
export function useMobileProductsMutations({
  products,
  setProducts,
  setTotalItems,
  currentPage,
  loadProducts,
  reloadCurrentProductPage,
}: UseMobileProductsMutationsParams) {
  const catalogMutationIdsRef = useRef(new Set<string>());

  const handleToggleCatalog = async (
    productId: string,
    currentStatus: string,
    isVar = false,
    varId?: string
  ) => {
    const targetProd = products.find((p) => p.id === productId);
    const variation = isVar
      ? (targetProd?.allVariations || []).find((v: any) => String(v.id) === String(varId))
      : null;

    if (currentStatus !== 'published' && targetProd) {
      let categoryRequirements: MobileProductTechnicalField[] | null;
      try {
        categoryRequirements = await withTimeout(
          fetchMobileProductTechnicalFields({
            categoryIds: getProductCategoryIds(targetProd),
            requireCategoryLinks: true,
            includeOptionValues: false,
          }),
          15000,
          null,
          'produto:verificar-requisitos-do-catalogo'
        );
        if (!categoryRequirements) throw new Error('Requisitos de categoria indisponíveis.');
      } catch {
        Alert.alert(
          'Verificação indisponível',
          'Não foi possível verificar as características obrigatórias da categoria. O produto não foi publicado.'
        );
        return;
      }

      const validation = validateCatalogPublication(
        targetProd,
        variation,
        isVar,
        categoryRequirements
      );
      if (!validation.isValid) {
        Alert.alert(
          validation.errorMessage?.includes('rascunho')
            ? 'Produto em Rascunho'
            : 'Produto não pode ser publicado',
          validation.errorMessage || 'Preencha os requisitos do catálogo antes de publicar.'
        );
        return;
      }
    }

    if (catalogMutationIdsRef.current.has(productId)) return;
    catalogMutationIdsRef.current.add(productId);

    try {
      const expectedNextStatus = currentStatus === 'published' ? 'hidden' : 'published';
      setProducts((previous) =>
        applyMobileProductCatalogStatusToList(previous, productId, expectedNextStatus, isVar, varId)
      );
      const next = await toggleMobileProductCatalog(productId, currentStatus, isVar, varId, true);
      // Recarrega para remover famílias que deixaram de satisfazer o filtro publicado
      // e recalcular contagem/paginação antes de aplicar o fallback otimista.
      await reloadCurrentProductPage();
      setProducts((previous) =>
        applyMobileProductCatalogStatusToList(previous, productId, next, isVar, varId)
      );
    } catch (err) {
      console.warn('Erro ao alterar catálogo:', err);
      try {
        await reloadCurrentProductPage();
      } catch (reloadError) {
        console.warn('Falha ao atualizar a lista após a alteração do catálogo:', reloadError);
      }
      const failureNotice = getProductCatalogMutationFailureNotice(err);
      Alert.alert(failureNotice.title, failureNotice.message);
    } finally {
      catalogMutationIdsRef.current.delete(productId);
    }
  };

  const handleDelete = async (productId: string, isDraft = false) => {
    try {
      await deleteMobileProduct(productId, isDraft);
      const realId = String(productId).split('_')[0];
      setProducts((prev) => prev.filter((product) => String(product.id).split('_')[0] !== realId));
      setTotalItems((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('Erro ao excluir:', err);
      Alert.alert(
        isDraft ? 'Não foi possível descartar o rascunho' : 'Não foi possível excluir o produto',
        err instanceof Error ? err.message : 'Atualize a lista e tente novamente.'
      );
    }
  };

  const handleSave = useCallback(
    async (productData: any) => {
      const productId = await saveMobileProduct(productData);
      if (!isProductDraft(productData)) {
        triggerMobileProductMetaCatalogSync(productId);
      }
      await loadProducts(true, currentPage);
      return productId;
    },
    [currentPage, loadProducts]
  );

  const handleAutoSave = useCallback(
    (productData: any) => saveMobileProduct(productData, { returnVersionAcknowledgement: true }),
    []
  );

  return {
    handleToggleCatalog,
    handleDelete,
    handleSave,
    handleAutoSave,
  };
}
