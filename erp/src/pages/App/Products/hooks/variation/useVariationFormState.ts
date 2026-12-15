import { useMemo, useState } from 'react';
import { useZodForm } from '@/hooks/useZodForm';
import { createProductVariationSubmissionSchema } from '../../../../../../../shared-utils/productVariationValidation';
import type { Product, Variation } from '@/pages/types/product.type';
import type { VariationTabId } from './variationForm.types';
import { calculateEffectivePurchaseCost } from './variationFormDefaults';

const EMPTY_VARIATION_SUBMISSION_DEFAULTS = {
  id: '',
  sku: '',
  name: '',
  stock: 0,
  unitPrice: 0,
  active: false,
  attributes: [],
};

interface UseVariationFormStateParams {
  parentProduct: Product;
  isSingleVariation: boolean;
  initialValidationError?: { fieldKey: string; message: string };
}

/**
 * Gerencia estado local, esquema Zod memoizado e handlers de campos/custo do formulário de variação.
 */
export function useVariationFormState({
  parentProduct,
  isSingleVariation,
  initialValidationError,
}: UseVariationFormStateParams) {
  const [formData, setFormData] = useState<Variation | null>(null);
  const [activeTab, setActiveTab] = useState<VariationTabId>('identificacao');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>(() =>
    initialValidationError?.fieldKey
      ? { [initialValidationError.fieldKey]: initialValidationError.message }
      : {}
  );

  const schema = useMemo(
    () => createProductVariationSubmissionSchema(parentProduct, isSingleVariation),
    [parentProduct, isSingleVariation]
  );

  const defaultFormValues = useMemo(
    () => ({
      variation: formData ? { ...formData } : EMPTY_VARIATION_SUBMISSION_DEFAULTS,
      discountPercent: null,
      discountFixed: null,
    }),
    [formData]
  );

  const { validateAndRun } = useZodForm(schema, defaultFormValues);

  const clearValidationError = (fieldKey: string) => {
    setValidationErrors((previous) => {
      if (!(fieldKey in previous)) return previous;
      const next = { ...previous };
      delete next[fieldKey];
      return next;
    });
  };

  const createFieldHandlers = (
    updateFormData: (updater: (prev: Variation | null) => Variation | null) => void
  ) => ({
    handleChange: <K extends keyof Variation>(field: K, value: Variation[K]) => {
      clearValidationError(String(field));
      updateFormData((prev) => (prev ? { ...prev, [field]: value } : null));
    },
    updateCost: (fields: Partial<Variation>) => {
      updateFormData((prev) => {
        if (!prev) return null;
        const next = { ...prev, ...fields, syncCostPrice: false };
        next.finalPurchasePrice = calculateEffectivePurchaseCost(
          next.costPrice || 0,
          next.ipiPercent || 0,
          next.freightCost || 0,
          next.freightType || 'fixed',
          next.ipiType || 'percentage'
        );
        return next;
      });
    },
  });

  return {
    formData,
    setFormData,
    activeTab,
    setActiveTab,
    validationErrors,
    setValidationErrors,
    clearValidationError,
    validateAndRun,
    createFieldHandlers,
  };
}
