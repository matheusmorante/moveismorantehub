import { useState, useEffect, useMemo, useCallback, type SetStateAction } from 'react';
import { hashKey, useQuery, useQueryClient } from '@tanstack/react-query';
import Order from '../../../../types/order.type';
import {
  subscribeToOrderChanges,
  fetchOrdersPage,
} from '../../../../utils/orderHistoryService';
import { shouldRetryOrderRead } from '../utils/orderHistoryQueryRetry';
import { useWindowSize } from '../../../../../hooks/useWindowSize';
import { createOrderHistoryOperations } from './useOrderHistoryOperations';
import { useOrderHistorySelection } from './useOrderHistorySelection';
import { useOrderHistoryActions } from './useOrderHistoryActions';
import { useOrderHistoryReturnTransitions } from './useOrderHistoryReturnTransitions';
import { fetchOrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeService';
import type { OrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeRules';
import { shouldClearQueryListSnapshot } from '@/pages/utils/shared/queryListSnapshot';

const CARD_VIEW_BREAKPOINT = 1024;
const EMPTY_ORDERS: Order[] = [];

export const useOrderHistory = (filters?: any) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const filterKey = hashKey([filters]);
  const [pagination, setPagination] = useState({ filterKey, page: 1 });
  const currentPage = pagination.filterKey === filterKey ? pagination.page : 1;
  if (pagination.filterKey !== filterKey) {
    setPagination({ filterKey, page: 1 });
  }
  const setCurrentPage = useCallback((update: SetStateAction<number>) => {
    setPagination((previous) => {
      if (previous.filterKey !== filterKey) return previous;
      const page = typeof update === 'function' ? update(previous.page) : update;
      return page === previous.page ? previous : { filterKey, page };
    });
  }, [filterKey]);

  const itemsPerPage = 15;
  const {
    selectedOrders,
    setSelectedOrders,
    toggleSelection,
    selectAll: selectCurrentPage,
    clearSelection,
  } = useOrderHistorySelection();
  const setItemsPerPage = useCallback((_size: number) => {
    setCurrentPage(1);
    setSelectedOrders([]);
  }, [setCurrentPage, setSelectedOrders]);

  const [ordersSnapshotQueryKey, setOrdersSnapshotQueryKey] = useState<string | null>(null);
  const [totalDatabaseItems, setTotalDatabaseItems] = useState(0);
  const [fiscalBadgeStatusByOrderId, setFiscalBadgeStatusByOrderId] = useState<
    Partial<Record<string, OrderFiscalBadgeStatuses>>
  >({});
  const [fiscalBadgeLoadingByOrderId, setFiscalBadgeLoadingByOrderId] = useState<
    Partial<Record<string, boolean>>
  >({});

  const { width } = useWindowSize();
  const isMobile = width < CARD_VIEW_BREAKPOINT;
  const isCardView =
    isMobile ||
    (typeof window !== 'undefined' &&
      (window.location.search.includes('auth_email') ||
        window.location.pathname.includes('/mobile') ||
        Boolean((window as any).ReactNativeWebView)));

  const queryClient = useQueryClient();
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ['orders'] }), [queryClient]);

  const {
    data: pageOrdersData,
    isLoading: queryLoading,
    error: queryError,
  } = useQuery({
    queryKey: ['orders', filters, currentPage, itemsPerPage],
    queryFn: async ({ signal }) => {
      const result = await fetchOrdersPage(currentPage, itemsPerPage, filters, { throwOnError: true, signal });
      const { orders: pageOrders, total } = result;
      const orderIds = pageOrders.map((order) => order.id).filter((id): id is string => Boolean(id));
      const fiscalStatuses: Record<string, OrderFiscalBadgeStatuses> = {};
      const badgeBatches = Array.from(
        { length: Math.ceil(orderIds.length / 30) },
        (_, index) => orderIds.slice(index * 30, (index + 1) * 30)
      );
      const badgeResults = await Promise.allSettled(
        badgeBatches.map((ids) => fetchOrderFiscalBadgeStatuses(ids))
      );
      badgeResults.forEach((res) => {
        if (res.status === 'fulfilled') Object.assign(fiscalStatuses, res.value);
      });
      if (badgeResults.some((res) => res.status === 'rejected')) {
        console.error('[useOrderHistory] Não foi possível carregar o status fiscal dos pedidos.');
      }
      return { orders: pageOrders, total, fiscalStatuses };
    },
    retry: shouldRetryOrderRead,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  const currentOrdersQueryKey = hashKey([filters, currentPage, itemsPerPage]);
  const failedWithoutCurrentData = shouldClearQueryListSnapshot(pageOrdersData, queryError);
  const snapshotMatchesCurrentQuery = ordersSnapshotQueryKey === currentOrdersQueryKey;
  const loadingCurrentQuery =
    !snapshotMatchesCurrentQuery && (queryLoading || pageOrdersData !== undefined);
  const ordersForCurrentQuery =
    failedWithoutCurrentData || !snapshotMatchesCurrentQuery ? EMPTY_ORDERS : orders;

  useEffect(() => {
    if (pageOrdersData) {
      setOrders(pageOrdersData.orders);
      setOrdersSnapshotQueryKey(currentOrdersQueryKey);
      setTotalDatabaseItems(pageOrdersData.total);
      setFiscalBadgeStatusByOrderId(pageOrdersData.fiscalStatuses);
      setLoading(false);
    } else if (queryLoading) {
      setLoading(true);
    } else if (failedWithoutCurrentData) {
      setOrders([]);
      setTotalDatabaseItems(0);
      setFiscalBadgeStatusByOrderId({});
      setLoading(false);
    }
  }, [pageOrdersData, queryLoading, queryError, failedWithoutCurrentData, currentOrdersQueryKey]);

  useEffect(() => {
    const unsub = subscribeToOrderChanges(() => {
      refresh();
    });
    return () => unsub();
  }, [refresh]);

  useEffect(() => {
    setSelectedOrders([]);
  }, [filterKey, setSelectedOrders]);

  const filteredOrders = ordersForCurrentQuery;
  const totalItems = failedWithoutCurrentData ? 0 : totalDatabaseItems || filteredOrders.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));

  useEffect(() => {
    if (queryError) return;
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [queryError, setCurrentPage, totalPages]);

  const operations = useMemo(
    () =>
      createOrderHistoryOperations({
        orders: ordersForCurrentQuery,
        setOrders,
        selectedOrders,
        setSelectedOrders,
        setLoading,
        refresh,
      }),
    [ordersForCurrentQuery, selectedOrders, setSelectedOrders, refresh]
  );

  const returnTransitions = useOrderHistoryReturnTransitions({
    ordersForCurrentQuery,
    setOrders,
    refresh,
  });

  const { markFiscalDocumentAuthorized, handleStatusUpdate, handleAction } = useOrderHistoryActions({
    ordersForCurrentQuery,
    setOrders,
    operations,
    openReturnFulfillment: returnTransitions.openReturnFulfillment,
    openReturnCancellation: returnTransitions.openReturnCancellation,
    setFiscalBadgeStatusByOrderId,
    setFiscalBadgeLoadingByOrderId,
  });

  return {
    orders: filteredOrders,
    fiscalBadgeStatusByOrderId,
    fiscalBadgeLoadingByOrderId,
    totalItems,
    currentPage,
    itemsPerPage,
    totalPages,
    setCurrentPage,
    setItemsPerPage,
    isMobile,
    isCardView,
    loading: loading || loadingCurrentQuery,
    error: queryError,
    handleDelete: operations.handleDelete,
    handleRestore: operations.handleRestore,
    handlePermanentDelete: operations.handlePermanentDelete,
    handleAction,
    handleStatusUpdate,
    pendingReturnFulfillment: returnTransitions.pendingReturnFulfillment,
    returnFulfillmentBusy: returnTransitions.returnFulfillmentBusy,
    confirmReturnFulfillment: returnTransitions.confirmReturnFulfillment,
    cancelReturnFulfillment: returnTransitions.cancelReturnFulfillment,
    pendingReturnCancellation: returnTransitions.pendingReturnCancellation,
    returnCancellationBusy: returnTransitions.returnCancellationBusy,
    confirmReturnCancellation: returnTransitions.confirmReturnCancellation,
    cancelReturnCancellation: returnTransitions.cancelReturnCancellation,
    selectedOrders,
    toggleSelection,
    selectAll: () => selectCurrentPage(filteredOrders),
    clearSelection,
    handleBulkTrash: operations.handleBulkTrash,
    handleBulkRestore: operations.handleBulkRestore,
    handleBulkPermanentDelete: operations.handleBulkPermanentDelete,
    handleDeleteDrafts: operations.handleBulkPermanentDelete,
    handleStockCheckUpdate: operations.handleStockCheckUpdate,
    refresh,
    markFiscalDocumentAuthorized,
  };
};
