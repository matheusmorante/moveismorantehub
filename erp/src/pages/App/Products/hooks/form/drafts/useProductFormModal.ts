import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useZodForm } from '@/hooks/useZodForm';
import { createProductVariationFormSchema } from '../../../../../../../../shared-utils/productVariationValidation';
import type Person from '@/pages/types/person.type';
import type Product from '@/pages/types/product.type';
import { normalizeProductGalleryImages } from '../../../../../../../../shared-utils/productImageOrdering';
import { readTestArtifactIdentity } from '../../../../../../../../shared-utils/testing/testArtifactPolicy';
import { checkEcomLegibility } from '../../../domain/productLegibilityRules';
import { isExistingRegisteredProduct } from '../../../modals/productFormTabs';
import { INITIAL_PRODUCT_FORM_DATA } from '../../../utils/form/productFormInitialData';
import type { ProductFormTabKey } from '../../../utils/form/productRequirementNavigation';
import { useProductJevClassification } from '../../fiscal/useProductJevClassification';
import { useProductFormAi } from '../ai/useProductFormAi';
import { useProductFormCategorySelection } from '../fields/useProductFormCategorySelection';
import { useProductFormImages } from '../fields/useProductFormImages';
import { useProductFormKeyboardShortcuts } from '../fields/useProductFormKeyboardShortcuts';
import { useProductFormPricing } from '../fields/useProductFormPricing';
import { useProductFormSync } from '../fields/useProductFormSync';
import { useProductFormSubmit } from '../submission/useProductFormSubmit';
import { useProductFormVariationLifecycle } from '../variations/useProductFormVariationLifecycle';
import { useProductFormVariationSave } from '../variations/useProductFormVariationSave';
import { useProductFormVariations } from '../variations/useProductFormVariations';
import { useProductFormActions } from './useProductFormActions';
import { useProductFormDraft } from './useProductFormDraft';
import { useProductFormEffects } from './useProductFormEffects';
import { ensureProductFormVariation, useProductFormLoad } from './useProductFormLoad';
import { useProductFormModalClose } from './useProductFormModalClose';

export interface UseProductFormModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly product?: Product | null;
  readonly initialData?: Partial<Product> | null;
  readonly initialTab?: 'geral' | 'ambientes' | 'estoque' | 'variacoes' | 'ecommerce' | 'fiscal';
  readonly openAddVariationOnOpen?: boolean;
  readonly onSuccess?: (newProduct: Product) => void | boolean | Promise<void | boolean>;
  readonly onDraftSaved?: () => void;
  readonly onSave?: (savedProduct?: Product) => void | Promise<void>;
  readonly isQuickRegister?: boolean;
  readonly isStockistOnly?: boolean;
  readonly canMarkTestArtifact?: boolean;
}

const EMPTY_VARIATION_DEFAULT_VALUES = {
  id: '',
  sku: '',
  name: '',
  stock: 0,
  unitPrice: 0,
  active: true,
  attributes: [],
};

/** Orquestra estado, rascunho, variações, validações RHF+Zod e ciclo de vida do formulário de produto. */
export function useProductFormModal({
  isOpen,
  onClose,
  product,
  initialData,
  initialTab,
  openAddVariationOnOpen,
  onSuccess,
  onDraftSaved,
  onSave,
  isQuickRegister = false,
  isStockistOnly = false,
  canMarkTestArtifact = false,
}: UseProductFormModalProps) {
  const [activeTab, setActiveTab] = useState<ProductFormTabKey>('geral');
  const [activeEcommerceSubTab, setActiveEcommerceSubTab] = useState<
    'vitrine' | 'photos' | 'descriptions' | 'logistics' | 'seo'
  >('vitrine');
  const [loading, setLoading] = useState(false);
  const [saveResult, setSaveResult] = useState<{
    erpLegible: boolean;
    ecomLegible: boolean;
    checksErp: any;
    checksEcom: any;
    product: Product;
  } | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, boolean>>({});
  const [isCategorySearchOpen, setIsCategorySearchOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<Person[]>([]);
  const [availableCategories, setAvailableCategories] = useState<any[]>([]);
  const [isConversionModalOpen, setIsConversionModalOpen] = useState(false);
  const [isDiscardChangesConfirmOpen, setIsDiscardChangesConfirmOpen] = useState(false);
  const creationProductIdRef = useRef<string | null>(null);

  const [formData, setFormData] = useState<Partial<Product>>(() => {
    const initial = { ...INITIAL_PRODUCT_FORM_DATA, ...initialData };
    if (!product?.id && !initial.id) initial.id = crypto.randomUUID();
    if (!product?.id) creationProductIdRef.current = String(initial.id);
    return ensureProductFormVariation(initial);
  });
  const latestFormDataRef = useRef(formData);
  latestFormDataRef.current = formData;
  const isSingleVariation = !formData.hasVariations && (formData.variations || []).length <= 1;
  const variationSchema = useMemo(
    () => createProductVariationFormSchema(formData, isSingleVariation),
    [formData, isSingleVariation]
  );
  const { validateAndRun: validateSavedVariation } = useZodForm(
    variationSchema,
    EMPTY_VARIATION_DEFAULT_VALUES
  );
  const ecomStatus = useMemo(() => checkEcomLegibility(formData), [formData]);
  const isTestArtifact = Boolean(readTestArtifactIdentity(formData));
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasChanged = useRef(false);
  const initialFormDataRef = useRef<string>('');
  const syncedInitialSnapshotRef = useRef<string>('');
  const syncedParentImagesKeyRef = useRef<string | null>(null);
  const isService = formData.itemType === 'service';
  const isComposition =
    formData.itemType === 'composition' || (formData as any).item_type === 'composition';
  const isMultiVariationMode =
    Boolean(formData.hasVariations) || (formData.variations || []).length > 1;
  const isProductCreation = !product?.id;
  const isRegisteredProduct = isExistingRegisteredProduct(product);
  const isDraftProduct =
    !product ||
    Boolean(formData.isDraft) ||
    Boolean((formData as any).is_draft) ||
    formData.status === 'draft';

  const pricing = useProductFormPricing(formData, setFormData);
  const ai = useProductFormAi(formData, setFormData, availableCategories, isQuickRegister, isOpen);
  const { selectedCategoryName, handleCategorySelect } = useProductFormCategorySelection(
    formData,
    availableCategories,
    setFormData
  );
  const jev = useProductJevClassification(
    formData,
    setFormData,
    isOpen,
    selectedCategoryName || formData.category || ''
  );
  const variations = useProductFormVariations(
    formData,
    setFormData,
    isRegisteredProduct,
    Boolean(product?.id)
  );
  const draft = useProductFormDraft(
    formData,
    setFormData,
    isOpen,
    isProductCreation,
    variations.editingVariationId,
    hasChanged,
    initialFormDataRef
  );

  const actions = useProductFormActions({
    activeTab,
    setActiveTab,
    setSaveResult,
    setFormData,
    latestFormDataRef,
    pendingNewVariationIdRef: variations.pendingNewVariationIdRef,
    draftSaveTimerRef,
    hasChanged,
    isDraftProduct,
    isService,
    isComposition,
    isStockistOnly,
    isMultiVariationMode,
    canMarkTestArtifact,
    autoSaveDraft: draft.autoSaveDraft,
  });

  const images = useProductFormImages(formData, setFormData, setLoading, actions.scheduleDraftAutoSave);
  useProductFormSync({ formData, setFormData, isExistingProduct: Boolean(product?.id) });

  useEffect(
    () => () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    },
    []
  );

  useProductFormEffects({
    isOpen,
    isService,
    isMultiVariationMode,
    isStockistOnly,
    isProductCreation,
    activeTab,
    setActiveTab,
    formData,
    setFormData,
    availableCategories,
    setSuppliers,
    setAvailableCategories,
    hasChanged,
    initialFormDataRef,
    syncedInitialSnapshotRef,
    syncedParentImagesKeyRef,
  });

  const prevOpenRef = useRef(false);
  const loadedProductIdRef = useRef<string | null>(null);
  useProductFormLoad({
    isOpen, product, initialData, initialTab, isQuickRegister, openAddVariationOnOpen,
    prevOpenRef, loadedProductIdRef, hasChanged, initialFormDataRef, latestFormDataRef,
    creationProductIdRef, setValidationErrors, setFormData, pricing, setActiveTab, variations,
  });

  const { handleSubmit: submitProduct } = useProductFormSubmit({
    formData,
    categoryName: selectedCategoryName || formData.category || '',
    setFormData, product, isRegisteredProduct, isStockistOnly,
    setValidationErrors, setActiveTab, variations, draft, setLoading, setSaveResult,
    hasChanged, initialFormDataRef, onSuccess, onSave, onClose,
    closeAfterSuccessfulRegistration: !isQuickRegister,
    isTestArtifact,
  });

  const handleSubmit = useCallback(
    async (...args: Parameters<typeof submitProduct>) => {
      const saved = await submitProduct(...args);
      if (saved) {
        syncedParentImagesKeyRef.current = JSON.stringify(
          normalizeProductGalleryImages(latestFormDataRef.current.images)
        );
      }
      return saved;
    },
    [submitProduct]
  );

  const {
    handleCloseWithAutoSave,
    cancelDiscardChanges,
    confirmDiscardChanges,
  } = useProductFormModalClose({
    formData, isProductCreation, isDraftProduct, hasChanged, initialFormDataRef,
    draftSaveTimerRef,
    autoSaveDraft: draft.autoSaveDraft,
    getDraftSnapshotWithoutPendingVariation: actions.getDraftSnapshotWithoutPendingVariation,
    autoSaveStatus: draft.autoSaveStatus,
    onDraftSaved, onClose, setIsDiscardChangesConfirmOpen,
  });

  useProductFormKeyboardShortcuts({
    isOpen, isCategorySearchOpen, isConversionModalOpen, isDiscardChangesConfirmOpen,
    variations, saveResult, setSaveResult, setIsCategorySearchOpen, setIsConversionModalOpen,
    cancelDiscardChanges, handleCloseWithAutoSave, handleSubmit,
  });

  const {
    deletingVariationId,
    handleCloseVariationModal,
    handleDeleteVariation,
  } = useProductFormVariationLifecycle({
    latestFormDataRef, setFormData, isRegisteredProduct, onClose,
    pendingNewVariationIdRef: variations.pendingNewVariationIdRef,
    setEditingVariationId: variations.setEditingVariationId,
    setEditingVariationIssue: variations.setEditingVariationIssue,
  });

  const handleSaveVariation = useProductFormVariationSave({
    validateSavedVariation, latestFormDataRef,
    autoSaveDraft: draft.autoSaveDraft,
    isDraftProduct,
    pendingNewVariationIdRef: variations.pendingNewVariationIdRef,
    setFormData,
    setEditingVariationId: variations.setEditingVariationId,
    setEditingVariationIssue: variations.setEditingVariationIssue,
    draftSaveTimerRef, syncedParentImagesKeyRef, syncedInitialSnapshotRef,
    initialFormDataRef, hasChanged,
  });

  return {
    activeTab, setActiveTab, activeEcommerceSubTab, setActiveEcommerceSubTab,
    loading, saveResult, setSaveResult, validationErrors, setValidationErrors,
    deletingVariationId, handleDeleteVariation,
    isCategorySearchOpen, setIsCategorySearchOpen, suppliers, availableCategories,
    isConversionModalOpen, setIsConversionModalOpen,
    isDiscardChangesConfirmOpen, cancelDiscardChanges, confirmDiscardChanges,
    formData, setFormData, isService, isTestArtifact,
    setIsTestArtifact: actions.setIsTestArtifact,
    canMarkTestArtifact: canMarkTestArtifact && isDraftProduct,
    isProductCreation, isDraftProduct, isRegisteredProduct,
    ecomStatus,
    pricing, ai, jev, variations, draft,
    scheduleDraftAutoSave: actions.scheduleDraftAutoSave,
    images,
    navigateToRequirementField: actions.navigateToRequirementField,
    handleSubmit, handleCloseWithAutoSave, handleCategorySelect,
    handleCloseVariationModal, handleSaveVariation,
    handleReplaceImageGlobal: actions.handleReplaceImageGlobal,
    handleConvertProduct: actions.handleConvertProduct,
    handleNextStep: actions.handleNextStep,
    isLastStep: actions.isLastStep,
    formTabs: actions.formTabs,
  };
}
