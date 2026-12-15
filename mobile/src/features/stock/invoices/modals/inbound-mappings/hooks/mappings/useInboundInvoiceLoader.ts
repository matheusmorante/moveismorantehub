import { useEffect, useState, type MutableRefObject } from 'react';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../../../../shared-utils/inboundInvoiceSupplierRules';
import { isSalvadosOnlySupplier } from '../../../../../../../../../shared-utils/productSupplierStockOrigin';
import * as stockService from '../../../../../../../services/stockService';
import type { Invoice } from '../../../../../types/stock.types';
import {
  extractLinkedProductRefs,
  hydrateMappingItemsWithDetails,
} from '../../domain/inboundMappingItemRules';
import type { MappingItem, Supplier } from '../../types';

interface UseInboundInvoiceLoaderParams {
  invoice: Invoice | null;
  visible: boolean;
  uncertainMappingOperation: MutableRefObject<string>;
  onInvoiceLoadedRef: MutableRefObject<(supplier: Supplier | null) => void>;
  setHasUncertainWrite: (uncertain: boolean) => void;
  setErrorMessage: (message: string) => void;
}

/** Carrega os detalhes da NF-e de entrada e hidrata vínculos existentes com proteção de timeout. */
export function useInboundInvoiceLoader({
  invoice,
  visible,
  uncertainMappingOperation,
  onInvoiceLoadedRef,
  setHasUncertainWrite,
  setErrorMessage,
}: UseInboundInvoiceLoaderParams) {
  const [details, setDetails] = useState<any>(null);
  const [items, setItems] = useState<MappingItem[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [supplierStockOrigins, setSupplierStockOrigins] = useState<string[] | undefined>();
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadRevision, setLoadRevision] = useState(0);

  useEffect(() => {
    if (!visible || !invoice) return;
    let active = true;
    setLoadError('');
    setLoading(true);
    setErrorMessage('');
    setSupplierStockOrigins(invoice.supplierStockOrigins);
    setSupplierId('');
    setItems([]);
    setDetails(null);
    void (async () => {
      try {
        const result = await withTimeout(
          stockService.fetchInboundInvoiceForMappings(invoice.id),
          15_000,
          null,
          'entrada:consultar-nota-para-vinculos'
        );
        if (!result || String(result.id) !== String(invoice.id)) {
          throw new Error('Não foi possível confirmar a nota fiscal selecionada.');
        }
        if (!active) return;
        const resolvedOrigins = result.supplierStockOrigins ?? invoice.supplierStockOrigins;
        const salvadosOnly = isSalvadosOnlySupplier(resolvedOrigins);
        if (salvadosOnly) result.items = markInboundInvoiceItemsNotApplicable(result.items);
        if (!salvadosOnly) {
          const linkedRefs = extractLinkedProductRefs(result.items);
          const productDetails = await withTimeout(
            stockService.fetchInboundInvoiceProductDetails(linkedRefs),
            15_000,
            null,
            'entrada:consultar-produtos-vinculados'
          );
          if (!productDetails) throw new Error('Não foi possível confirmar os produtos vinculados.');
          result.items = hydrateMappingItemsWithDetails(result.items, productDetails);
        }
        if (!active) return;
        setDetails(result);
        setItems(result.items);
        setSupplierId(result.supplier_id || '');
        setSupplierStockOrigins(resolvedOrigins);
        onInvoiceLoadedRef.current((result.supplier as Supplier) || null);
        uncertainMappingOperation.current = '';
        setHasUncertainWrite(false);
      } catch (error: any) {
        if (active) {
          const message = error?.message || 'Não foi possível carregar os dados da nota.';
          setLoadError(message);
          setErrorMessage('');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [visible, invoice?.id, loadRevision]);

  const retryLoad = () => {
    setLoadError('');
    setErrorMessage('');
    setLoading(true);
    setLoadRevision((current) => current + 1);
  };

  return {
    details,
    items,
    setItems,
    supplierId,
    setSupplierId,
    supplierStockOrigins,
    setSupplierStockOrigins,
    loading,
    loadError,
    retryLoad,
  };
}
