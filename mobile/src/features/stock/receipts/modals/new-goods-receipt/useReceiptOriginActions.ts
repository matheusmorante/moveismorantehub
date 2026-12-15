import type React from 'react';
import { Alert } from 'react-native';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { supplierProvidesStockOrigin } from '../../../../../../../shared-utils/productSupplierStockOrigin';
import { fetchInboundInvoiceForMappings } from '../../../../../services/stock/invoices/inboundInvoiceMappingsService';
import { assertInvoiceAvailableForReceipt } from '../../../../../services/stock/stockReceiptsService';
import { fetchMobileProductSuppliersWithStatus } from '../../../../products/services/products/mobileSupplierService';
import type { MobilePurchase } from '../../../purchases/mobilePurchaseService';
import type { Invoice } from '../../../types/stock.types';
import {
  inboundReceiptOrigin,
  purchaseReceiptOrigin,
  type MobileReceiptItem,
  type ReceiptOrigin,
} from '../../utils/receiptSource';
import type { GoodsReceiptSupplierOption } from '../useNewGoodsReceiptSourcesAndDraft';

interface UseReceiptOriginActionsParams {
  origin: ReceiptOrigin;
  suppliers: GoodsReceiptSupplierOption[];
  suppliersLoaded: boolean;
  loadingSuppliers: boolean;
  setStage: React.Dispatch<React.SetStateAction<'source' | 'invoice' | 'purchase' | 'form'>>;
  setOrigin: React.Dispatch<React.SetStateAction<ReceiptOrigin>>;
  setSupplierId: React.Dispatch<React.SetStateAction<string>>;
  setSuppliers: React.Dispatch<React.SetStateAction<GoodsReceiptSupplierOption[]>>;
  setSuppliersLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  setLoadingSuppliers: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierSearch: React.Dispatch<React.SetStateAction<string>>;
  setSupplierPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSupplierLoadError: React.Dispatch<React.SetStateAction<string>>;
  setItems: React.Dispatch<React.SetStateAction<MobileReceiptItem[]>>;
  receiptIdRef: React.MutableRefObject<string>;
  supplierLoadRequestRef: React.MutableRefObject<number>;
}

function mapSupplierOptions(suppliers: any[]): GoodsReceiptSupplierOption[] {
  return suppliers.map((supplier) => ({
    ...supplier,
    name: supplier.nickname || supplier.full_name || supplier.social_name || 'Fornecedor',
  }));
}

/**
 * Gerencia ações de seleção de origem (manual, pedido de compra, NF-e) e carregamento de fornecedores.
 */
export function useReceiptOriginActions({
  origin,
  suppliers,
  suppliersLoaded,
  loadingSuppliers,
  setStage,
  setOrigin,
  setSupplierId,
  setSuppliers,
  setSuppliersLoaded,
  setLoadingSuppliers,
  setSupplierSearch,
  setSupplierPickerOpen,
  setSupplierLoadError,
  setItems,
  receiptIdRef,
  supplierLoadRequestRef,
}: UseReceiptOriginActionsParams) {
  const loadSupplierOptions = async (): Promise<GoodsReceiptSupplierOption[] | null> => {
    const requestId = ++supplierLoadRequestRef.current;
    setLoadingSuppliers(true);
    setSupplierLoadError('');
    try {
      const result = await fetchMobileProductSuppliersWithStatus();
      if (requestId !== supplierLoadRequestRef.current) return null;
      setSuppliersLoaded(result.ok);
      if (result.ok === false) {
        setSupplierLoadError(result.errorMessage);
        return null;
      }
      const options = mapSupplierOptions(result.suppliers);
      setSuppliers(options);
      setSupplierLoadError('');
      return options;
    } catch {
      if (requestId === supplierLoadRequestRef.current) {
        setSupplierLoadError('Não foi possível carregar os fornecedores. Tente novamente.');
      }
      return null;
    } finally {
      if (requestId === supplierLoadRequestRef.current) setLoadingSuppliers(false);
    }
  };

  const openSupplierPicker = () => {
    if (loadingSuppliers) return;
    setSupplierSearch('');
    setSupplierLoadError('');
    setSupplierPickerOpen(true);
  };

  const applyOrigin = (next: ReceiptOrigin) => {
    setOrigin(next);
    setSupplierId(next.supplierId || '');
    setItems(next.items.map((item) => ({ ...item })));
    if (next.kind === 'invoice') setSupplierLoadError('');
    setStage('form');
  };

  const selectPurchase = async (purchase: MobilePurchase) => {
    if (!purchase.supplierId) {
      Alert.alert('Pedido sem fornecedor', 'Vincule um fornecedor ao pedido antes de receber.');
      return;
    }
    let options: GoodsReceiptSupplierOption[];
    if (suppliersLoaded) {
      options = suppliers;
    } else {
      const result = await fetchMobileProductSuppliersWithStatus(purchase.supplierId);
      if (result.ok === false) {
        Alert.alert(
          'Fornecedores indisponíveis',
          'Não foi possível carregar os fornecedores. Tente novamente.'
        );
        return;
      }
      options = mapSupplierOptions(result.suppliers);
    }
    const supplier = options.find((item) => item.id === purchase.supplierId);
    if (!supplier) {
      Alert.alert(
        'Fornecedor indisponível',
        'Não foi possível conferir o fornecedor deste pedido. Tente novamente.'
      );
      return;
    }
    if (!supplierProvidesStockOrigin(supplier.stock_origins, 'normal')) {
      Alert.alert(
        'Fornecedor sem estoque normal',
        'Este fornecedor não gera recebimento de estoque normal.'
      );
      return;
    }
    applyOrigin(purchaseReceiptOrigin(purchase));
  };

  const loadInvoiceOrigin = async (invoiceId: string) => {
    const data = await withTimeout<any | null>(
      fetchInboundInvoiceForMappings(invoiceId),
      15_000,
      null,
      'mobile:receipt-invoice-source'
    );
    if (!data) throw new Error('A busca da nota demorou. Tente novamente.');
    const next = inboundReceiptOrigin(data);
    await assertInvoiceAvailableForReceipt(next.fiscalKey || '', receiptIdRef.current);
    return origin.purchaseId ? { ...next, purchaseId: origin.purchaseId } : next;
  };

  const selectInvoice = async (invoice: Invoice) => {
    applyOrigin(await loadInvoiceOrigin(invoice.id));
  };

  return {
    loadSupplierOptions,
    openSupplierPicker,
    applyOrigin,
    selectPurchase,
    loadInvoiceOrigin,
    selectInvoice,
  };
}
