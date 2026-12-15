import { useState, useCallback, useRef } from 'react';
import { saveDeliveryOperation } from '../../../services/deliveryOperationService';
import {
  getDeliveryOperationPaymentsSnapshot,
  getIndependentOperationId,
  projectOperationOrder,
} from '../../../services/deliveryOperationState';
import type { SyncEventType } from '../../../../../services/offline/offlineTypes';
import { resolveInitialDeliveryPayments } from '../deliveryFlowStepRules';

export function useDeliveryOperationSync(order: any, userProfileId?: string | null) {
  const [deliveryData, setDeliveryData] = useState(() => order.order_data || order);
  const [payments, setPayments] = useState<any[]>(() => resolveInitialDeliveryPayments(order));
  const operationId = getIndependentOperationId(order);
  const sourceDataRef = useRef<Record<string, any>>(order._sourceOrderData || order.order_data || order);
  const originalPaymentsRef = useRef(
    operationId
      ? getDeliveryOperationPaymentsSnapshot(sourceDataRef.current, operationId)
      : sourceDataRef.current.__sharedPaymentSnapshot ?? null
  );
  const operationPendingSyncRef = useRef(false);

  const syncOrderSnapshot = useCallback(
    (updatedData: any, newStatus?: string) => {
      if (order && typeof order === 'object') {
        if (operationId) {
          sourceDataRef.current = updatedData;
          const occurrence = projectOperationOrder(order, updatedData);
          order._sourceOrderData = updatedData;
          order.order_data = occurrence.order_data;
          order.delivery_status = occurrence.delivery_status;
          if (updatedData.status === 'fulfilled') order.status = 'fulfilled';
          setDeliveryData(occurrence.order_data);
          return occurrence.order_data;
        }
        order.order_data = updatedData;
        if (newStatus) {
          order.status = newStatus;
        }
      }
      setDeliveryData(updatedData);
      return updatedData;
    },
    [order, operationId]
  );

  const saveOperation = useCallback(
    async (
      type: SyncEventType,
      patch: Record<string, unknown>,
      nextPayments?: Array<Record<string, unknown>>
    ) => {
      if (!operationId) throw new Error('Operação não identificada.');
      const { updatedData, pendingSync } = await saveDeliveryOperation({
        orderId: String(order.id),
        operationId,
        currentData: sourceDataRef.current,
        type,
        patch,
        ...(nextPayments ? { payments: nextPayments, expectedPayments: originalPaymentsRef.current } : {}),
      });
      operationPendingSyncRef.current = pendingSync;
      return syncOrderSnapshot(updatedData);
    },
    [operationId, order.id, syncOrderSnapshot]
  );

  const canStopLocation = useCallback(
    () =>
      !operationId ||
      !userProfileId ||
      !Object.entries(sourceDataRef.current.deliveryOperations || {}).some(
        ([id, value]: [string, any]) =>
          id !== operationId &&
          ['in_progress', 'arrived', 'in_service'].includes(value?.deliveryStatus) &&
          (value?.deliveryResponsibleId === userProfileId ||
            value?.deliveryResponsibles?.some((person: any) => person.id === userProfileId))
      ),
    [operationId, userProfileId]
  );

  return {
    deliveryData,
    payments,
    setPayments,
    operationId,
    operationPendingSyncRef,
    syncOrderSnapshot,
    saveOperation,
    canStopLocation,
  };
}
