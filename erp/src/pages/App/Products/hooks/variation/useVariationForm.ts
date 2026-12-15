import { useMemo } from 'react';
import { isSingleProductVariationFormMode } from '../../../../../../../shared-utils/productVariationMode';
import type { Product, Variation } from '@/pages/types/product.type';
import { isProductDraft } from '@/pages/utils/productService/drafts/productDraftSnapshot';
import { useVariationPricing } from './useVariationPricing';
import type { VariationFormOperationGuard } from './variationForm.types';
import { useVariationFormSession } from './useVariationFormSession';
import { useVariationFormImages } from './useVariationFormImages';
import { useVariationFormReferences } from './useVariationFormReferences';
import { useVariationFormSync } from './useVariationFormSync';
import { useVariationFormSubmission } from './useVariationFormSubmission';
import { useVariationFormState } from './useVariationFormState';

export interface UseVariationFormOptions {
  isOpen: boolean;
  onClose: () => void;
  parentId?: string;
  parentProduct: Product;
  variation: Variation | null;
  onSuccess?: () => void;
  onSave?: (updatedVariation: Variation) => void | boolean | Promise<void | boolean>;
  initialValidationError?: { fieldKey: string; message: string };
  isStockistOnly?: boolean;
  onReplaceImageGlobal?: (oldUrl: string, newUrl: string) => void | boolean | Promise<void | boolean>;
  operationGuard?: VariationFormOperationGuard;
}

/**
 * Fachada enxuta do formulário de variação de produto: coordena estado, sessão,
 * referências do pai, precificação, sincronização, submissão RHF+Zod e imagens.
 */
export function useVariationForm({
  isOpen,
  onClose,
  parentId,
  parentProduct,
  variation,
  onSuccess,
  onSave,
  initialValidationError,
  isStockistOnly = false,
  onReplaceImageGlobal,
  operationGuard,
}: UseVariationFormOptions) {
  const isDraft = isProductDraft(parentProduct);
  const isSingleVariation = isSingleProductVariationFormMode(
    parentProduct,
    parentProduct.variations?.length || 0,
    !variation
  );

  const {
    formData,
    setFormData,
    activeTab,
    setActiveTab,
    validationErrors,
    setValidationErrors,
    clearValidationError,
    validateAndRun,
    createFieldHandlers,
  } = useVariationFormState({
    parentProduct,
    isSingleVariation,
    initialValidationError,
  });

  const identity = useMemo(
    () =>
      JSON.stringify([
        parentProduct.parentId || parentId || parentProduct.id,
        variation?.id || 'new',
      ]),
    [parentProduct.parentId, parentId, parentProduct.id, variation?.id]
  );

  const {
    session,
    guard,
    loading,
    setLoading,
    error,
    setError,
    blocked,
    updateFormData,
    handleClose,
  } = useVariationFormSession({
    isOpen,
    identity,
    operationGuard,
    onClose,
    setFormData,
  });

  const {
    allParentImages,
    setAllParentImages,
    parentImagesError,
    loadingParentImages,
    retryParentImages,
  } = useVariationFormReferences({
    isOpen,
    parentId,
    parentProduct,
    session,
  });

  const pricing = useVariationPricing({ formData, setFormData: updateFormData, parentProduct });

  useVariationFormSync({
    isOpen,
    isStockistOnly,
    isDraft,
    isSingleVariation,
    identity,
    parentProduct,
    variation,
    allParentImages,
    formData,
    activeTab,
    setFormData,
    setActiveTab,
    setVarDiscountFixed: pricing.setVarDiscountFixed,
    setVarDiscountPercent: pricing.setVarDiscountPercent,
  });

  const { handleChange, updateCost } = createFieldHandlers(updateFormData);

  const { handleSubmit } = useVariationFormSubmission({
    formData,
    parentId,
    parentProduct,
    isSingleVariation,
    isDraft,
    isStockistOnly,
    allParentImages,
    varDiscountPercent: pricing.varDiscountPercent,
    varDiscountFixed: pricing.varDiscountFixed,
    session,
    guard,
    validateAndRun,
    setLoading,
    setError,
    setValidationErrors,
    setActiveTab,
    setFormData,
    onSave,
    onSuccess,
    onClose,
  });

  const imageActions = useVariationFormImages({
    allParentImages,
    formData,
    guard,
    onReplaceImageGlobal,
    parentId,
    parentProduct,
    session,
    setAllParentImages,
    setError,
    setFormData,
    setLoading,
  });

  return {
    handleClose,
    loading,
    error,
    validationErrors,
    clearValidationError,
    blocked,
    parentImagesError,
    loadingParentImages,
    retryParentImages,
    activeTab,
    setActiveTab,
    formData,
    setFormData: updateFormData,
    allParentImages,
    ...pricing,
    handleChange,
    updateCost,
    handleSubmit,
    ...imageActions,
  };
}
