import type { MobilePurchaseItem } from '../../../mobilePurchaseService';
import { formatMoney } from '../../../hooks/usePurchaseForm';
import { calculateMobilePurchaseItemCostBreakdown } from '../../../hooks/useMobilePurchaseItems';

export type ReceiptExtendedPurchaseItem = MobilePurchaseItem & {
  freightUnit?: number;
  freightFiscalUnit?: number;
  freightNonFiscalUnit?: number;
  otherExpensesUnit?: number;
  otherExpensesFiscalUnit?: number;
  otherExpensesNonFiscalUnit?: number;
  additionalCostUnit?: number;
};

export const computeReceiptItemSummary = (
  item: MobilePurchaseItem,
  receiptMode: boolean,
  discountPercent: string,
  ipiPercent: string,
  freightPercent: string
) => {
  const hasProduct = Boolean(item.productId);
  const summaryProduct =
    hasProduct && item.description?.trim() ? item.description : 'Produto não informado';
  const itemCosts = receiptMode
    ? null
    : calculateMobilePurchaseItemCostBreakdown(
        Number(item.baseCost || 0),
        Number(item.discountUnit || 0),
        discountPercent,
        ipiPercent,
        freightPercent
      );
  const receiptItem = item as ReceiptExtendedPurchaseItem;
  const receiptFreightUnit = Number(
    receiptItem.freightUnit ??
      Number(receiptItem.freightFiscalUnit || 0) + Number(receiptItem.freightNonFiscalUnit || 0)
  );
  const receiptOtherExpensesUnit = Number(
    receiptItem.otherExpensesUnit ??
      Number(receiptItem.otherExpensesFiscalUnit || 0) +
        Number(receiptItem.otherExpensesNonFiscalUnit || 0) +
        Number(receiptItem.additionalCostUnit || 0)
  );
  const itemTotal = itemCosts
    ? Number((Number(item.quantity || 0) * itemCosts.unitCost).toFixed(2))
    : Number(item.totalCost || 0);
  const summaryTotalCost = formatMoney(itemTotal);

  return {
    hasProduct,
    summaryProduct,
    itemCosts,
    receiptFreightUnit,
    receiptOtherExpensesUnit,
    itemTotal,
    summaryTotalCost,
  };
};
