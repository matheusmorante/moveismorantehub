import { useCallback, useMemo, useRef } from 'react';
import type Product from '@/pages/types/product.type';
import { useZodForm } from '@/hooks/useZodForm';
import type { useProductFormDraft } from '../drafts/useProductFormDraft';
import { createProductFormSchema } from './productFormValidation';
import {
  handleZodSubmissionErrors,
  reportProductFormSubmissionValidation,
} from './productFormValidationRouting';
import { executeProductFormSubmission } from './productSubmissionExecutor';

interface SubmitProps {
  formData: Partial<Product>;
  categoryName?: string;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  product?: Product | null;
  isRegisteredProduct: boolean;
  isStockistOnly?: boolean;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setActiveTab: (tab: any) => void;
  variations: any;
  draft: Partial<Pick<ReturnType<typeof useProductFormDraft>, 'beginManualSave' | 'endManualSave'>>;
  setLoading: (loading: boolean) => void;
  setSaveResult: (result: any) => void;
  hasChanged: React.MutableRefObject<boolean>;
  initialFormDataRef?: React.MutableRefObject<string>;
  onSuccess?: (product: Product) => void | boolean | Promise<void | boolean>;
  onSave?: (product?: Product) => void | Promise<void>;
  onClose: () => void;
  closeAfterSuccessfulRegistration?: boolean;
  isTestArtifact?: boolean;
}

/**
 * Orquestra o envio manual do formulário de produto (rascunho ou cadastro concluído),
 * reutilizando schemas Zod memoizados para evitar realocações a cada digitação.
 */
export const useProductFormSubmit = ({
  formData,
  categoryName,
  setFormData,
  product,
  isRegisteredProduct,
  isStockistOnly = false,
  setValidationErrors,
  setActiveTab,
  variations,
  draft,
  setLoading,
  setSaveResult,
  hasChanged,
  onSuccess,
  onSave,
  onClose,
  closeAfterSuccessfulRegistration = false,
  isTestArtifact = false,
}: SubmitProps) => {
  const finalSchema = useMemo(
    () => createProductFormSchema({ isStockistOnly, categoryName, saveAsDraft: false }),
    [isStockistOnly, categoryName]
  );
  const draftSchema = useMemo(
    () => createProductFormSchema({ isStockistOnly, categoryName, saveAsDraft: true }),
    [isStockistOnly, categoryName]
  );
  const { validateAndRun: validateFinalProduct } = useZodForm(finalSchema, formData);
  const { validateAndRun: validateDraftProduct } = useZodForm(draftSchema, formData);
  const submissionInFlight = useRef(false);

  const handleSubmit = useCallback(
    async (_showResult = true, saveAsDraft = false): Promise<boolean> => {
      const actualSaveAsDraft = isRegisteredProduct ? false : saveAsDraft;
      if (submissionInFlight.current) return false;
      submissionInFlight.current = true;
      let savedProduct: Product | undefined;
      setLoading(true);
      try {
        const draftIdentity = await draft.beginManualSave?.();
        const submissionData = {
          ...formData,
          id: draftIdentity?.id || formData.id,
          updatedAt: draftIdentity?.updatedAt || formData.updatedAt,
        };
        const reportValidation = () =>
          reportProductFormSubmissionValidation({
            submissionData,
            validationOptions: { isStockistOnly, categoryName },
            actualSaveAsDraft,
            setValidationErrors,
            setActiveTab,
            variations,
          });

        if (!reportValidation()) return false;

        const validate = actualSaveAsDraft ? validateDraftProduct : validateFinalProduct;
        return await validate(
          submissionData,
          async (validatedData) => {
            const result = await executeProductFormSubmission({
              validatedData,
              actualSaveAsDraft,
              isRegisteredProduct,
              isTestArtifact,
              product,
              formData,
              setFormData,
              setLoading,
              setSaveResult,
              setActiveTab,
              setValidationErrors,
              hasChanged,
              onSuccess,
              onSave,
              onClose,
              closeAfterSuccessfulRegistration,
            });
            if (!result) return false;
            savedProduct = result;
            return true;
          },
          (errors) =>
            handleZodSubmissionErrors(
              errors,
              submissionData,
              actualSaveAsDraft,
              reportValidation,
              setValidationErrors,
              setActiveTab
            )
        );
      } finally {
        draft.endManualSave?.(savedProduct);
        setLoading(false);
        submissionInFlight.current = false;
      }
    },
    [
      formData,
      validateDraftProduct,
      validateFinalProduct,
      setFormData,
      draft,
      variations,
      isRegisteredProduct,
      isStockistOnly,
      categoryName,
      product,
      setValidationErrors,
      setActiveTab,
      setLoading,
      setSaveResult,
      hasChanged,
      onSuccess,
      onSave,
      onClose,
      closeAfterSuccessfulRegistration,
      isTestArtifact,
    ]
  );

  return { handleSubmit };
};
