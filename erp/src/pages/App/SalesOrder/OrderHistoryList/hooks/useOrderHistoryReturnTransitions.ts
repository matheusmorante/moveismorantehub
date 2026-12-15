import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import type Order from '../../../../types/order.type';
import { confirmReturnOrderCancellation, confirmReturnOrderFulfillment } from '../../../../utils/orderMutation/orderUpdateService';
import { isIdentifiedTestArtifact } from '../../../../../../../shared-utils/testing/testArtifactPolicy';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  getReturnCancellationFormValues,
  getReturnFulfillmentFormValues,
  ReturnCancellationUnconfirmedError,
  returnCancellationFormSchema,
  type ReturnCancellationValues,
  ReturnFulfillmentUnconfirmedError,
  returnFulfillmentFormSchema,
  type ReturnFulfillmentValues,
} from '../../../../../../../shared-utils/returnFormSchemas';
import {
  automaticallyTransmitReturnFiscalDocuments,
  getAutomaticReturnFiscalEmissionNotice,
} from '../../../FiscalDocuments/services/automaticReturnFiscalEmissionService';

interface UseOrderHistoryReturnTransitionsParams {
  ordersForCurrentQuery: Order[];
  setOrders: Dispatch<SetStateAction<Order[]>>;
  refresh: () => Promise<void>;
}

/** Gerencia transições de recebimento e cancelamento de devoluções com validação Zod e idempotência. */
export function useOrderHistoryReturnTransitions({
  ordersForCurrentQuery,
  setOrders,
  refresh,
}: UseOrderHistoryReturnTransitionsParams) {
  const [pendingReturnFulfillment, setPendingReturnFulfillment] = useState<Order | null>(null);
  const returnFulfillmentForm = useZodForm(
    returnFulfillmentFormSchema,
    getReturnFulfillmentFormValues(pendingReturnFulfillment ?? {})
  );
  const pendingReturnOwner = useRef(pendingReturnFulfillment);
  pendingReturnOwner.current = pendingReturnFulfillment;

  const [pendingReturnCancellation, setPendingReturnCancellation] = useState<Order | null>(null);
  const returnCancellationForm = useZodForm(
    returnCancellationFormSchema,
    getReturnCancellationFormValues(pendingReturnCancellation ?? {})
  );
  const pendingReturnCancellationOwner = useRef(pendingReturnCancellation);
  pendingReturnCancellationOwner.current = pendingReturnCancellation;

  const returnTransitionInFlight = useRef(false);
  const [returnTransitionBusy, setReturnTransitionBusy] = useState(false);
  const blockedReturnTransitions = useRef(new Map<string, Error>());
  const returnHistoryActive = useRef(true);

  useEffect(() => {
    returnHistoryActive.current = true;
    return () => {
      returnHistoryActive.current = false;
    };
  }, []);

  const handleAutomaticallyFulfilledOrder = useCallback(
    async (order: Order) => {
      const orderType = String(
        order.orderType ||
          (order as any).order_type ||
          (order as any).order_data?.orderType ||
          (order as any).order_data?.order_type ||
          ''
      ).toLowerCase();
      if (orderType !== 'return' || !order.id || isIdentifiedTestArtifact(order)) return;

      void refresh();
      try {
        const result = await automaticallyTransmitReturnFiscalDocuments(order.id);
        const notice = getAutomaticReturnFiscalEmissionNotice(result);
        if (notice) toast[notice.tone](notice.message);
      } catch (error: unknown) {
        console.error('Devolução concluída; emissão fiscal automática pendente:', error);
        toast.warning(
          'O recebimento da devolução comercial foi confirmado. A emissão fiscal precisa ser conferida na área fiscal.'
        );
      } finally {
        void refresh();
      }
    },
    [refresh]
  );

  const openReturnFulfillment = useCallback((order: Order) => {
    pendingReturnCancellationOwner.current = null;
    setPendingReturnCancellation(null);
    pendingReturnOwner.current = order;
    setPendingReturnFulfillment(order);
  }, []);

  const openReturnCancellation = useCallback((order: Order) => {
    pendingReturnOwner.current = null;
    setPendingReturnFulfillment(null);
    pendingReturnCancellationOwner.current = order;
    setPendingReturnCancellation(order);
  }, []);

  const confirmReturnFulfillment = async (
    input: ReturnFulfillmentValues,
    stillCurrent: () => boolean = () => true
  ): Promise<boolean> => {
    const order = pendingReturnOwner.current;
    if (!order || returnTransitionInFlight.current) return false;
    const blocked = blockedReturnTransitions.current.get(order.id || '');
    if (blocked) throw blocked;
    returnTransitionInFlight.current = true;
    setReturnTransitionBusy(true);
    let accepting = true;
    const isCurrent = () =>
      accepting && returnHistoryActive.current && pendingReturnOwner.current === order && stillCurrent();
    try {
      return await returnFulfillmentForm.validateAndRun(
        input,
        async (values) => {
          if (!isCurrent()) return false;
          const latest = ordersForCurrentQuery.find((item) => item.id === values.orderId);
          if (latest && (latest.status !== 'scheduled' || (order.updatedAt && latest.updatedAt !== order.updatedAt))) {
            throw new Error('A devolução comercial mudou. Atualize o histórico antes de confirmar o recebimento.');
          }
          const receipt = await withTimeout(
            confirmReturnOrderFulfillment(values, order, isCurrent),
            35000,
            null,
            'devolucao:aguardar-confirmacao-comercial'
          );
          if (!receipt) throw new ReturnFulfillmentUnconfirmedError();
          if (!isCurrent()) {
            throw Object.assign(
              new Error('O recebimento foi confirmado em outro contexto. Atualize o histórico da devolução comercial.'),
              { requiresRefresh: true }
            );
          }
          const confirmedOrder = { ...order, ...receipt.order_data, id: receipt.id, updatedAt: receipt.updated_at };
          setOrders((previous) =>
            previous.map((item) =>
              item.id === receipt.id ? { ...item, ...receipt.order_data, id: receipt.id, updatedAt: receipt.updated_at } : item
            )
          );
          toast.success(
            values.returnMethod === 'store_collection'
              ? 'Coleta da devolução comercial confirmada.'
              : 'Recebimento da devolução comercial confirmado.'
          );
          if (!isIdentifiedTestArtifact(confirmedOrder)) void handleAutomaticallyFulfilledOrder(confirmedOrder);
          pendingReturnOwner.current = null;
          setPendingReturnFulfillment(null);
          return true;
        },
        (errors) => {
          throw new Error(Object.values(flattenFormErrors(errors))[0] || 'Confira a confirmação da devolução comercial.');
        }
      );
    } catch (error) {
      const cause = error as { uncertain?: boolean; requiresRefresh?: boolean; code?: string };
      const failure =
        error instanceof Error
          ? error
          : Object.assign(
              new Error(
                cause?.code === '42501'
                  ? 'Você não tem permissão para confirmar o recebimento desta devolução comercial.'
                  : 'Não foi possível confirmar o recebimento da devolução comercial. Confira os dados e tente novamente.'
              ),
              { cause: error }
            );
      if (cause?.uncertain || cause?.requiresRefresh) {
        blockedReturnTransitions.current.set(order.id || '', failure);
        if (returnHistoryActive.current && pendingReturnOwner.current !== order) {
          toast.warning(
            cause.requiresRefresh
              ? 'O recebimento de outra devolução comercial foi confirmado. Atualize o histórico e confira a emissão fiscal antes de repetir qualquer operação.'
              : 'Não foi possível confirmar outra devolução comercial. Consulte o histórico antes de repetir.'
          );
        }
      }
      throw failure;
    } finally {
      accepting = false;
      returnTransitionInFlight.current = false;
      if (returnHistoryActive.current) setReturnTransitionBusy(false);
    }
  };

  const confirmReturnCancellation = async (
    input: ReturnCancellationValues,
    stillCurrent: () => boolean = () => true
  ): Promise<boolean> => {
    const order = pendingReturnCancellationOwner.current;
    if (!order || returnTransitionInFlight.current) return false;
    const blocked = blockedReturnTransitions.current.get(order.id || '');
    if (blocked) throw blocked;
    returnTransitionInFlight.current = true;
    setReturnTransitionBusy(true);
    let accepting = true;
    const isCurrent = () =>
      accepting &&
      returnHistoryActive.current &&
      pendingReturnCancellationOwner.current === order &&
      stillCurrent();
    try {
      return await returnCancellationForm.validateAndRun(
        input,
        async (values) => {
          if (!isCurrent()) return false;
          const latest = ordersForCurrentQuery.find((item) => item.id === values.orderId);
          if (latest && (latest.status !== 'scheduled' || latest.updatedAt !== values.expectedUpdatedAt)) {
            throw new Error('A devolução comercial mudou. Atualize o histórico antes de confirmar o cancelamento.');
          }
          const receipt = await withTimeout(
            confirmReturnOrderCancellation(values, order, isCurrent),
            35000,
            null,
            'devolucao:aguardar-cancelamento-comercial'
          );
          if (!receipt) throw new ReturnCancellationUnconfirmedError();
          if (!isCurrent()) {
            throw Object.assign(
              new Error('O cancelamento foi confirmado em outro contexto. Atualize o histórico da devolução comercial.'),
              { requiresRefresh: true }
            );
          }
          setOrders((previous) =>
            previous.map((item) =>
              item.id === receipt.id ? { ...item, ...receipt.order_data, id: receipt.id, updatedAt: receipt.updated_at } : item
            )
          );
          toast.success('Cancelamento da devolução comercial confirmado.');
          pendingReturnCancellationOwner.current = null;
          setPendingReturnCancellation(null);
          return true;
        },
        (errors) => {
          throw new Error(Object.values(flattenFormErrors(errors))[0] || 'Confira o cancelamento da devolução comercial.');
        }
      );
    } catch (error) {
      const cause = error as { uncertain?: boolean; requiresRefresh?: boolean; code?: string };
      const failure =
        error instanceof Error
          ? error
          : Object.assign(
              new Error(
                cause?.code === '42501'
                  ? 'Você não tem permissão para cancelar esta devolução comercial.'
                  : 'Não foi possível cancelar a devolução comercial. Confira os dados e tente novamente.'
              ),
              { cause: error }
            );
      if (cause?.uncertain || cause?.requiresRefresh) {
        blockedReturnTransitions.current.set(order.id || '', failure);
        if (returnHistoryActive.current && pendingReturnCancellationOwner.current !== order) {
          toast.warning(
            'O resultado do cancelamento de outra devolução comercial precisa ser conferido. Consulte o histórico antes de repetir.'
          );
        }
      }
      throw failure;
    } finally {
      accepting = false;
      returnTransitionInFlight.current = false;
      if (returnHistoryActive.current) setReturnTransitionBusy(false);
    }
  };

  return {
    pendingReturnFulfillment,
    returnFulfillmentBusy: returnTransitionBusy,
    confirmReturnFulfillment,
    cancelReturnFulfillment: () => {
      if (!returnTransitionInFlight.current) {
        pendingReturnOwner.current = null;
        setPendingReturnFulfillment(null);
      }
    },
    pendingReturnCancellation,
    returnCancellationBusy: returnTransitionBusy,
    confirmReturnCancellation,
    cancelReturnCancellation: () => {
      if (!returnTransitionInFlight.current) {
        pendingReturnCancellationOwner.current = null;
        setPendingReturnCancellation(null);
      }
    },
    openReturnFulfillment,
    openReturnCancellation,
    returnTransitionInFlightRef: returnTransitionInFlight as MutableRefObject<boolean>,
  };
}
