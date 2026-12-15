import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useZodForm, flattenFormErrors } from '../../../../hooks/useZodForm';
import { savedProductFormSchema } from '../../../../../../shared-utils/productDomainValidation';
import { isNonConventionalProduct } from '../../../../../../shared-utils/productActivationValidation';
import { getProductCatalogMutationFailureNotice } from '../../../../../../shared-utils/productCatalogPermission';
import {
  checkEcomLegibility,
  getProductCategoryIds,
  type CatalogCharacteristicRequirement,
  type EcomLegibilityResult,
} from '../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import {
  applyProductCatalogStatusChange,
  applyProductErpActiveChange,
  applyVariationCatalogStatusChange,
  applyVariationErpActiveChange,
  buildSavedProductSchemaInput,
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariations,
  matchesSaveResultVariation,
  type SaveResultProductLike,
} from '../../../../../../shared-utils/productSaveResultRules';
import { fetchMobileProductTechnicalFields } from '../../services/categories/mobileProductTechnicalService';
import {
  toggleMobileProductActive,
  toggleMobileProductCatalog,
} from '../../services/products/mobileProductStatusMutationService';

interface UseMobileProductSaveResultActionsParams {
  visible: boolean;
  product: SaveResultProductLike | null;
  canPublishToCatalog: boolean;
  onProductChanged?: (product: SaveResultProductLike) => void;
  onClose: () => void;
}

/**
 * Manages category readiness loading and Zod-validated ERP/Catalog mutations after saving on mobile.
 */
export function useMobileProductSaveResultActions({
  visible,
  product,
  canPublishToCatalog,
  onProductChanged,
  onClose,
}: UseMobileProductSaveResultActionsParams) {
  const [currentProduct, setCurrentProduct] = useState<SaveResultProductLike | null>(product);
  const [updatingActionKey, setUpdatingActionKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [catalogReadiness, setCatalogReadiness] = useState<{
    productId: string;
    status: 'checking' | 'ready' | 'error';
    result?: EcomLegibilityResult;
    requirements?: CatalogCharacteristicRequirement[];
  }>({ productId: '', status: 'checking' });

  const actionInFlight = useRef(false);
  const mounted = useRef(true);
  const form = useZodForm(
    savedProductFormSchema,
    buildSavedProductSchemaInput(currentProduct || { id: '', name: '' })
  );

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    setCurrentProduct(product);
    setActionError('');
  }, [product]);

  useEffect(() => {
    if (!visible || !product || !canPublishToCatalog) return;
    let cancelled = false;
    const productId = String(product.id || '');
    setCatalogReadiness({ productId, status: 'checking' });
    void (async () => {
      try {
        const requirements = await withTimeout(
          fetchMobileProductTechnicalFields({
            categoryIds: getProductCategoryIds(product),
            requireCategoryLinks: true,
            includeOptionValues: false,
          }),
          15_000,
          null,
          'produto:verificar-requisitos-do-catalogo'
        );
        if (!requirements) throw new Error('Requisitos de categoria indisponíveis.');
        const normalizedRequirements: CatalogCharacteristicRequirement[] = requirements.map((field) => ({
          ...field,
          data_type: field.data_type ?? undefined,
        }));
        const result = checkEcomLegibility(product, normalizedRequirements);
        if (!cancelled && mounted.current) {
          setCatalogReadiness({ productId, status: 'ready', result, requirements: normalizedRequirements });
        }
      } catch {
        if (!cancelled && mounted.current) {
          setCatalogReadiness({ productId, status: 'error' });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [visible, product, canPublishToCatalog]);

  const usableVariations = getSaveResultVariations(currentProduct);
  const isNonConventional = isNonConventionalProduct(currentProduct ?? undefined);
  const isERPActive = !isNonConventional && currentProduct?.active !== false;
  const isCatalogPublished = currentProduct?.status === 'published';
  const currentCatalogReadiness =
    catalogReadiness.productId === String(currentProduct?.id || '')
      ? catalogReadiness
      : { productId: String(currentProduct?.id || ''), status: 'checking' as const };
  const catalogCheck =
    currentCatalogReadiness.status === 'ready' ? currentCatalogReadiness.result : undefined;
  const canPublishNow = Boolean(catalogCheck?.isLegible);
  const isBusy = Boolean(updatingActionKey);

  const runValidatedMutation = async (
    actionKey: string,
    optimisticProduct: SaveResultProductLike,
    mutation: () => Promise<void>,
    onError: (err: unknown) => string
  ) => {
    if (!currentProduct?.id || actionInFlight.current) return;
    actionInFlight.current = true;
    setUpdatingActionKey(actionKey);
    setActionError('');
    try {
      await form.validateAndRun(
        buildSavedProductSchemaInput(optimisticProduct),
        async () => {
          await mutation();
          if (!mounted.current) return;
          setCurrentProduct(optimisticProduct);
          onProductChanged?.(optimisticProduct);
        },
        (errors) => {
          const message = Object.values(flattenFormErrors(errors))[0] || 'Confira os dados do produto.';
          setActionError(message);
        }
      );
    } catch (err) {
      if (mounted.current) setActionError(onError(err));
    } finally {
      actionInFlight.current = false;
      if (mounted.current) setUpdatingActionKey(null);
    }
  };

  const handleToggleSimpleErp = async () => {
    if (!currentProduct?.id || isNonConventional) return;
    const nextActive = !isERPActive;
    await runValidatedMutation(
      'erp',
      applyProductErpActiveChange(currentProduct, nextActive),
      async () => {
        const persisted = await toggleMobileProductActive(String(currentProduct.id), isERPActive, false);
        if (persisted !== nextActive) throw new Error('O estado no ERP não pôde ser confirmado.');
      },
      (err) => (err instanceof Error ? err.message : 'Erro ao atualizar o status no ERP.')
    );
  };

  const handleToggleSimpleCatalog = async () => {
    if (!currentProduct?.id || !canPublishToCatalog) return;
    if (!isCatalogPublished && !canPublishNow) {
      Alert.alert(
        'Requisitos pendentes',
        'Complete todos os requisitos obrigatórios antes de publicar no Catálogo Digital.'
      );
      return;
    }
    const nextStatus = isCatalogPublished ? 'hidden' : 'published';
    await runValidatedMutation(
      'catalog',
      applyProductCatalogStatusChange(currentProduct, nextStatus),
      async () => {
        await toggleMobileProductCatalog(
          String(currentProduct.id),
          isCatalogPublished ? 'published' : 'hidden',
          false,
          undefined,
          true
        );
      },
      (err) => getProductCatalogMutationFailureNotice(err).message
    );
  };

  const handleToggleVariationErp = async (variationKey: string, currentActive: boolean) => {
    if (!currentProduct?.id || isNonConventional) return;
    const targetVariation = usableVariations.find((v, idx) => matchesSaveResultVariation(v, variationKey, idx));
    if (!targetVariation?.id) return;
    await runValidatedMutation(
      `erp:${variationKey}`,
      applyVariationErpActiveChange(currentProduct, variationKey, !currentActive),
      async () => {
        await toggleMobileProductActive(
          String(currentProduct.id),
          currentActive,
          !targetVariation.isVirtual,
          String(targetVariation.id),
          Boolean(targetVariation.isVirtual)
        );
      },
      (err) => (err instanceof Error ? err.message : 'Erro ao atualizar variação no ERP.')
    );
  };

  const handleToggleVariationCatalog = async (variationKey: string, currentPublished: boolean) => {
    if (!currentProduct?.id || !canPublishToCatalog) return;
    const targetVariation = usableVariations.find((v, idx) => matchesSaveResultVariation(v, variationKey, idx));
    if (!targetVariation?.id) return;
    const nextStatus = currentPublished ? 'hidden' : 'published';
    if (nextStatus === 'published') {
      if (currentCatalogReadiness.status !== 'ready') {
        Alert.alert('Aguarde', 'Verificando os requisitos da categoria para publicação.');
        return;
      }
      const readiness = evaluateSaveResultVariationCatalogReadiness(
        currentProduct,
        targetVariation,
        currentCatalogReadiness.requirements || [],
        { categoryRequirementsVerified: true }
      );
      if (!readiness.isValid) {
        Alert.alert(
          'Pendências no Catálogo',
          readiness.errorMessage || 'Complete os requisitos desta variação antes de publicar.'
        );
        return;
      }
    }
    await runValidatedMutation(
      `catalog:${variationKey}`,
      applyVariationCatalogStatusChange(currentProduct, variationKey, nextStatus),
      async () => {
        await toggleMobileProductCatalog(
          String(currentProduct.id),
          currentPublished ? 'published' : 'hidden',
          !targetVariation.isVirtual,
          targetVariation.isVirtual ? undefined : String(targetVariation.id),
          true
        );
      },
      (err) => getProductCatalogMutationFailureNotice(err).message
    );
  };

  const handleFinish = async () => {
    if (isBusy) return;
    if (!currentProduct?.id) {
      onClose();
      return;
    }
    await form.validateAndRun(
      buildSavedProductSchemaInput(currentProduct),
      async () => { onClose(); },
      (errors) => {
        setActionError(Object.values(flattenFormErrors(errors))[0] || 'Confira os dados salvos.');
      }
    );
  };

  return {
    currentProduct,
    usableVariations,
    isNonConventional,
    isERPActive,
    isCatalogPublished,
    currentCatalogReadiness,
    catalogCheck,
    updatingActionKey,
    actionError,
    isBusy,
    handleToggleSimpleErp,
    handleToggleSimpleCatalog,
    handleToggleVariationErp,
    handleToggleVariationCatalog,
    handleFinish,
  };
}
