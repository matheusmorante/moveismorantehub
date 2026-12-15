import { toast } from 'react-toastify';
import type Product from '@/pages/types/product.type';
import { isTestProduct } from '@/pages/utils/hmlTestData';
import { normalizeProductForSave } from '@/pages/utils/productService/productKindRules';
import { saveProduct } from '@/pages/utils/productService/productService';
import { checkERPLegibility, checkEcomLegibility } from '../../../domain/productLegibilityRules';
import { resolveVariationDimensions } from '../../../domain/variationRegistrationRules';
import { getEnteredProductName } from '../rules/productDraftRules';
import {
  confirmPublishedCatalogEditIfNeeded,
  presentProductSubmitPersistenceError,
  resolveTargetCatalogStatus,
  triggerPostSaveMetaCatalogSync,
} from './productCatalogEditCheck';

interface ExecuteProductSubmissionParams {
  validatedData: Record<string, any>;
  actualSaveAsDraft: boolean;
  isRegisteredProduct: boolean;
  isTestArtifact: boolean;
  product?: Product | null;
  formData: Partial<Product>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  setLoading: (loading: boolean) => void;
  setSaveResult: (result: any) => void;
  setActiveTab: (tab: any) => void;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  hasChanged: React.MutableRefObject<boolean>;
  onSuccess?: (product: Product) => void | boolean | Promise<void | boolean>;
  onSave?: (product?: Product) => void | Promise<void>;
  onClose: () => void;
  closeAfterSuccessfulRegistration: boolean;
}

/**
 * Executa a confirmação de catálogo publicado, normaliza o produto, persiste no servidor
 * e atualiza estado/feedback pós-gravação. Retorna o produto salvo ou `false` se cancelado/falhou.
 */
export async function executeProductFormSubmission({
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
}: ExecuteProductSubmissionParams): Promise<Product | false> {
  const isCatalogTestProduct = isTestProduct(product) || isTestProduct(formData);
  const catalogCheck = await confirmPublishedCatalogEditIfNeeded({
    validatedData,
    formDataStatus: formData.status,
    product,
    formData,
    setLoading,
  });
  if (!catalogCheck.proceed) return false;

  setLoading(true);
  try {
    const enteredName = getEnteredProductName(validatedData as Partial<Product>);
    const targetCatalogStatus = resolveTargetCatalogStatus({
      actualSaveAsDraft,
      isCatalogTestProduct,
      isRegisteredProduct,
      productStatus: product?.status,
      ecomLegible: catalogCheck.ecomLegible,
    });
    const isCompletingDraft = !actualSaveAsDraft && !isRegisteredProduct;

    const normalizedData = normalizeProductForSave(
      {
        ...validatedData,
        variations: actualSaveAsDraft
          ? validatedData.variations
          : validatedData.variations?.map(
              (variation: NonNullable<Product['variations']>[number]) => ({
                ...variation,
                ...resolveVariationDimensions(validatedData as Partial<Product>, variation),
              })
            ),
      } as Partial<Product>,
      {
        isDraft: actualSaveAsDraft,
        isCompletingDraft,
        catalogStatus: targetCatalogStatus,
        name: enteredName,
      }
    );

    const savedId =
      isTestArtifact && !isRegisteredProduct
        ? await saveProduct(normalizedData, false, { isTestArtifact: true })
        : await saveProduct(normalizedData);
    if (savedId && typeof savedId === 'string') normalizedData.id = savedId;

    triggerPostSaveMetaCatalogSync(normalizedData.id, isCatalogTestProduct);
    setFormData((prev) => ({
      ...prev,
      id: normalizedData.id,
      updatedAt: normalizedData.updatedAt,
      isDraft: actualSaveAsDraft,
      active: normalizedData.active,
      status: normalizedData.status,
      variations: normalizedData.variations,
    }));
    hasChanged.current = false;

    if (isCompletingDraft) {
      const erpLeg = checkERPLegibility(normalizedData);
      const ecomLeg = checkEcomLegibility(normalizedData);
      setSaveResult({
        erpLegible: erpLeg.isLegible,
        ecomLegible: ecomLeg.isLegible,
        checksErp: erpLeg.checks,
        checksEcom: ecomLeg.checks,
        product: normalizedData,
      });
      toast.success('Produto cadastrado com sucesso! 🚀');
      if (closeAfterSuccessfulRegistration) onClose();
    } else {
      toast.success('Produto salvo com sucesso!');
      if (onSuccess && (await onSuccess(normalizedData)) === false) return false;
      if (onSave) await onSave(normalizedData);
      onClose();
    }
    return normalizedData;
  } catch (error: unknown) {
    presentProductSubmitPersistenceError(error, setActiveTab, setValidationErrors);
    return false;
  } finally {
    setLoading(false);
  }
}
