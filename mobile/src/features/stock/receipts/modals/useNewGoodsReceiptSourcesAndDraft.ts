import type React from 'react';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { flattenFormErrors } from '../../../../hooks/useZodForm';
import { connectivityService } from '../../../../services/offline/connectivityService';
import { generateUUID } from '../../../../services/offline/offlineStorageService';
import { saveMobileGoodsReceiptDraft } from '../../../../services/stock/stockReceiptsService';
import type { Invoice } from '../../types/stock.types';
import type { MobileReceiptItem, ReceiptOrigin } from '../utils/receiptSource';
import type { RateioMode } from './ReceiptRateioField';
import {
  buildBaseGoodsReceiptPayload,
  type ValidatedGoodsReceiptFormValues,
} from './goodsReceiptPayloadBuilder';
import { useReceiptOriginActions } from './new-goods-receipt/useReceiptOriginActions';
import { useReceiptResumeEffects } from './new-goods-receipt/useReceiptResumeEffects';

export interface GoodsReceiptSupplierOption {
  id: string;
  name: string;
  full_name?: string | null;
  nickname?: string | null;
  social_name?: string | null;
  stock_origins?: string[] | null;
}

interface UseNewGoodsReceiptSourcesAndDraftParams {
  visible: boolean;
  stage: 'source' | 'invoice' | 'purchase' | 'form';
  setStage: React.Dispatch<React.SetStateAction<'source' | 'invoice' | 'purchase' | 'form'>>;
  initialInvoice: Invoice | null;
  receiptToResume: any | null;
  receiptToEdit: any | null;
  isEditingReceipt: boolean;
  hasDraftProgress: boolean;
  resumeSourceLoading: boolean;
  setResumeSourceLoading: React.Dispatch<React.SetStateAction<boolean>>;
  resumeSourceError: string;
  setResumeSourceError: React.Dispatch<React.SetStateAction<string>>;
  origin: ReceiptOrigin;
  setOrigin: React.Dispatch<React.SetStateAction<ReceiptOrigin>>;
  supplierId: string;
  setSupplierId: React.Dispatch<React.SetStateAction<string>>;
  suppliers: GoodsReceiptSupplierOption[];
  setSuppliers: React.Dispatch<React.SetStateAction<GoodsReceiptSupplierOption[]>>;
  suppliersLoaded: boolean;
  setSuppliersLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  loadingSuppliers: boolean;
  setLoadingSuppliers: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierSearch: React.Dispatch<React.SetStateAction<string>>;
  setSupplierPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierLoadError: React.Dispatch<React.SetStateAction<string>>;
  selectedSupplier?: GoodsReceiptSupplierOption;
  receiptDate: string;
  setReceiptDate: React.Dispatch<React.SetStateAction<string>>;
  setReceiptDatePickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  observation: string;
  setObservation: React.Dispatch<React.SetStateAction<string>>;
  items: MobileReceiptItem[];
  setItems: React.Dispatch<React.SetStateAction<MobileReceiptItem[]>>;
  attachments: any[];
  setAttachments: React.Dispatch<React.SetStateAction<any[]>>;
  nonFiscalFreightMode: RateioMode;
  setNonFiscalFreightMode: React.Dispatch<React.SetStateAction<RateioMode>>;
  nonFiscalFreightValue: number;
  setNonFiscalFreightInput: React.Dispatch<React.SetStateAction<string>>;
  nonFiscalOtherExpensesMode: RateioMode;
  setNonFiscalOtherExpensesMode: React.Dispatch<React.SetStateAction<RateioMode>>;
  nonFiscalOtherExpensesValue: number;
  setNonFiscalOtherExpensesInput: React.Dispatch<React.SetStateAction<string>>;
  setProductPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  saving: boolean;
  formValues: ValidatedGoodsReceiptFormValues;
  validateDraft: (
    values: any,
    onValid: (validated: any) => Promise<boolean>,
    onInvalid: (errors: Record<string, any>) => void
  ) => Promise<boolean>;
  defaultReceiptDateRef: React.MutableRefObject<string>;
  savingRef: React.MutableRefObject<boolean>;
  receiptIdRef: React.MutableRefObject<string>;
  receiptIndexRef: React.MutableRefObject<number | undefined>;
  activeDraftWriteRef: React.MutableRefObject<Promise<unknown>>;
  draftTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  draftSavedRef: React.MutableRefObject<boolean>;
  draftErrorShownRef: React.MutableRefObject<boolean>;
  persistDraftRef: React.MutableRefObject<(force?: boolean) => Promise<boolean>>;
  supplierLoadRequestRef: React.MutableRefObject<number>;
}

/** Gerencia persistência automática de rascunho e resolução de origens (nota fiscal, pedido e fornecedor). */
export function useNewGoodsReceiptSourcesAndDraft(
  params: UseNewGoodsReceiptSourcesAndDraftParams
) {
  const {
    visible, stage, setStage, initialInvoice, receiptToResume, receiptToEdit, isEditingReceipt,
    hasDraftProgress, resumeSourceLoading, setResumeSourceLoading, resumeSourceError,
    setResumeSourceError, origin, setOrigin, supplierId, setSupplierId, suppliers, setSuppliers,
    suppliersLoaded, setSuppliersLoaded, loadingSuppliers, setLoadingSuppliers, setSupplierSearch,
    setSupplierPickerOpen, setSupplierLoadError, selectedSupplier, receiptDate, setReceiptDate,
    setReceiptDatePickerOpen, observation, setObservation, items, setItems, attachments,
    setAttachments, nonFiscalFreightMode, setNonFiscalFreightMode, nonFiscalFreightValue,
    setNonFiscalFreightInput, nonFiscalOtherExpensesMode, setNonFiscalOtherExpensesMode,
    nonFiscalOtherExpensesValue, setNonFiscalOtherExpensesInput, setProductPickerOpen, saving,
    formValues, validateDraft, defaultReceiptDateRef, savingRef, receiptIdRef, receiptIndexRef,
    activeDraftWriteRef, draftTimerRef, draftSavedRef, draftErrorShownRef, persistDraftRef,
    supplierLoadRequestRef,
  } = params;

  const originActions = useReceiptOriginActions({
    origin, suppliers, suppliersLoaded, loadingSuppliers, setStage, setOrigin, setSupplierId,
    setSuppliers, setSuppliersLoaded, setLoadingSuppliers, setSupplierSearch, setSupplierPickerOpen,
    setSupplierLoadError, setItems, receiptIdRef, supplierLoadRequestRef,
  });

  const persistDraft = async (force = false): Promise<boolean> => {
    if (isEditingReceipt || !visible || stage !== 'form' || !hasDraftProgress || resumeSourceLoading) {
      return !hasDraftProgress || !resumeSourceLoading;
    }
    if (savingRef.current && !force) return false;
    let validationMessage = '';
    const write = validateDraft(
      formValues,
      async (values) => {
        if (!connectivityService.connected) {
          throw new Error('Conecte-se à internet para salvar o rascunho do recebimento.');
        }
        const saved = await saveMobileGoodsReceiptDraft({
          ...buildBaseGoodsReceiptPayload({
            id: receiptIdRef.current || (receiptIdRef.current = generateUUID()),
            receiptIndex: receiptIndexRef.current,
            purchaseId: origin.purchaseId,
            values,
            supplierName: selectedSupplier?.name || origin.supplierName || 'Fornecedor',
          }),
          supplierId: values.supplierId || undefined,
        });
        receiptIndexRef.current = saved.receiptIndex ?? receiptIndexRef.current;
        draftSavedRef.current = true;
        return true;
      },
      (errors) => {
        validationMessage =
          Object.values(flattenFormErrors(errors))[0] || 'Confira os dados do recebimento.';
      }
    );
    const completedWrite = write.then((result) => {
      if (result === false) throw new Error(validationMessage || 'Não foi possível validar o rascunho.');
      return result;
    });
    activeDraftWriteRef.current = completedWrite.catch(() => undefined);
    try {
      await completedWrite;
      draftErrorShownRef.current = false;
      return true;
    } catch (error) {
      if (!force && !draftErrorShownRef.current) {
        Alert.alert(
          'Rascunho não salvo',
          error instanceof Error ? error.message : 'Não foi possível salvar o rascunho. Tente novamente.'
        );
        draftErrorShownRef.current = true;
      }
      return false;
    }
  };
  persistDraftRef.current = persistDraft;

  useReceiptResumeEffects({
    visible, initialInvoice, receiptToResume, receiptToEdit, isEditingReceipt, setStage, setOrigin,
    setSupplierId, setSuppliers, setSuppliersLoaded, setLoadingSuppliers, setSupplierSearch,
    setSupplierPickerOpen, setSupplierLoadError, setResumeSourceError, setResumeSourceLoading,
    setReceiptDate, setReceiptDatePickerOpen, setObservation, setNonFiscalFreightMode,
    setNonFiscalFreightInput, setNonFiscalOtherExpensesMode, setNonFiscalOtherExpensesInput,
    setAttachments, setItems, setProductPickerOpen, defaultReceiptDateRef, receiptIdRef,
    receiptIndexRef, draftSavedRef, draftErrorShownRef, supplierLoadRequestRef,
    applyOrigin: originActions.applyOrigin,
  });

  useEffect(() => {
    if (!visible || stage !== 'form' || !hasDraftProgress || resumeSourceLoading || resumeSourceError || savingRef.current) {
      return;
    }
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => { void persistDraftRef.current(); }, 500);
    return () => { if (draftTimerRef.current) clearTimeout(draftTimerRef.current); };
  }, [
    visible, stage, hasDraftProgress, supplierId, receiptDate, items, origin, observation, attachments,
    nonFiscalFreightMode, nonFiscalFreightValue, nonFiscalOtherExpensesMode, nonFiscalOtherExpensesValue,
    resumeSourceLoading, resumeSourceError, saving,
  ]);

  return originActions;
}
