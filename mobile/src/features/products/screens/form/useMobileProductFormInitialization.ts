import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { MobileProductDraftSaveEntry } from '../../domain/mobileProductDraftSaveQueue';
import {
  applyInitialMobileProductCode,
  hydrateExistingMobileProductFormData,
} from '../../domain/mobileProductFormHydration';
import { resolveMobileProductFinalPurchasePrice } from '../../domain/productPurchasePrice';
import { syncMobileVariationsWithParent } from '../../domain/productVariationParentSync';
import { getNextSequentialProductCode } from '../../services/products/mobileProductCodeService';
import { fetchMobileProductFiscalDefaults } from '../../services/mobileProductFiscalService';
import { INITIAL_FORM } from '../productFormInitialState';
import type { TabId } from '../productFormTabs';
import { createMobileProductOperationUuid } from './mobileDraftAutoSaveHelpers';

interface UseMobileProductFormInitializationParams {
  visible: boolean;
  product?: any | null;
  initialData?: Record<string, any>;
  setActiveTab: (tab: TabId) => void;
  resetFieldValidationErrors: () => void;
  setChannelsModalOpen: (open: boolean) => void;
  setAutoSaveStatus: (status: 'idle' | 'saving' | 'saved' | 'error') => void;
  setAutoSaveError: (error: string) => void;
}

/**
 * Owns form state, save/autosave revision refs, hydration on open, and defaults fetching.
 */
export function useMobileProductFormInitialization({
  visible,
  product,
  initialData,
  setActiveTab,
  resetFieldValidationErrors,
  setChannelsModalOpen,
  setAutoSaveStatus,
  setAutoSaveError,
}: UseMobileProductFormInitializationParams) {
  const [formData, setFormDataRaw] = useState<any>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const dirtyRef = useRef(false);
  const saveOperationIdRef = useRef<string | null>(null);
  const saveRequestedAtRef = useRef<string | null>(null);
  const clientProductIdRef = useRef<string | null>(null);
  const clientProductCodeRef = useRef<string | null>(null);
  const serverProductIdRef = useRef<string | null>(null);
  const serverProductVersionRef = useRef<string | null>(null);
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const formRevisionRef = useRef(0);
  const persistedRevisionRef = useRef(0);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSavePausedRef = useRef(false);
  const autoSaveRunnerRef = useRef<(entry: MobileProductDraftSaveEntry<any>) => Promise<boolean>>(
    async () => false
  );
  const autoSaveQueueRef: MutableRefObject<any> = useRef(null);
  const unconfirmedAutoSaveRef = useRef<{
    entry: MobileProductDraftSaveEntry<any>;
    payload: any;
  } | null>(null);

  useEffect(() => {
    setChannelsModalOpen(false);
    resetFieldValidationErrors();
  }, [visible, product?.id, resetFieldValidationErrors, setChannelsModalOpen]);

  const setFormData = useCallback((fn: any) => {
    dirtyRef.current = true;
    saveOperationIdRef.current = null;
    saveRequestedAtRef.current = null;
    formRevisionRef.current += 1;
    setAutoSaveStatus('idle');
    setAutoSaveError('');
    setFormDataRaw((prev: any) => {
      const next = typeof fn === 'function' ? fn(prev) : { ...prev, ...fn };
      const variations = syncMobileVariationsWithParent(next.variations, next, prev);
      return variations === next.variations ? next : { ...next, variations };
    });
  }, []);

  const handleCategoryNamesResolved = useCallback((resolvedIds: string[], names: string[]) => {
    setFormDataRaw((previous: any) => {
      const previousIds: string[] =
        Array.isArray(previous.categoryIds) && previous.categoryIds.length > 0
          ? previous.categoryIds
          : previous.categoryId
            ? [previous.categoryId]
            : [];
      if (previousIds.join('|') !== resolvedIds.join('|')) return previous;
      const previousNames = Array.isArray(previous.categoryNames) ? previous.categoryNames : [];
      if (previousNames.join('|') === names.join('|')) return previous;
      return { ...previous, categoryNames: names };
    });
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = null;
    autoSaveQueueRef.current?.clearQueued?.();
    unconfirmedAutoSaveRef.current = null;
    formRevisionRef.current = 0;
    persistedRevisionRef.current = 0;
    autoSavePausedRef.current = false;
    setAutoSaveStatus('idle');
    setAutoSaveError('');
    saveOperationIdRef.current = null;
    saveRequestedAtRef.current = null;
    clientProductIdRef.current = product?.id ? null : createMobileProductOperationUuid();
    serverProductIdRef.current = product?.id ? String(product.id) : null;
    serverProductVersionRef.current = product?.updated_at || product?.updatedAt || null;
    clientProductCodeRef.current = null;
    dirtyRef.current = false;

    if (product) {
      setFormDataRaw(hydrateExistingMobileProductFormData(product));
    } else {
      const initialProductFormData = {
        ...INITIAL_FORM,
        ...(product && !product.id ? product : {}),
        ...(initialData || {}),
      };
      const initialFormData = applyInitialMobileProductCode(
        initialProductFormData,
        String(initialProductFormData.code || '')
      );
      initialFormData.finalPurchasePrice = resolveMobileProductFinalPurchasePrice(initialFormData);
      initialFormData.variations = syncMobileVariationsWithParent(
        initialFormData.variations,
        initialFormData
      );
      setFormDataRaw(initialFormData);
      void (async () => {
        try {
          const defaults = await fetchMobileProductFiscalDefaults();
          setFormDataRaw((prev: any) =>
            Object.keys(prev.fiscal || {}).length > 0
              ? prev
              : {
                  ...prev,
                  fiscal: {
                    ncm: defaults?.ncm || '',
                    cest: defaults?.cest || '',
                    cst: prev.itemType === 'service' ? defaults?.cst || '103' : '103',
                    cfop: prev.itemType === 'service' ? '5933' : defaults?.cfop || '5102',
                    origem: defaults?.origem || '0',
                    icmsPercent: defaults?.icmsPercent ?? 0,
                    pisCst: defaults?.pisCst || '99',
                    cofinsCst: defaults?.cofinsCst || '99',
                  },
                }
          );
        } catch (error) {
          console.warn('[ProductFormScreen] Não foi possível carregar padrões fiscais:', error);
        }
      })();
      getNextSequentialProductCode()
        .then((nextCode) => {
          setFormDataRaw((prev: any) => {
            const productCode = String(prev.code || nextCode);
            clientProductCodeRef.current = productCode;
            return applyInitialMobileProductCode(prev, productCode);
          });
        })
        .catch((err) => {
          console.warn('[ProductFormScreen] Erro ao obter próximo código:', err);
        });
    }
    setActiveTab(product?.selectedVariationId ? 'variacoes' : 'geral');
  }, [visible, product, initialData, setActiveTab]);

  return {
    formData,
    setFormDataRaw,
    setFormData,
    saving,
    setSaving,
    handleCategoryNamesResolved,
    dirtyRef,
    saveOperationIdRef,
    saveRequestedAtRef,
    clientProductIdRef,
    clientProductCodeRef,
    serverProductIdRef,
    serverProductVersionRef,
    formDataRef,
    formRevisionRef,
    persistedRevisionRef,
    autoSaveTimerRef,
    autoSavePausedRef,
    autoSaveRunnerRef,
    autoSaveQueueRef,
    unconfirmedAutoSaveRef,
  };
}
