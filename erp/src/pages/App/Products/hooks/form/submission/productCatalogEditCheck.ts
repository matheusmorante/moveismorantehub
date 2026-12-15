import Swal from 'sweetalert2';
import { toast } from 'react-toastify';
import type Product from '@/pages/types/product.type';
import { ensureProductMetaCatalogSync } from '@/pages/utils/productService/catalog/productMetaCatalogSync';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import { shouldValidatePublishedCatalogEdit } from '@/pages/utils/hmlTestData';
import { fetchTechnicalFieldDefinitions } from '../../../services/technicalFieldService';
import {
  buildPublishedCatalogEditConfirmationMessage,
  checkEcomLegibility,
} from '../../../domain/productLegibilityRules';
import { getProductCategoryIds } from '../../../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { PRODUCT_FORM_ERROR_TOAST_OPTIONS } from './productFormValidationRouting';

/**
 * Valida edição em produto publicado no Catálogo Digital e pede confirmação explícita caso
 * alguma exigência fique pendente e exija ocultamento automático.
 */
export async function confirmPublishedCatalogEditIfNeeded(params: {
  validatedData: Record<string, any>;
  formDataStatus?: Product['status'];
  product?: Product | null;
  formData: Partial<Product>;
  setLoading: (loading: boolean) => void;
}): Promise<{ proceed: boolean; ecomLegible: boolean }> {
  let ecomVal = checkEcomLegibility(params.validatedData as any);
  const validatePublished = shouldValidatePublishedCatalogEdit(
    params.formDataStatus,
    params.product,
    params.formData
  );
  if (!validatePublished) {
    return { proceed: true, ecomLegible: ecomVal.isLegible };
  }

  try {
    const [categoryRequirements, groupData] = await Promise.all([
      withTimeout(
        fetchTechnicalFieldDefinitions('product-form', {
          categoryIds: getProductCategoryIds(params.validatedData),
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
    if (!categoryRequirements) throw new Error('Requisitos de categoria indisponíveis.');
    if (!groupData) throw new Error('Grupos de características indisponíveis.');
    ecomVal = checkEcomLegibility(params.validatedData as any, categoryRequirements, {
      characteristicGroups: groupData.groups,
    });
  } catch {
    toast.error(
      'Não foi possível verificar as características obrigatórias da categoria. O produto publicado não foi alterado.',
      PRODUCT_FORM_ERROR_TOAST_OPTIONS
    );
    return { proceed: false, ecomLegible: ecomVal.isLegible };
  }

  if (ecomVal.isLegible) {
    return { proceed: true, ecomLegible: true };
  }

  params.setLoading(false);
  const confirmation = await Swal.fire({
    title: 'Ocultar produto do Catálogo Digital?',
    text: buildPublishedCatalogEditConfirmationMessage(ecomVal),
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Salvar e ocultar',
    cancelButtonText: 'Continuar editando',
    confirmButtonColor: '#d97706',
    cancelButtonColor: '#64748b',
    reverseButtons: true,
  });
  return { proceed: confirmation.isConfirmed, ecomLegible: false };
}

/** Resolve o status alvo no catálogo digital para a submissão corrente. */
export function resolveTargetCatalogStatus(params: {
  actualSaveAsDraft: boolean;
  isCatalogTestProduct: boolean;
  isRegisteredProduct: boolean;
  productStatus?: Product['status'];
  ecomLegible: boolean;
}): 'draft' | 'published' | 'hidden' {
  if (params.actualSaveAsDraft) return 'draft';
  if (
    !params.isCatalogTestProduct &&
    params.isRegisteredProduct &&
    params.productStatus === 'published' &&
    params.ecomLegible
  ) {
    return 'published';
  }
  return 'hidden';
}

/** Dispara a sincronização pós-salvamento com o Catálogo da Meta sem bloquear o fluxo principal. */
export function triggerPostSaveMetaCatalogSync(productId: string | undefined, isCatalogTestProduct: boolean): void {
  if (!productId || isCatalogTestProduct) return;
  void ensureProductMetaCatalogSync(productId).then((syncResult) => {
    if (!syncResult.success) {
      toast.warn(
        `Produto salvo no ERP, mas a Meta não confirmou a sincronização: ${syncResult.error || 'tente novamente.'}`,
        PRODUCT_FORM_ERROR_TOAST_OPTIONS
      );
    } else if (syncResult.count > 0) {
      toast.success('Catálogo Meta sincronizado com os dados do produto.');
    }
  });
}

/** Traduz exceções técnicas de persistência em mensagens claras para o operador. */
export function presentProductSubmitPersistenceError(
  error: unknown,
  setActiveTab: (tab: any) => void,
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
): void {
  const rawMsg = String((error as any)?.message || error || '');
  let friendlyMsg = rawMsg;

  if (rawMsg.includes('null value in column "price"') || rawMsg.includes('violates not-null constraint')) {
    friendlyMsg =
      'Por favor, informe o Preço de Venda do produto na aba "Estoque e Precificação" para concluir o cadastro.';
    setActiveTab('estoque');
    setValidationErrors((prev) => ({ ...prev, unitPrice: true }));
  } else if (
    rawMsg.includes('duplicate key') ||
    rawMsg.includes('unique constraint') ||
    rawMsg.includes('23505')
  ) {
    friendlyMsg =
      'Já existe um produto ou variação cadastrado com este código ou SKU. Um novo código foi sugerido.';
  }

  toast.warn(friendlyMsg, PRODUCT_FORM_ERROR_TOAST_OPTIONS);
  console.error('[useProductFormSubmit] Falha ao salvar produto:', error);
}
