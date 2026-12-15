import { useRef, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import type Order from '../../../../types/order.type';
import { actionsMap, buttons } from '../../OrderActions/orderActionsConfig';
import { persistOrderHistoryActionClick } from '../utils/orderHistoryActionTracking';
import { loadCompleteOrder } from '@/pages/utils/orderDetailsLoader';
import { canCancelOrderDirectly } from '@/pages/utils/orderStatusTransitionRules';
import type { OrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeRules';
import type { createOrderHistoryOperations } from './useOrderHistoryOperations';

interface UseOrderHistoryActionsParams {
  ordersForCurrentQuery: Order[];
  setOrders: Dispatch<SetStateAction<Order[]>>;
  operations: ReturnType<typeof createOrderHistoryOperations>;
  openReturnFulfillment: (order: Order) => void;
  openReturnCancellation: (order: Order) => void;
  setFiscalBadgeStatusByOrderId: Dispatch<SetStateAction<Partial<Record<string, OrderFiscalBadgeStatuses>>>>;
  setFiscalBadgeLoadingByOrderId: Dispatch<SetStateAction<Partial<Record<string, boolean>>>>;
}

/** Centraliza atualizações de status, disparos de ações comerciais e marcação local de badges fiscais. */
export function useOrderHistoryActions({
  ordersForCurrentQuery,
  setOrders,
  operations,
  openReturnFulfillment,
  openReturnCancellation,
  setFiscalBadgeStatusByOrderId,
  setFiscalBadgeLoadingByOrderId,
}: UseOrderHistoryActionsParams) {
  const fiscalBadgeRefreshVersionByOrderId = useRef<Record<string, number>>({});
  const directSendActionsInFlight = useRef(new Set<string>());

  const bumpFiscalBadgeRefreshVersion = (orderId: string) => {
    const nextVersion = (fiscalBadgeRefreshVersionByOrderId.current[orderId] || 0) + 1;
    fiscalBadgeRefreshVersionByOrderId.current[orderId] = nextVersion;
    return nextVersion;
  };

  const markFiscalDocumentAuthorized = (
    orderId: string,
    environment: 1 | 2,
    documentId: string
  ) => {
    setFiscalBadgeStatusByOrderId((previous) => {
      const current = previous[orderId] || {
        production: 'not_issued' as const,
        homologation: 'not_issued' as const,
      };
      return {
        ...previous,
        [orderId]:
          environment === 2
            ? { ...current, homologation: 'issued', homologationDocumentId: documentId }
            : { ...current, production: 'issued', productionDocumentId: documentId },
      };
    });
    setFiscalBadgeLoadingByOrderId((previous) => ({ ...previous, [orderId]: false }));
  };

  const handleStatusUpdate = async (
    id: string,
    newStatus: Order['status'],
    options?: { productionConfirmed?: boolean; isCurrent?: () => boolean }
  ): Promise<boolean> => {
    const summary = ordersForCurrentQuery.find((order) => order.id === id);
    if (!summary) return false;
    let currentOrder: Order;
    try {
      currentOrder = await loadCompleteOrder(summary);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Não foi possível carregar o pedido.');
      return false;
    }
    if (options?.isCurrent?.() === false) return false;
    if (currentOrder.orderType === 'return' && currentOrder.status === 'fulfilled' && newStatus === 'fulfilled') {
      return false;
    }
    if (currentOrder.status === 'draft') {
      toast.warning(
        'Pedidos em rascunho devem ter seu cadastro finalizado através do formulário para serem agendados.'
      );
      return false;
    }
    if (currentOrder.status === 'cancelled' && newStatus !== 'cancelled') {
      toast.warning('Pedido cancelado não pode ser reaberto. Duplique-o para criar uma nova venda.');
      return false;
    }
    if (currentOrder.orderType === 'return' && currentOrder.status === 'scheduled' && newStatus === 'cancelled') {
      openReturnCancellation(currentOrder);
      return false;
    }
    if (newStatus === 'cancelled' && !canCancelOrderDirectly(currentOrder)) {
      toast.warning(
        'A mercadoria já saiu para entrega ou foi retirada. Registre uma devolução para reverter a operação.'
      );
      return false;
    }
    if (currentOrder.orderType === 'return' && currentOrder.status === 'fulfilled' && newStatus === 'cancelled') {
      toast.warning('Uma devolução concluída não pode ser cancelada ou desfeita.');
      return false;
    }
    if (currentOrder.orderType === 'return' && currentOrder.status === 'scheduled' && newStatus === 'fulfilled') {
      openReturnFulfillment(currentOrder);
      return false;
    }
    if (newStatus !== 'cancelled') {
      return operations.commitStatusUpdate(currentOrder, newStatus, options);
    }

    bumpFiscalBadgeRefreshVersion(id);
    setFiscalBadgeLoadingByOrderId((previous) => ({ ...previous, [id]: true }));
    try {
      return await operations.commitStatusUpdate(currentOrder, newStatus, options);
    } catch (error) {
      console.error('[useOrderHistory] Erro inesperado ao cancelar o pedido.', error);
      return false;
    } finally {
      setFiscalBadgeLoadingByOrderId((previous) => ({ ...previous, [id]: false }));
    }
  };

  const handleAction = async (actionKey: string, order: Order) => {
    if (actionKey === 'issueNfe' || actionKey === 'ISSUE_NFE') return;
    const directSendKey =
      actionKey === 'sendCustomerOrderDirectApi' && order.id ? String(order.id) : null;
    if (directSendKey && directSendActionsInFlight.current.has(directSendKey)) return;
    if (directSendKey) directSendActionsInFlight.current.add(directSendKey);

    try {
      order = await loadCompleteOrder(order);
      if (actionKey === 'retryOrderFiscalCancellation') {
        await operations.retryFiscalCancellation(order);
        return;
      }
      if (actionKey.startsWith('retryOrderFiscalCancellation:')) {
        await operations.retryFiscalCancellation(order, actionKey.split(':')[1]);
        return;
      }
      if (actionKey === 'undoReturn') {
        openReturnCancellation(order);
        return;
      }

      const actionDef = buttons.find((b) => b.key === actionKey);
      if (actionDef && order.id) {
        sessionStorage.setItem('order', JSON.stringify(order));
        const actionResult = actionsMap[actionDef.action](order);
        if (actionKey === 'duplicateOrder' || actionKey === 'generateSaleFromBudget') return;

        await persistOrderHistoryActionClick(actionKey, order.id, order, setOrders);
        if (directSendKey) await actionResult;
      }
    } finally {
      if (directSendKey) directSendActionsInFlight.current.delete(directSendKey);
    }
  };

  return {
    markFiscalDocumentAuthorized,
    handleStatusUpdate,
    handleAction,
  };
}
