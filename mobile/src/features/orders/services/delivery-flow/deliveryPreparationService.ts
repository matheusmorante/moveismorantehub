import { supabase } from '../../../../services/supabaseClient';
import { offlineStorageService } from '../../../../services/offline/offlineStorageService';
import { OrderRepository } from '../../../../repositories/OrderRepository';
import { syncLocalOrderCaches } from '../deliveryOrderCacheSync';
import type { ConfirmedRemoteOrderSnapshot } from './deliveryFlow.types';
import {
  assertSingleFulfillmentSchedule,
  safeRecordOfflineEvent,
} from './deliveryFlowPersistence';

const BLOCKED_PREPARATION_STATUSES = new Set([
  'in_progress',
  'arrived',
  'in_service',
  'completed',
  'unattended',
]);

export const startDeliveryPreparation = async (
  orderId: string,
  currentData: Record<string, any> = {},
  confirmedRemoteSnapshot?: ConfirmedRemoteOrderSnapshot
) => {
  const now = new Date().toISOString();
  let baseData: Record<string, any> = {};
  let remoteSnapshotLoaded = false;
  let remoteDeliveryStatus: string | null = null;
  let remoteOrderSnapshot: Record<string, any> | null = null;

  if (confirmedRemoteSnapshot) {
    baseData =
      confirmedRemoteSnapshot.orderData && typeof confirmedRemoteSnapshot.orderData === 'object'
        ? confirmedRemoteSnapshot.orderData
        : {};
    remoteSnapshotLoaded = true;
    remoteDeliveryStatus = confirmedRemoteSnapshot.deliveryStatus || baseData.deliveryStatus || null;
    remoteOrderSnapshot = {
      id: orderId,
      delivery_status: confirmedRemoteSnapshot.deliveryStatus,
      order_data: baseData,
    };
  } else {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('order_data, delivery_status')
        .eq('id', orderId)
        .maybeSingle();
      if (!error && data) {
        baseData = data.order_data && typeof data.order_data === 'object' ? data.order_data : {};
        remoteSnapshotLoaded = true;
        remoteDeliveryStatus = data.delivery_status || baseData.deliveryStatus || null;
        remoteOrderSnapshot = data;
      } else if (error) {
        console.warn('[deliveryFlowService] Falha ao ler pedido antes da preparação:', error);
      }
    } catch (error) {
      console.warn('[deliveryFlowService] Falha ao ler pedido antes da preparação:', error);
    }
  }

  if (!remoteSnapshotLoaded) {
    try {
      const localOrder = await OrderRepository.getById(orderId);
      if (localOrder?.orderData) baseData = { ...baseData, ...localOrder.orderData };
    } catch {}

    for (const cacheKey of ['logistics_orders', 'assemblies_orders']) {
      try {
        const cached = await offlineStorageService.getWorkingSet<any[]>(cacheKey);
        const cachedOrder = cached?.data?.find((order) => order?.id === orderId);
        if (cachedOrder?.order_data && typeof cachedOrder.order_data === 'object') {
          baseData = { ...baseData, ...cachedOrder.order_data };
          remoteDeliveryStatus =
            cachedOrder.delivery_status ||
            cachedOrder.order_data.deliveryStatus ||
            remoteDeliveryStatus;
          break;
        }
      } catch {}
    }
  }

  const inputData = Object.fromEntries(
    Object.entries(currentData).filter(([, value]) => value !== undefined)
  );
  baseData = { ...baseData, ...inputData };

  if (remoteOrderSnapshot) {
    try {
      const [overlaidOrder] = await OrderRepository.overlayPendingLocalOrders<Record<string, any>>([
        { ...remoteOrderSnapshot, order_data: baseData },
      ]);
      if (overlaidOrder?.order_data && typeof overlaidOrder.order_data === 'object') {
        baseData = overlaidOrder.order_data;
        remoteDeliveryStatus =
          overlaidOrder.delivery_status || baseData.deliveryStatus || remoteDeliveryStatus;
      }
    } catch {}
  }

  // Never begin a whole-order preparation when fulfillment is split by item.
  assertSingleFulfillmentSchedule(baseData);

  const currentStatus = remoteDeliveryStatus || baseData.deliveryStatus;
  if (BLOCKED_PREPARATION_STATUSES.has(String(currentStatus || ''))) {
    return { updatedData: baseData };
  }

  if (baseData.deliveryPreparationStartedAt) return { updatedData: baseData };

  const preparationStartedAt = baseData.deliveryPreparationStartedAt || now;
  const updatedData = { ...baseData, deliveryPreparationStartedAt: preparationStartedAt };

  await syncLocalOrderCaches(orderId, updatedData);
  await safeRecordOfflineEvent('DELIVERY_START_PREPARATION', 'order', orderId, {
    deliveryPreparationStartedAt: preparationStartedAt,
  });

  return { updatedData };
};
