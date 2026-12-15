import { useCallback, useMemo } from 'react';
import { searchInventoryScopeProducts } from '../../../../../services/stockService';
import type { SearchableProduct } from '../../../inventory/components/InventoryProductSearchModal';
import {
  calculateMobileReceiptItems,
  receiptItemWithCosts,
  type MobileReceiptItem,
} from '../../utils/receiptSource';
import type { RateioMode } from '../ReceiptRateioField';

interface UseReceiptItemsRateioStateParams {
  items: MobileReceiptItem[];
  setItems: React.Dispatch<React.SetStateAction<MobileReceiptItem[]>>;
  supplierId: string;
  isInvoiceLinkedReceipt: boolean;
  nonFiscalFreightMode: RateioMode;
  nonFiscalFreightValue: number;
  nonFiscalOtherExpensesMode: RateioMode;
  nonFiscalOtherExpensesValue: number;
}

/**
 * Derives item totals/rateio apportionment and provides add, update, remove, and product search actions.
 */
export function useReceiptItemsRateioState({
  items,
  setItems,
  supplierId,
  isInvoiceLinkedReceipt,
  nonFiscalFreightMode,
  nonFiscalFreightValue,
  nonFiscalOtherExpensesMode,
  nonFiscalOtherExpensesValue,
}: UseReceiptItemsRateioStateParams) {
  const rateioBaseTotal = useMemo(
    () =>
      Number(
        items
          .reduce(
            (total, item) =>
              total + Number(item.baseCost ?? item.unitCost ?? 0) * Number(item.quantity || 0),
            0
          )
          .toFixed(2)
      ),
    [items]
  );

  const processedItems = useMemo(
    () =>
      calculateMobileReceiptItems(
        isInvoiceLinkedReceipt
          ? items
          : items.map((item) => ({
              ...item,
              discountFiscalUnit: 0,
              discountNonFiscalUnit: 0,
              discountUnit: 0,
            })),
        {
          discountMode: 'percent',
          discountValue: 0,
          freightMode: nonFiscalFreightMode,
          freightValue: nonFiscalFreightValue,
          otherExpensesMode: nonFiscalOtherExpensesMode,
          otherExpensesValue: nonFiscalOtherExpensesValue,
        }
      ),
    [
      items,
      isInvoiceLinkedReceipt,
      nonFiscalFreightMode,
      nonFiscalFreightValue,
      nonFiscalOtherExpensesMode,
      nonFiscalOtherExpensesValue,
    ]
  );

  const totalValue = useMemo(
    () => Number(processedItems.reduce((total, item) => total + item.totalCost, 0).toFixed(2)),
    [processedItems]
  );

  const searchReceiptProducts = useCallback(
    (query: string, signal?: AbortSignal) =>
      searchInventoryScopeProducts(query, supplierId || undefined, signal),
    [supplierId]
  );

  const addProduct = (product: SearchableProduct) => {
    setItems((current) => {
      const existingIndex = current.findIndex(
        (item) => item.productId === product.id && item.variationId === product.variation_id
      );
      if (existingIndex >= 0) {
        return current.map((item, index) =>
          index === existingIndex
            ? receiptItemWithCosts({ ...item, quantity: item.quantity + 1 })
            : item
        );
      }
      return [
        ...current,
        {
          productId: product.id,
          variationId: product.variation_id,
          description: product.name || product.description || 'Produto',
          quantity: 1,
          baseCost: 0,
          unitCost: 0,
          totalCost: 0,
          sku: product.sku || product.code || undefined,
        },
      ];
    });
  };

  const updateItem = (index: number, patch: Partial<MobileReceiptItem>) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? receiptItemWithCosts({ ...item, ...patch }) : item
      )
    );
  };

  const removeItem = (index: number) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  return {
    rateioBaseTotal,
    processedItems,
    totalValue,
    searchReceiptProducts,
    addProduct,
    updateItem,
    removeItem,
  };
}
