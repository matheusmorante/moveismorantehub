import type { MutableRefObject } from 'react';
import { Alert } from 'react-native';
import { flattenFormErrors } from '../../../../../hooks/useZodForm';
import { connectivityService } from '../../../../../services/offline/connectivityService';
import { generateUUID } from '../../../../../services/offline/offlineStorageService';
import {
  createMobileGoodsReceipt,
  editMobileGoodsReceipt,
} from '../../../../../services/stock/stockReceiptsService';
import type { ReceiptOrigin } from '../../utils/receiptSource';
import { buildBaseGoodsReceiptPayload } from '../goodsReceiptPayloadBuilder';
import type { GoodsReceiptSupplierOption } from '../useNewGoodsReceiptSourcesAndDraft';

interface UseReceiptSubmissionWorkflowParams {
  stage: 'source' | 'invoice' | 'purchase' | 'form';
  setStage: (stage: 'source' | 'invoice' | 'purchase' | 'form') => void;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  resumeSourceLoading: boolean;
  resumeSourceError: string;
  isEditingReceipt: boolean;
  receiptToEdit?: any | null;
  receiptToResume?: any | null;
  existingReceipt?: any | null;
  hasDraftProgress: boolean;
  isInvoiceLinkedReceipt: boolean;
  origin: ReceiptOrigin;
  selectedSupplier?: GoodsReceiptSupplierOption;
  formValues: any;
  validateAndRun: any;
  loadInvoiceOrigin: (invoiceId: string) => Promise<ReceiptOrigin>;
  savingRef: MutableRefObject<boolean>;
  receiptIdRef: MutableRefObject<string>;
  receiptIndexRef: MutableRefObject<number | undefined>;
  activeDraftWriteRef: MutableRefObject<Promise<unknown>>;
  draftTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  draftSavedRef: MutableRefObject<boolean>;
  persistDraftRef: MutableRefObject<(force?: boolean) => Promise<boolean>>;
  onSaved: () => void;
  onClose: () => void;
}

/**
 * Handles receipt submission, draft persistence on navigation, and invoice consistency validation.
 */
export function useReceiptSubmissionWorkflow({
  stage,
  setStage,
  saving,
  setSaving,
  resumeSourceLoading,
  resumeSourceError,
  isEditingReceipt,
  receiptToEdit,
  receiptToResume,
  existingReceipt,
  hasDraftProgress,
  isInvoiceLinkedReceipt,
  origin,
  selectedSupplier,
  formValues,
  validateAndRun,
  loadInvoiceOrigin,
  savingRef,
  receiptIdRef,
  receiptIndexRef,
  activeDraftWriteRef,
  draftTimerRef,
  draftSavedRef,
  persistDraftRef,
  onSaved,
  onClose,
}: UseReceiptSubmissionWorkflowParams) {
  const handleConfirm = async () => {
    if (savingRef.current || resumeSourceLoading || resumeSourceError) return;
    savingRef.current = true;
    setSaving(true);
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    try {
      if (!isEditingReceipt && hasDraftProgress) await persistDraftRef.current(true);
      if (!isEditingReceipt) await activeDraftWriteRef.current;
      const saved = await validateAndRun(
        formValues,
        async (values: any) => {
          if (!connectivityService.connected) {
            throw new Error(
              isEditingReceipt
                ? 'Conecte-se à internet para salvar a alteração do recebimento.'
                : 'Conecte-se à internet para confirmar o recebimento.'
            );
          }
          const supplierName = selectedSupplier?.name || origin.supplierName || 'Fornecedor';
          if (isEditingReceipt && receiptToEdit) {
            await editMobileGoodsReceipt({
              ...buildBaseGoodsReceiptPayload({
                id: receiptIdRef.current || receiptToEdit.id,
                receiptIndex:
                  receiptIndexRef.current ?? (Number(receiptToEdit.receipt_index || 0) || undefined),
                purchaseId: origin.purchaseId,
                values,
                supplierName,
                existingReceipt,
                isEditingInvoiceLinked: isInvoiceLinkedReceipt,
              }),
              status: 'received' as const,
            });
            return { invoiceUpdated: true, invoiceComplete: true, edited: true };
          }
          if (origin.kind === 'invoice' && origin.invoiceId) {
            if (
              values.items.some(
                (item: any, index: number) =>
                  item.quantity >
                  Number(item.expectedQuantity ?? origin.items[index]?.expectedQuantity ?? 0)
              )
            ) {
              throw new Error('A quantidade recebida não pode superar o saldo da nota.');
            }
            if (JSON.stringify(await loadInvoiceOrigin(origin.invoiceId)) !== JSON.stringify(origin)) {
              throw new Error(
                'A nota, seus vínculos ou os recebimentos anteriores mudaram. Selecione a nota novamente.'
              );
            }
          }
          const invoiceComplete =
            origin.kind === 'invoice' &&
            values.items.length === origin.items.length &&
            values.items.every(
              (item: any, index: number) =>
                item.quantity >=
                Number(item.expectedQuantity ?? origin.items[index]?.expectedQuantity ?? 0)
            );
          const result = await createMobileGoodsReceipt({
            ...buildBaseGoodsReceiptPayload({
              id: receiptIdRef.current || (receiptIdRef.current = generateUUID()),
              receiptIndex:
                receiptIndexRef.current ??
                (receiptToResume?.receipt_index ? Number(receiptToResume.receipt_index) : undefined),
              purchaseId: origin.purchaseId,
              values,
              supplierName,
            }),
            invoiceId: origin.invoiceId,
            invoiceComplete,
          });
          return { ...result, invoiceComplete };
        },
        (errors: unknown) => {
          const message = Object.values(flattenFormErrors(errors as never))[0];
          Alert.alert('Revise o recebimento', message || 'Confira os campos obrigatórios.');
        }
      );
      if (saved) {
        onSaved();
        onClose();
        if (saved.edited) {
          Alert.alert(
            'Alteração salva',
            `O recebimento foi atualizado e continua ${receiptToEdit?.status === 'estornado' ? 'Estornado' : 'Recebido'}.`
          );
          return;
        }
        const message = !saved.invoiceUpdated
          ? 'A entrada foi registrada, mas a nota não pôde ser atualizada. Confira a nota e o recebimento antes de repetir.'
          : origin.kind === 'invoice' && !saved.invoiceComplete
            ? 'A entrada parcial foi registrada. A nota ficou vinculada a este recebimento.'
            : 'A entrada dos produtos foi registrada no estoque.';
        Alert.alert('Recebimento confirmado', message);
      }
    } catch (error) {
      Alert.alert(
        'Não foi possível confirmar',
        error instanceof Error
          ? error.message
          : 'Confira a lista de recebimentos antes de tentar novamente.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const safeClose = async () => {
    if (saving || savingRef.current) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    if (!isEditingReceipt && stage === 'form' && hasDraftProgress && !resumeSourceLoading && !resumeSourceError) {
      await persistDraftRef.current();
    }
    if (draftSavedRef.current) onSaved();
    onClose();
  };

  const backToSources = async () => {
    if (hasDraftProgress && !(await persistDraftRef.current())) return;
    setStage('source');
  };

  return {
    handleConfirm,
    safeClose,
    backToSources,
  };
}
