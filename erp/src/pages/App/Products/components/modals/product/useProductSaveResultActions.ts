import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { toast } from 'react-toastify';
import { saveProduct } from '@/pages/utils/productService/productService';
import { isNonConventionalProduct } from '@/pages/utils/productService/productKindRules';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { savedProductFormSchema } from '../../../../../../../../shared-utils/productDomainValidation';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import {
  applyProductCatalogStatusChange,
  applyProductErpActiveChange,
  applyVariationCatalogStatusChange,
  applyVariationErpActiveChange,
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariations,
  matchesSaveResultVariation,
} from '../../../../../../../../shared-utils/productSaveResultRules';
import type Product from '../../../../../types/product.type';
import type { ProductSaveResult } from './ProductSaveResultModal';
import { useProductSaveResultCatalogReadiness } from './useProductSaveResultCatalogReadiness';

interface UseProductSaveResultActionsParams {
  readonly saveResult: ProductSaveResult | null;
  readonly canPublishToCatalog: boolean;
  readonly onCloseModal: () => void;
  readonly onSuccess?: (newProduct: Product) => void | boolean | Promise<void | boolean>;
  readonly onCloseForm: () => void;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
}

/**
 * Manages post-save channel readiness checks, per-variation or global toggles, and finish action.
 */
export function useProductSaveResultActions({
  saveResult,
  canPublishToCatalog,
  onCloseModal,
  onSuccess,
  onCloseForm,
  setFormData,
}: UseProductSaveResultActionsParams) {
  const [currentProduct, setCurrentProduct] = useState<Product | null>(saveResult?.product ?? null);
  const [updatingActionKey, setUpdatingActionKey] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState('');
  const [channelUncertain, setChannelUncertain] = useState(false);

  const uncertainProducts = useRef(new Set<string>());
  const finishInFlight = useRef(false);
  const active = useRef(true);
  const currentResult = useRef(saveResult);
  currentResult.current = saveResult;

  const finishForm = useZodForm(savedProductFormSchema, { ...currentProduct, id: currentProduct?.id || '' });

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (saveResult?.product) {
      setCurrentProduct(saveResult.product);
      setChannelUncertain(uncertainProducts.current.has(saveResult.product.id || ''));
      setFinishError('');
    }
  }, [saveResult]);

  const currentCatalogReadiness = useProductSaveResultCatalogReadiness(
    saveResult?.product,
    currentProduct?.id || '',
    canPublishToCatalog
  );

  useEffect(() => {
    if (!saveResult) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !finishInFlight.current) onCloseModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [saveResult, onCloseModal]);

  const usableVariations = currentProduct ? getSaveResultVariations(currentProduct) : [];
  const isNonConventional = currentProduct ? isNonConventionalProduct(currentProduct) : false;
  const catalogCheck = currentCatalogReadiness.status === 'ready' ? currentCatalogReadiness.result : undefined;

  const persistChannelChange = async ({
    actionKey,
    timeoutContext,
    unconfirmedMessage,
    channelLabel,
    updatedData,
    successMessage,
  }: {
    actionKey: string;
    timeoutContext: string;
    unconfirmedMessage: string;
    channelLabel: string;
    updatedData: Product;
    successMessage: string;
  }) => {
    if (!currentProduct) return;
    finishInFlight.current = true;
    setFinishError('');
    setUpdatingActionKey(actionKey);
    const submitted = saveResult;
    try {
      await finishForm.validateAndRun({ ...updatedData, id: updatedData.id || '' }, async (values) => {
        if (!active.current || currentResult.current !== submitted) return;
        const savedId = await withTimeout(saveProduct(values as Product), 20000, null, timeoutContext);
        if (!savedId || savedId !== currentProduct.id) uncertainProducts.current.add(currentProduct.id || '');
        if (!active.current || currentResult.current !== submitted) return;
        if (!savedId || savedId !== currentProduct.id) {
          setChannelUncertain(true);
          throw new Error(unconfirmedMessage);
        }
        const savedProduct = values as Product;
        setCurrentProduct(savedProduct);
        setFormData((prev) => ({
          ...prev,
          active: savedProduct.active,
          status: savedProduct.status,
          variations: savedProduct.variations,
        }));
        toast.success(successMessage);
      }, (errors) => setFinishError(Object.values(flattenFormErrors(errors))[0] || 'Confira o produto.'));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro desconhecido';
      uncertainProducts.current.add(currentProduct.id || '');
      if (active.current && currentResult.current === submitted) {
        setChannelUncertain(true);
        setFinishError(`Erro ao atualizar ${channelLabel}: ${message}`);
        toast.error(`Erro ao atualizar ${channelLabel}: ${message}`);
      }
    } finally {
      finishInFlight.current = false;
      if (active.current) setUpdatingActionKey(null);
    }
  };

  const handleToggleErp = async () => {
    if (!currentProduct || finishInFlight.current || channelUncertain || isNonConventional) return;
    const newActive = !(!isNonConventional && currentProduct.active !== false);
    if (newActive && isNonConventionalProduct(currentProduct)) {
      toast.warning('Produtos de origem diferente de Convencional não podem ser ativados no ERP.');
      return;
    }
    await persistChannelChange({
      actionKey: 'erp',
      timeoutContext: 'produto:alterar-ativacao-erp',
      unconfirmedMessage: 'A alteração do ERP não foi confirmada. Confira o cadastro antes de repetir.',
      channelLabel: 'ERP',
      updatedData: applyProductErpActiveChange(currentProduct, newActive),
      successMessage: newActive ? 'Produto ativado no ERP!' : 'Produto desativado no ERP!',
    });
  };

  const handleToggleCatalog = async () => {
    if (!currentProduct || finishInFlight.current || channelUncertain || !canPublishToCatalog) return;
    const isPublished = currentProduct.status === 'published';
    const newStatus: 'hidden' | 'published' = isPublished ? 'hidden' : 'published';
    if (newStatus === 'published' && !catalogCheck?.isLegible) {
      toast.warning(
        currentCatalogReadiness.status === 'error'
          ? 'Não foi possível verificar as características obrigatórias da categoria.'
          : currentCatalogReadiness.status === 'checking'
            ? 'Aguarde a verificação dos requisitos do Catálogo Digital.'
            : 'Complete todos os requisitos pendentes antes de publicar no Catálogo.'
      );
      return;
    }
    await persistChannelChange({
      actionKey: 'catalog',
      timeoutContext: 'produto:alterar-publicacao-catalogo',
      unconfirmedMessage: 'A publicação não foi confirmada. Confira o cadastro antes de repetir.',
      channelLabel: 'Catálogo',
      updatedData: applyProductCatalogStatusChange(currentProduct, newStatus),
      successMessage: newStatus === 'published' ? 'Produto publicado no Catálogo Digital! 🛍️' : 'Produto ocultado do Catálogo Digital!',
    });
  };

  const handleToggleVariationErp = async (variationKey: string, currentActive: boolean) => {
    if (!currentProduct || finishInFlight.current || channelUncertain || isNonConventional) return;
    const nextActive = !currentActive;
    await persistChannelChange({
      actionKey: `erp:${variationKey}`,
      timeoutContext: 'produto:alterar-ativacao-erp',
      unconfirmedMessage: 'A alteração do ERP não foi confirmada. Confira o cadastro antes de repetir.',
      channelLabel: 'ERP',
      updatedData: applyVariationErpActiveChange(currentProduct, variationKey, nextActive),
      successMessage: nextActive ? 'Variação ativada no ERP com sucesso!' : 'Variação desativada no ERP!',
    });
  };

  const handleToggleVariationCatalog = async (variationKey: string, currentPublished: boolean) => {
    if (!currentProduct || finishInFlight.current || channelUncertain || !canPublishToCatalog) return;
    const nextStatus: 'hidden' | 'published' = currentPublished ? 'hidden' : 'published';
    if (nextStatus === 'published') {
      if (currentCatalogReadiness.status !== 'ready') {
        toast.warning(
          currentCatalogReadiness.status === 'error'
            ? 'Não foi possível verificar as características obrigatórias da categoria.'
            : 'Aguarde a verificação dos requisitos do Catálogo Digital.'
        );
        return;
      }
      const targetVariation = usableVariations.find((v, idx) => matchesSaveResultVariation(v, variationKey, idx));
      if (targetVariation) {
        const readiness = evaluateSaveResultVariationCatalogReadiness(
          currentProduct,
          targetVariation,
          currentCatalogReadiness.requirements || [],
          { characteristicGroups: currentCatalogReadiness.characteristicGroups || [], categoryRequirementsVerified: true }
        );
        if (!readiness.isValid) {
          toast.warning(readiness.errorMessage || 'Complete todos os requisitos pendentes desta variação antes de publicar no Catálogo.');
          return;
        }
      }
    }
    await persistChannelChange({
      actionKey: `catalog:${variationKey}`,
      timeoutContext: 'produto:alterar-publicacao-catalogo',
      unconfirmedMessage: 'A publicação não foi confirmada. Confira o cadastro antes de repetir.',
      channelLabel: 'Catálogo',
      updatedData: applyVariationCatalogStatusChange(currentProduct, variationKey, nextStatus),
      successMessage: nextStatus === 'published' ? 'Variação publicada no Catálogo Digital! 🛍️' : 'Variação ocultada do Catálogo Digital!',
    });
  };

  const handleFinish = async () => {
    const updating = Boolean(updatingActionKey);
    if (!currentProduct || finishInFlight.current || channelUncertain || updating) return;
    finishInFlight.current = true;
    setFinishing(true);
    setFinishError('');
    const submitted = saveResult;
    try {
      await finishForm.validateAndRun({ ...currentProduct, id: currentProduct.id || '' }, async (values) => {
        if (!active.current || currentResult.current !== submitted) return;
        const completed = await withTimeout(
          Promise.resolve(onSuccess?.(values as Product)).then((result) => result !== false),
          90000,
          false,
          'produto:concluir-cadastro-salvo'
        );
        if (!active.current || currentResult.current !== submitted) return;
        if (!completed) throw new Error('Produto salvo. Não foi possível concluir a etapa seguinte. Confira os vínculos informados antes de continuar.');
        onCloseModal();
        onCloseForm();
      }, (errors) => setFinishError(Object.values(flattenFormErrors(errors))[0] || 'Confira o cadastro salvo.'));
    } catch (error) {
      if (active.current && currentResult.current === submitted) {
        setFinishError(error instanceof Error ? error.message : 'Não foi possível concluir a etapa seguinte.');
      }
    } finally {
      finishInFlight.current = false;
      if (active.current) setFinishing(false);
    }
  };

  return {
    currentProduct,
    usableVariations,
    isNonConventional,
    currentCatalogReadiness,
    catalogCheck,
    updatingActionKey,
    finishing,
    finishError,
    channelUncertain,
    handleToggleErp,
    handleToggleCatalog,
    handleToggleVariationErp,
    handleToggleVariationCatalog,
    handleFinish,
  };
}
