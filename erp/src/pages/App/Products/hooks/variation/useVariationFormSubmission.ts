import type React from 'react';
import type { FieldErrors } from 'react-hook-form';
import { toast } from 'react-toastify';
import { flattenFormErrors } from '@/hooks/useZodForm';
import type { Product, Variation } from '@/pages/types/product.type';
import { saveVariation } from '@/pages/utils/productService/productService';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { prepareFinalVariation } from './variationFormSubmitRules';
import { UNCERTAIN_SAVE_MESSAGE } from './useVariationFormSession';
import type { VariationFormOperationGuard, VariationTabId } from './variationForm.types';

interface UseVariationFormSubmissionParams {
  formData: Variation | null;
  parentId?: string;
  parentProduct: Product;
  isSingleVariation: boolean;
  isDraft: boolean;
  isStockistOnly: boolean;
  allParentImages: string[];
  varDiscountPercent: number | null;
  varDiscountFixed: number | null;
  session: { active: boolean; lock: boolean; completed: boolean; token: symbol };
  guard: { error: string | null; pending: symbol | null } & Partial<VariationFormOperationGuard>;
  validateAndRun: (
    nextValues: {
      variation: Variation;
      discountPercent: number | null;
      discountFixed: number | null;
    },
    onValid: (values: { variation: Variation }) => Promise<void>,
    onInvalid: (errors: FieldErrors<any>) => void
  ) => Promise<unknown>;
  setLoading: (loading: boolean) => void;
  setError: (error: string) => void;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setActiveTab: React.Dispatch<React.SetStateAction<VariationTabId>>;
  setFormData: React.Dispatch<React.SetStateAction<Variation | null>>;
  onSave?: (updatedVariation: Variation) => void | boolean | Promise<void | boolean>;
  onSuccess?: () => void;
  onClose: () => void;
}

const isUncertainNetworkFailure = (failure: unknown): boolean => {
  const reason = failure as { uncertain?: boolean; code?: string; status?: number; message?: string };
  return Boolean(
    reason?.uncertain ||
      reason?.code?.startsWith('08') ||
      (reason?.status ?? 0) >= 500 ||
      /failed to fetch|network|timeout|tempo.*esgot/i.test(reason?.message || '')
  );
};

/**
 * Encapsula a submissão validada por RHF+Zod, proteção de sessão, timeout de 60s
 * e roteamento de erros por aba do modal de variação.
 */
export function useVariationFormSubmission({
  formData,
  parentId,
  parentProduct,
  isSingleVariation,
  isDraft,
  isStockistOnly,
  allParentImages,
  varDiscountPercent,
  varDiscountFixed,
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
}: UseVariationFormSubmissionParams) {
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData || !session.active || session.lock || session.completed || guard.error) return;

    const finalVariation = prepareFinalVariation(
      formData,
      parentProduct,
      isSingleVariation,
      isDraft,
      allParentImages
    );
    session.lock = true;
    setLoading(true);
    setError('');
    let accepting = true;
    const stillCurrent = () => session.active && accepting && !guard.error;

    try {
      await validateAndRun(
        {
          variation: finalVariation,
          discountPercent: varDiscountPercent,
          discountFixed: varDiscountFixed,
        },
        async (values) => {
          if (!stillCurrent()) return;
          setValidationErrors({});
          guard.pending = session.token;
          const result = (await withTimeout(
            Promise.resolve().then(async () => {
              if (!stillCurrent()) return { cancelled: true, value: false };
              const value = onSave
                ? await onSave(values.variation)
                : await saveVariation(
                    parentProduct.parentId || parentId || parentProduct.id || '',
                    values.variation
                  );
              return { cancelled: false, value };
            }),
            60000,
            null,
            'variacao:salvar-formulario'
          )) as { cancelled: boolean; value: unknown } | null;

          if (!result) {
            guard.error = UNCERTAIN_SAVE_MESSAGE;
            throw new Error(UNCERTAIN_SAVE_MESSAGE);
          }
          if (!stillCurrent() || result.cancelled) return;
          if (result.value === false) {
            setError('A variação não foi salva. Confira os dados e tente novamente.');
            return;
          }

          session.completed = true;
          guard.pending = null;
          setFormData(values.variation);
          toast.success('Variação salva com sucesso!');
          try {
            onSuccess?.();
            onClose();
          } catch {
            setError('Variação salva, mas a tela não foi atualizada. Recarregue a página.');
          }
        },
        (errors) => {
          if (!session.active) return;
          const flattened = flattenFormErrors(errors);
          const message = Object.values(flattened)[0] || 'Confira os dados da variação.';
          setValidationErrors(
            Object.fromEntries(
              Object.entries(flattened).map(([fieldKey, fieldMessage]) => [
                fieldKey.replace(/^variation_/, ''),
                fieldMessage,
              ])
            )
          );
          setError(message);
          toast.error(message, { autoClose: 8000 });
          const fields = Object.keys(flattened).map((field) => field.replace(/^variation_/, ''));
          const availableTabs = isStockistOnly
            ? ['identificacao', 'estoque', 'compostos']
            : ['identificacao', 'tecnico', 'estoque', 'compostos'];
          const tab = availableTabs.find((value) => fields.includes(value));
          const hasComboError = fields.some((field) => field.startsWith('comboItems'));
          const hasAttributeError = fields.some((field) => field.startsWith('attributes'));
          setActiveTab(
            (tab ||
              (hasComboError ? 'compostos' : hasAttributeError ? 'identificacao' : 'estoque')) as VariationTabId
          );
        }
      );
    } catch (failure) {
      if (isUncertainNetworkFailure(failure)) {
        guard.error = UNCERTAIN_SAVE_MESSAGE;
      }
      if (session.active) {
        const message = guard.error || 'Erro ao salvar a variação.';
        setError(message);
        toast.error(message, { autoClose: 8000 });
      }
    } finally {
      accepting = false;
      session.lock = false;
      if (guard.pending === session.token) guard.pending = null;
      if (session.active) setLoading(false);
    }
  };

  return { handleSubmit };
}
