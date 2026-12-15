import { useCallback, useEffect, useRef, useState } from 'react';
import { connectivityService } from '../../../../../services/offline/connectivityService';
import { fetchMobileReceiptSupplierPickerPage } from '../../../../products/services/products/mobileSupplierService';
import type { MobileReceiptItem, ReceiptOrigin } from '../../utils/receiptSource';
import type { GoodsReceiptSupplierOption } from '../useNewGoodsReceiptSourcesAndDraft';

interface UseReceiptSupplierSearchStateParams {
  supplierPickerOpen: boolean;
  supplierSearch: string;
  supplierId: string;
  isEditingReceipt: boolean;
  setSuppliers: React.Dispatch<React.SetStateAction<GoodsReceiptSupplierOption[]>>;
  setItems: React.Dispatch<React.SetStateAction<MobileReceiptItem[]>>;
  setOrigin: React.Dispatch<React.SetStateAction<ReceiptOrigin>>;
  setSupplierId: (id: string) => void;
  setSupplierPickerOpen: (open: boolean) => void;
}

/**
 * Manages debounced paginated supplier search, offline retry, and selection for NewGoodsReceiptModal.
 */
export function useReceiptSupplierSearchState({
  supplierPickerOpen,
  supplierSearch,
  supplierId,
  isEditingReceipt,
  setSuppliers,
  setItems,
  setOrigin,
  setSupplierId,
  setSupplierPickerOpen,
}: UseReceiptSupplierSearchStateParams) {
  const [receiptSupplierResults, setReceiptSupplierResults] = useState<GoodsReceiptSupplierOption[]>([]);
  const [receiptSupplierPickerLoading, setReceiptSupplierPickerLoading] = useState(false);
  const [receiptSupplierPickerLoadingMore, setReceiptSupplierPickerLoadingMore] = useState(false);
  const [receiptSupplierError, setReceiptSupplierError] = useState('');
  const [receiptSupplierResultsOffline, setReceiptSupplierResultsOffline] = useState(false);
  const [receiptSupplierHasMore, setReceiptSupplierHasMore] = useState(false);
  const [receiptSupplierPage, setReceiptSupplierPage] = useState(0);
  const [receiptSupplierRetry, setReceiptSupplierRetry] = useState(0);

  const supplierSearchRevisionRef = useRef(0);
  const supplierSearchControllerRef = useRef<AbortController | null>(null);
  const supplierPickerLoadingMoreRef = useRef(false);

  useEffect(() => {
    if (!supplierPickerOpen) {
      supplierSearchRevisionRef.current += 1;
      supplierPickerLoadingMoreRef.current = false;
      supplierSearchControllerRef.current?.abort();
      setReceiptSupplierPickerLoading(false);
      setReceiptSupplierPickerLoadingMore(false);
      return;
    }

    supplierSearchControllerRef.current?.abort();
    const controller = new AbortController();
    supplierSearchControllerRef.current = controller;
    const requestId = ++supplierSearchRevisionRef.current;
    let active = true;
    supplierPickerLoadingMoreRef.current = false;

    setReceiptSupplierPickerLoading(true);
    setReceiptSupplierPickerLoadingMore(false);
    setReceiptSupplierResults([]);
    setReceiptSupplierResultsOffline(false);
    setReceiptSupplierHasMore(false);
    setReceiptSupplierPage(0);
    setReceiptSupplierError('');

    const search = supplierSearch.trim();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const result = await fetchMobileReceiptSupplierPickerPage(search, 0, {
            signal: controller.signal,
          });
          if (!active || requestId !== supplierSearchRevisionRef.current) return;
          if (result.ok) {
            setReceiptSupplierResults(result.suppliers);
            setReceiptSupplierResultsOffline(result.source === 'offline');
            setReceiptSupplierHasMore(result.hasMore);
            setReceiptSupplierPage(0);
            setReceiptSupplierError('');
          } else {
            setReceiptSupplierResults([]);
            setReceiptSupplierError(result.errorMessage);
          }
        } catch {
          if (active && requestId === supplierSearchRevisionRef.current) {
            setReceiptSupplierResults([]);
            setReceiptSupplierError('Não foi possível carregar os fornecedores. Tente novamente.');
          }
        } finally {
          if (active && requestId === supplierSearchRevisionRef.current) {
            setReceiptSupplierPickerLoading(false);
          }
        }
      })();
    }, search ? 300 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [supplierPickerOpen, supplierSearch, receiptSupplierRetry]);

  useEffect(() => {
    if (!supplierPickerOpen) return;
    let wasConnected = connectivityService.connected;
    return connectivityService.subscribe((connected) => {
      if (!wasConnected && connected) {
        setReceiptSupplierRetry((current) => current + 1);
      }
      wasConnected = connected;
    });
  }, [supplierPickerOpen]);

  const loadMoreReceiptSupplierResults = useCallback(async () => {
    if (
      !supplierPickerOpen ||
      !receiptSupplierHasMore ||
      receiptSupplierPickerLoading ||
      receiptSupplierPickerLoadingMore ||
      supplierPickerLoadingMoreRef.current
    ) {
      return;
    }

    const requestId = supplierSearchRevisionRef.current;
    const nextPage = receiptSupplierPage + 1;
    const controller = new AbortController();
    supplierSearchControllerRef.current?.abort();
    supplierSearchControllerRef.current = controller;
    supplierPickerLoadingMoreRef.current = true;
    setReceiptSupplierPickerLoadingMore(true);

    try {
      const result = await fetchMobileReceiptSupplierPickerPage(
        supplierSearch.trim(),
        nextPage,
        { signal: controller.signal }
      );
      if (requestId !== supplierSearchRevisionRef.current || !supplierPickerOpen) return;
      if (!result.ok) {
        setReceiptSupplierError(result.errorMessage);
        return;
      }

      setReceiptSupplierResults((current) => {
        const seen = new Set(current.map((supplier) => supplier.id));
        return [
          ...current,
          ...result.suppliers.filter((supplier) => !seen.has(supplier.id)),
        ];
      });
      setReceiptSupplierResultsOffline(result.source === 'offline');
      setReceiptSupplierHasMore(result.hasMore);
      setReceiptSupplierPage(nextPage);
      setReceiptSupplierError('');
    } catch {
      if (requestId === supplierSearchRevisionRef.current && supplierPickerOpen) {
        setReceiptSupplierError('Não foi possível carregar os fornecedores. Tente novamente.');
      }
    } finally {
      if (requestId === supplierSearchRevisionRef.current) {
        supplierPickerLoadingMoreRef.current = false;
        setReceiptSupplierPickerLoadingMore(false);
      }
    }
  }, [
    receiptSupplierHasMore,
    receiptSupplierPage,
    receiptSupplierPickerLoading,
    receiptSupplierPickerLoadingMore,
    supplierPickerOpen,
    supplierSearch,
  ]);

  const handleRetrySupplierSearch = () => {
    if (receiptSupplierResults.length) {
      void loadMoreReceiptSupplierResults();
    } else {
      setReceiptSupplierRetry((current) => current + 1);
    }
  };

  const handleSelectSupplier = (supplier: GoodsReceiptSupplierOption) => {
    setSuppliers((current) => {
      const selected = {
        id: supplier.id,
        name: supplier.name,
        full_name: supplier.full_name,
        nickname: supplier.nickname,
        social_name: supplier.social_name,
      };
      const existingIndex = current.findIndex((item) => item.id === supplier.id);
      if (existingIndex < 0) return [...current, selected];
      return current.map((item, index) => (index === existingIndex ? { ...item, ...selected } : item));
    });
    if (isEditingReceipt && supplier.id !== supplierId) {
      setItems([]);
      setOrigin((current) => ({
        ...current,
        kind: 'manual',
        purchaseId: undefined,
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: [],
      }));
    }
    setSupplierId(supplier.id);
    setSupplierPickerOpen(false);
  };

  return {
    filteredSuppliers: receiptSupplierResults,
    receiptSupplierPickerLoading,
    receiptSupplierPickerLoadingMore,
    receiptSupplierError,
    receiptSupplierResultsOffline,
    receiptSupplierHasMore,
    loadMoreReceiptSupplierResults,
    handleRetrySupplierSearch,
    handleSelectSupplier,
  };
}
