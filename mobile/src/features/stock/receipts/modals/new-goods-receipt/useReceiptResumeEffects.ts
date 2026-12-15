import type React from 'react';
import { useEffect } from 'react';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { validateNfeAccessKey } from '../../../../../../../shared-utils/nfeAccessKeyValidation';
import { fetchInboundInvoiceForMappings } from '../../../../../services/stock/invoices/inboundInvoiceMappingsService';
import {
  assertInvoiceAvailableForReceipt,
  fetchReceiptInvoiceIdByFiscalKey,
} from '../../../../../services/stock/stockReceiptsService';
import { generateUUID } from '../../../../../services/offline/offlineStorageService';
import { getLocalDateString } from '../../../../../utils/orderUtils';
import type { Invoice } from '../../../types/stock.types';
import { inboundReceiptOrigin, type MobileReceiptItem, type ReceiptOrigin } from '../../utils/receiptSource';
import type { RateioMode } from '../ReceiptRateioField';
import type { GoodsReceiptSupplierOption } from '../useNewGoodsReceiptSourcesAndDraft';
import {
  buildRestoredDraftState,
  reconcileDraftItemsWithInvoiceOrigin,
} from './receiptDraftHydrationHelper';

interface UseReceiptResumeEffectsParams {
  visible: boolean;
  initialInvoice: Invoice | null;
  receiptToResume: any | null;
  receiptToEdit: any | null;
  isEditingReceipt: boolean;
  setStage: React.Dispatch<React.SetStateAction<'source' | 'invoice' | 'purchase' | 'form'>>;
  setOrigin: React.Dispatch<React.SetStateAction<ReceiptOrigin>>;
  setSupplierId: React.Dispatch<React.SetStateAction<string>>;
  setSuppliers: React.Dispatch<React.SetStateAction<GoodsReceiptSupplierOption[]>>;
  setSuppliersLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  setLoadingSuppliers: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierSearch: React.Dispatch<React.SetStateAction<string>>;
  setSupplierPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierLoadError: React.Dispatch<React.SetStateAction<string>>;
  setResumeSourceError: React.Dispatch<React.SetStateAction<string>>;
  setResumeSourceLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setReceiptDate: React.Dispatch<React.SetStateAction<string>>;
  setReceiptDatePickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setObservation: React.Dispatch<React.SetStateAction<string>>;
  setNonFiscalFreightMode: React.Dispatch<React.SetStateAction<RateioMode>>;
  setNonFiscalFreightInput: React.Dispatch<React.SetStateAction<string>>;
  setNonFiscalOtherExpensesMode: React.Dispatch<React.SetStateAction<RateioMode>>;
  setNonFiscalOtherExpensesInput: React.Dispatch<React.SetStateAction<string>>;
  setAttachments: React.Dispatch<React.SetStateAction<any[]>>;
  setItems: React.Dispatch<React.SetStateAction<MobileReceiptItem[]>>;
  setProductPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  defaultReceiptDateRef: React.MutableRefObject<string>;
  receiptIdRef: React.MutableRefObject<string>;
  receiptIndexRef: React.MutableRefObject<number | undefined>;
  draftSavedRef: React.MutableRefObject<boolean>;
  draftErrorShownRef: React.MutableRefObject<boolean>;
  supplierLoadRequestRef: React.MutableRefObject<number>;
  applyOrigin: (next: ReceiptOrigin) => void;
}

/** Gerencia efeitos de restauração de rascunho/edição e abertura direta a partir de NF-e de entrada. */
export function useReceiptResumeEffects({
  visible,
  initialInvoice,
  receiptToResume,
  receiptToEdit,
  isEditingReceipt,
  setStage,
  setOrigin,
  setSupplierId,
  setSuppliers,
  setSuppliersLoaded,
  setLoadingSuppliers,
  setSupplierSearch,
  setSupplierPickerOpen,
  setSupplierLoadError,
  setResumeSourceError,
  setResumeSourceLoading,
  setReceiptDate,
  setReceiptDatePickerOpen,
  setObservation,
  setNonFiscalFreightMode,
  setNonFiscalFreightInput,
  setNonFiscalOtherExpensesMode,
  setNonFiscalOtherExpensesInput,
  setAttachments,
  setItems,
  setProductPickerOpen,
  defaultReceiptDateRef,
  receiptIdRef,
  receiptIndexRef,
  draftSavedRef,
  draftErrorShownRef,
  supplierLoadRequestRef,
  applyOrigin,
}: UseReceiptResumeEffectsParams) {
  useEffect(() => {
    supplierLoadRequestRef.current += 1;
    if (!visible) return;
    let active = true;
    const draft =
      receiptToEdit ||
      (receiptToResume?.is_draft === true || receiptToResume?.status === 'draft'
        ? receiptToResume
        : null);
    const defaultDate = getLocalDateString(new Date());
    defaultReceiptDateRef.current = defaultDate;
    const restored = buildRestoredDraftState(draft, defaultDate);

    receiptIndexRef.current = restored.draftReceiptIndex;
    draftSavedRef.current = Boolean(draft && !isEditingReceipt);
    draftErrorShownRef.current = false;
    receiptIdRef.current = draft?.id || generateUUID();
    setStage(draft ? 'form' : 'source');
    setOrigin(restored.initialOrigin);
    setSupplierId(draft?.supplier_id || '');
    setSuppliers([]);
    setSupplierSearch('');
    setSupplierPickerOpen(false);
    setSupplierLoadError('');
    setResumeSourceError('');
    setSuppliersLoaded(false);
    setLoadingSuppliers(false);
    setReceiptDate(restored.receiptDate);
    setReceiptDatePickerOpen(false);
    setObservation(draft?.observation || '');
    setNonFiscalFreightMode(restored.nonFiscalFreightMode);
    setNonFiscalFreightInput(restored.nonFiscalFreightInput);
    setNonFiscalOtherExpensesMode(restored.nonFiscalOtherExpensesMode);
    setNonFiscalOtherExpensesInput(restored.nonFiscalOtherExpensesInput);
    setAttachments(restored.attachments);
    setItems(restored.restoredItems);
    setProductPickerOpen(false);
    setResumeSourceLoading(Boolean(draft?.fiscal_key && !isEditingReceipt));

    if (draft?.fiscal_key && !isEditingReceipt) {
      void (async () => {
        try {
          const normalizedKey = String(draft.fiscal_key).replace(/\D/g, '');
          const invoiceId = await fetchReceiptInvoiceIdByFiscalKey(draft.fiscal_key);
          if (!invoiceId) {
            if (normalizedKey.length !== 44 || !validateNfeAccessKey(normalizedKey).valid) {
              throw new Error('A chave da NF-e do rascunho é inválida.');
            }
            return;
          }
          const invoiceData = await withTimeout<any | null>(
            fetchInboundInvoiceForMappings(invoiceId),
            15_000,
            null,
            'mobile:receipt-resume-invoice-source'
          );
          if (!invoiceData) throw new Error('A busca da nota demorou para carregar.');
          const completeOrigin = inboundReceiptOrigin(invoiceData);
          if (draft.supplier_id && completeOrigin.supplierId !== draft.supplier_id) {
            throw new Error('O fornecedor da nota não corresponde ao rascunho.');
          }
          await assertInvoiceAvailableForReceipt(draft.fiscal_key, draft.id);
          const itemsWithSource = reconcileDraftItemsWithInvoiceOrigin(
            restored.restoredItems,
            completeOrigin
          );
          if (!active) return;
          setOrigin({ ...completeOrigin, purchaseId: draft.purchase_id || undefined });
          setItems(itemsWithSource);
        } catch (error) {
          if (active) {
            setResumeSourceError(
              error instanceof Error
                ? `${error.message} Reabra o recebimento para conferir a origem.`
                : 'Não foi possível conferir a nota de origem. Reabra o recebimento.'
            );
          }
        } finally {
          if (active) setResumeSourceLoading(false);
        }
      })();
    }
    return () => {
      active = false;
    };
  }, [visible, receiptToResume?.id, receiptToEdit?.id]);

  useEffect(() => {
    if (!visible || !initialInvoice?.id) return;
    let active = true;
    setStage('form');
    setResumeSourceError('');
    setResumeSourceLoading(true);
    void (async () => {
      try {
        const data = await withTimeout<any | null>(
          fetchInboundInvoiceForMappings(initialInvoice.id),
          15_000,
          null,
          'mobile:receipt-start-from-inbound-mappings'
        );
        if (!data) throw new Error('A busca da nota demorou. Tente novamente.');
        const next = inboundReceiptOrigin(data);
        await assertInvoiceAvailableForReceipt(next.fiscalKey || '', receiptIdRef.current);
        if (active) applyOrigin(next);
      } catch (error) {
        if (active) {
          setResumeSourceError(
            error instanceof Error
              ? error.message
              : 'Não foi possível abrir o recebimento. Tente novamente.'
          );
        }
      } finally {
        if (active) setResumeSourceLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [visible, initialInvoice?.id]);
}
