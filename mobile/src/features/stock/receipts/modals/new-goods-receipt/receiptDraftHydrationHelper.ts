import { getLocalDateString } from '../../../../../utils/orderUtils';
import {
  normalizeReceiptDraftItem,
  type MobileReceiptItem,
  type ReceiptOrigin,
} from '../../utils/receiptSource';
import type { RateioMode } from '../ReceiptRateioField';

export interface RestoredGoodsReceiptDraftState {
  draftReceiptIndex: number | undefined;
  initialOrigin: ReceiptOrigin;
  restoredItems: MobileReceiptItem[];
  receiptDate: string;
  nonFiscalFreightMode: RateioMode;
  nonFiscalFreightInput: string;
  nonFiscalOtherExpensesMode: RateioMode;
  nonFiscalOtherExpensesInput: string;
  attachments: any[];
}

/** Constrói o estado inicial restaurado a partir de um rascunho ou recebimento em edição. */
export function buildRestoredDraftState(
  draft: any | null,
  defaultDate: string
): RestoredGoodsReceiptDraftState {
  const draftReceiptIndex = Number(draft?.receipt_index ?? draft?.receiptIndex);
  const normalizedDraftItems: MobileReceiptItem[] = Array.isArray(draft?.items)
    ? draft.items.map(normalizeReceiptDraftItem)
    : [];

  const restoredItems = draft?.fiscal_key
    ? normalizedDraftItems
    : normalizedDraftItems.map((item) => {
        const freightFiscalUnit = Number(
          item.freightFiscalUnit ??
            Math.max(0, Number(item.freightUnit || 0) - Number(item.freightNonFiscalUnit || 0))
        );
        return {
          ...item,
          baseCost: item.baseCost,
          discountUnit: Number(
            item.discountFiscalUnit ??
              Math.max(
                0,
                Number(item.discountUnit || 0) - Number(item.discountNonFiscalUnit || 0)
              )
          ),
          discountNonFiscalUnit: 0,
          freightFiscalUnit,
          freightNonFiscalUnit: 0,
          freightUnit: freightFiscalUnit,
        };
      });

  const selectedDate = draft?.received_at;
  const receivedAt = String(selectedDate || '');
  const receiptDate = /^\d{4}-\d{2}-\d{2}$/.test(receivedAt)
    ? receivedAt
    : selectedDate
      ? getLocalDateString(new Date(selectedDate))
      : defaultDate;

  const freightMode = draft?.non_fiscal_freight_mode ?? draft?.nonFiscalFreightMode;
  const otherExpensesMode =
    draft?.non_fiscal_other_expenses_mode ?? draft?.nonFiscalOtherExpensesMode;

  return {
    draftReceiptIndex:
      Number.isInteger(draftReceiptIndex) && draftReceiptIndex > 0
        ? draftReceiptIndex
        : undefined,
    initialOrigin: {
      kind: draft?.fiscal_key ? 'invoice' : draft?.purchase_id ? 'purchase' : 'manual',
      purchaseId: draft?.purchase_id || undefined,
      supplierId: draft?.supplier_id || undefined,
      supplierName: draft?.supplier_name || draft?.supplierName || undefined,
      invoiceNumber: draft?.invoice_number || undefined,
      invoiceDate: draft?.invoice_date ? String(draft.invoice_date).slice(0, 10) : undefined,
      fiscalKey: draft?.fiscal_key || undefined,
      ipiPercent: Number(draft?.ipi_percent || 0),
      freightPercent: Number(draft?.freight_percent || 0),
      fiscalIpi: Number(draft?.fiscal_ipi || 0),
      fiscalFreight: Number(draft?.fiscal_freight || 0),
      fiscalDiscount: Number(draft?.fiscal_discount || 0),
      fiscalOtherExpenses: Number(draft?.fiscal_other_expenses || 0),
      items: restoredItems,
    },
    restoredItems,
    receiptDate,
    nonFiscalFreightMode: freightMode === 'fixed' ? 'fixed' : 'percent',
    nonFiscalFreightInput: String(
      Number(draft?.non_fiscal_freight_value ?? draft?.nonFiscalFreightValue ?? 0)
    ),
    nonFiscalOtherExpensesMode: otherExpensesMode === 'fixed' ? 'fixed' : 'percent',
    nonFiscalOtherExpensesInput: String(
      Number(
        draft?.non_fiscal_other_expenses_value ?? draft?.nonFiscalOtherExpensesValue ?? 0
      )
    ),
    attachments: Array.isArray(draft?.attachments) ? draft.attachments : [],
  };
}

/** Reconcilia itens restaurados de rascunho com os itens originais da nota fiscal de entrada. */
export function reconcileDraftItemsWithInvoiceOrigin(
  restoredItems: MobileReceiptItem[],
  completeOrigin: ReceiptOrigin
): MobileReceiptItem[] {
  const usedSourceIndexes = new Set<number>();
  const itemsWithSource = restoredItems.map((item) => {
    const matches = completeOrigin.items
      .map((sourceItem, index) => ({ sourceItem, index }))
      .filter(
        ({ sourceItem, index }) =>
          !usedSourceIndexes.has(index) &&
          sourceItem.productId === item.productId &&
          (sourceItem.variationId || '') === (item.variationId || '')
      );
    if (matches.length !== 1) {
      throw new Error('Não foi possível reconciliar os itens do rascunho com a nota.');
    }
    const { sourceItem, index } = matches[0];
    usedSourceIndexes.add(index);
    return {
      ...sourceItem,
      ...item,
      expectedQuantity: sourceItem.expectedQuantity,
    };
  });

  if (!itemsWithSource.length) {
    throw new Error('O rascunho não tem itens vinculados à nota para retomar.');
  }
  return itemsWithSource;
}
