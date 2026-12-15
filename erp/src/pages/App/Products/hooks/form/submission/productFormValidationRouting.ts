import type { FieldErrors } from 'react-hook-form';
import { toast } from 'react-toastify';
import type Product from '@/pages/types/product.type';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { PRODUCT_COMPOSITION_PRODUCT_COMPONENTS_REQUIRED_MESSAGE } from '../../../../../../../../shared-utils/productCompositionRequirements';
import { PRODUCT_SUPPLIER_REQUIRED_MESSAGE } from '../../../../../../../../shared-utils/productSupplierRequirement';
import { validateProductFormSubmission } from './productFormValidation';

export const PRODUCT_FORM_ERROR_TOAST_OPTIONS = { autoClose: 8000 } as const;

interface ApplySubmissionValidationErrorsParams {
  submissionData: Partial<Product>;
  validationOptions: { isStockistOnly: boolean; categoryName?: string };
  actualSaveAsDraft: boolean;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setActiveTab: (tab: any) => void;
  variations: any;
}

const resolveSubmissionErrorTab = (
  errors: Record<string, boolean>,
  singleVariationTab?: string
): string | null => {
  if (errors.name || errors.categoryIds || errors.productKind || errors.opportunityId) return 'geral';
  if (errors.unitPrice || errors.mainSupplierId) return 'estoque';
  if (errors.ncm) return 'fiscal';
  if (singleVariationTab) return singleVariationTab;
  if (errors.composicao) return 'composicao';
  if (errors.dimensions || errors.technicalValues) return 'technical';
  if (errors.variations || errors.variationRegistration) return 'variacoes';
  return null;
};

/**
 * Executa a validação de domínio antes do submit, direcionando foco para a aba correta
 * e exibindo o erro mais específico ao operador.
 */
export function reportProductFormSubmissionValidation({
  submissionData,
  validationOptions,
  actualSaveAsDraft,
  setValidationErrors,
  setActiveTab,
  variations,
}: ApplySubmissionValidationErrorsParams): boolean {
  if (actualSaveAsDraft) {
    const draftValidation = validateProductFormSubmission(submissionData, {
      ...validationOptions,
      saveAsDraft: true,
    });
    if (Object.keys(draftValidation.errors).length > 0) {
      setValidationErrors(draftValidation.errors);
      toast.error(
        draftValidation.errorMessage || 'Confira os valores informados para o rascunho.',
        PRODUCT_FORM_ERROR_TOAST_OPTIONS
      );
      return false;
    }
    return true;
  }

  const validationResult = validateProductFormSubmission(submissionData, {
    ...validationOptions,
    saveAsDraft: false,
  });
  const { errors, invalidVariation, singleVariationParentIssue, errorMessage } = validationResult;
  if (Object.keys(errors).length === 0) {
    setValidationErrors({});
    return true;
  }

  setValidationErrors(errors);
  const targetTab = resolveSubmissionErrorTab(errors, singleVariationParentIssue?.tab);
  if (targetTab) setActiveTab(targetTab);

  if (singleVariationParentIssue) {
    if (errors.unitPrice) {
      toast.warn(
        'Por favor, informe o Preço de Venda do produto na aba Estoque e Precificação.',
        PRODUCT_FORM_ERROR_TOAST_OPTIONS
      );
    } else {
      toast.error(singleVariationParentIssue.message, PRODUCT_FORM_ERROR_TOAST_OPTIONS);
    }
  } else if (errors.unitPrice) {
    toast.warn(
      'Por favor, informe o Preço de Venda do produto na aba Estoque e Precificação.',
      PRODUCT_FORM_ERROR_TOAST_OPTIONS
    );
  } else if (errors.productKind) {
    toast.error('Selecione a origem do estoque do produto.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.opportunityId) {
    toast.error('Selecione uma oportunidade.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.ncm) {
    toast.error('Informe um NCM válido com 8 dígitos na aba Tributário / NF.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.dimensions || errors.technicalValues) {
    toast.error('Preencha os campos obrigatórios na aba Características.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if ((errors.variations || errors.variationRegistration) && invalidVariation?.issue) {
    variations.setEditingVariationIssue?.({
      fieldKey: invalidVariation.issue.fieldKey || '',
      message: invalidVariation.issue.message,
    });
    variations.setEditingVariationId(invalidVariation.variation.id);
    toast.error(invalidVariation.issue.message, PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.composicao) {
    toast.error(PRODUCT_COMPOSITION_PRODUCT_COMPONENTS_REQUIRED_MESSAGE, PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.variations) {
    toast.error(errorMessage || 'Adicione pelo menos uma variação ao produto.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else if (errors.mainSupplierId) {
    toast.error(PRODUCT_SUPPLIER_REQUIRED_MESSAGE, PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  } else {
    toast.error(errorMessage || 'Preencha todos os campos obrigatórios.', PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  }

  return false;
}

/**
 * Trata falhas retornadas diretamente pelo resolver Zod durante o envio do formulário.
 */
export function handleZodSubmissionErrors(
  errors: FieldErrors<any>,
  submissionData: Partial<Product>,
  actualSaveAsDraft: boolean,
  reportDomainValidation: () => boolean,
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
  setActiveTab: (tab: any) => void
): void {
  if (errors.variations && submissionData.variations?.length) {
    setValidationErrors({ variations: true });
    setActiveTab('variacoes');
    toast.error(
      Object.values(flattenFormErrors(errors))[0] || 'Confira os dados das variações.',
      PRODUCT_FORM_ERROR_TOAST_OPTIONS
    );
    return;
  }
  if (!actualSaveAsDraft && !reportDomainValidation()) return;
  setValidationErrors(Object.fromEntries(Object.keys(errors).map((key) => [key, true])));
  toast.error(
    Object.values(flattenFormErrors(errors))[0] || 'Confira os campos do produto.',
    PRODUCT_FORM_ERROR_TOAST_OPTIONS
  );
}
