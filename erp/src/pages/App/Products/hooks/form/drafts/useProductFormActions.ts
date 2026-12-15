import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import type Product from '@/pages/types/product.type';
import { setTestArtifactMode } from '../../../../../../../../shared-utils/testing/testArtifactContext';
import { replaceProductImageGlobally } from '../../../components/tabs/images/productImageOrdering';
import { getProductFormTabs } from '../../../modals/productFormTabs';
import { getProductDraftSnapshotWithoutPendingVariation } from '../../../utils/form/productDraftSnapshot';
import {
  type ProductFormTabKey,
  scrollToRequirementField,
} from '../../../utils/form/productRequirementNavigation';
import { PRODUCT_FORM_ERROR_TOAST_OPTIONS } from '../variations/useProductFormVariationSave';

interface UseProductFormActionsParams {
  activeTab: ProductFormTabKey;
  setActiveTab: Dispatch<SetStateAction<ProductFormTabKey>>;
  setSaveResult: Dispatch<SetStateAction<any>>;
  setFormData: Dispatch<SetStateAction<Partial<Product>>>;
  latestFormDataRef: MutableRefObject<Partial<Product>>;
  pendingNewVariationIdRef: MutableRefObject<string | null>;
  draftSaveTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  hasChanged: MutableRefObject<boolean>;
  isDraftProduct: boolean;
  isService: boolean;
  isComposition: boolean;
  isStockistOnly: boolean;
  isMultiVariationMode: boolean;
  canMarkTestArtifact: boolean;
  autoSaveDraft: (snapshot: Partial<Product>) => Promise<boolean>;
}

/** Agrupa ações auxiliares do modal de produto (rascunho agendado, imagem global, conversão, modo teste e etapas). */
export function useProductFormActions({
  activeTab,
  setActiveTab,
  setSaveResult,
  setFormData,
  latestFormDataRef,
  pendingNewVariationIdRef,
  draftSaveTimerRef,
  hasChanged,
  isDraftProduct,
  isService,
  isComposition,
  isStockistOnly,
  isMultiVariationMode,
  canMarkTestArtifact,
  autoSaveDraft,
}: UseProductFormActionsParams) {
  const getDraftSnapshotWithoutPendingVariation = useCallback(
    () =>
      getProductDraftSnapshotWithoutPendingVariation(
        latestFormDataRef.current,
        pendingNewVariationIdRef.current
      ),
    [latestFormDataRef, pendingNewVariationIdRef]
  );

  const scheduleDraftAutoSave = useCallback(() => {
    if (!isDraftProduct) return;
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(() => {
      draftSaveTimerRef.current = null;
      autoSaveDraft(getDraftSnapshotWithoutPendingVariation());
    }, 500);
  }, [autoSaveDraft, draftSaveTimerRef, getDraftSnapshotWithoutPendingVariation, isDraftProduct]);

  const navigateToRequirementField = useCallback(
    (fieldKey: string) => {
      scrollToRequirementField(fieldKey, setActiveTab, () => setSaveResult(null));
    },
    [setActiveTab, setSaveResult]
  );

  const handleReplaceImageGlobal = useCallback(
    async (oldUrl: string, newUrl: string) => {
      const current = latestFormDataRef.current;
      const next = replaceProductImageGlobally(current, oldUrl, newUrl);
      const available = [
        ...(current.images || []),
        ...(current.variations || []).flatMap((item) => item.images || []),
      ];
      if (!available.includes(oldUrl) && !available.includes(newUrl)) {
        throw Object.assign(new Error('A foto de origem mudou. Reabra o recorte.'), {
          knownFailure: true,
        });
      }
      latestFormDataRef.current = next;
      setFormData(next);
      if (isDraftProduct) {
        if (draftSaveTimerRef.current) {
          clearTimeout(draftSaveTimerRef.current);
          draftSaveTimerRef.current = null;
        }
        if (!(await autoSaveDraft(next))) {
          throw Object.assign(
            new Error(
              'O produto mantém a foto alterada, mas o rascunho não foi confirmado. Confira antes de repetir.'
            ),
            { uncertain: true }
          );
        }
      }
      return true;
    },
    [autoSaveDraft, draftSaveTimerRef, isDraftProduct, latestFormDataRef, setFormData]
  );

  const handleConvertProduct = useCallback(
    (updated: Partial<Product>) => {
      setFormData(updated);
      setActiveTab('variacoes');
      toast.success('Produto convertido! O código e estoque agora estão na primeira variação.');
    },
    [setFormData, setActiveTab]
  );

  const setIsTestArtifact = (enabled: boolean) => {
    if (!canMarkTestArtifact || !isDraftProduct) return;
    try {
      const next = setTestArtifactMode(latestFormDataRef.current, 'technicalSpecs', enabled);
      latestFormDataRef.current = next;
      setFormData(next);
      hasChanged.current = true;
      scheduleDraftAutoSave();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível alterar o modo de teste.',
        PRODUCT_FORM_ERROR_TOAST_OPTIONS
      );
    }
  };

  const formTabs = getProductFormTabs(
    isService,
    isComposition,
    isStockistOnly,
    isMultiVariationMode
  );
  const currentTabIndex = formTabs.findIndex((t) => t.id === activeTab);
  const isLastStep = currentTabIndex === formTabs.length - 1;
  const handleNextStep = useCallback(() => {
    if (formTabs[currentTabIndex + 1]) setActiveTab(formTabs[currentTabIndex + 1].id);
  }, [currentTabIndex, formTabs, setActiveTab]);

  return {
    getDraftSnapshotWithoutPendingVariation,
    scheduleDraftAutoSave,
    navigateToRequirementField,
    handleReplaceImageGlobal,
    handleConvertProduct,
    setIsTestArtifact,
    formTabs,
    isLastStep,
    handleNextStep,
  };
}
