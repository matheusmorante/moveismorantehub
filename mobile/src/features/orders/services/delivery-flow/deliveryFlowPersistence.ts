import { supabase } from '../../../../services/supabaseClient';
import { offlineSyncManager } from '../../../../services/offline/offlineSyncManager';
import { connectivityService } from '../../../../services/offline/connectivityService';
import type { SyncEvent, SyncEventType } from '../../../../services/offline/offlineTypes';
import { hasSeparateFulfillments } from '../../../../../../shared-utils/fulfillmentScheduleGuard';
import { syncLocalOrderCaches } from '../deliveryOrderCacheSync';

export type OfflineQueueAttempt = 'not-offline' | 'saved' | 'failed';

export const tryRecordOfflineEvent = async (
  type: SyncEventType,
  entityType: SyncEvent['entityType'],
  entityId: string,
  payload: any
) => {
  try {
    await offlineSyncManager.recordEvent(type, entityType, entityId, payload);
    return true;
  } catch (err) {
    console.warn(`[deliveryFlowService] Falha não impeditiva ao registrar evento offline (${type}):`, err);
    return false;
  }
};

export const safeRecordOfflineEvent = async (
  type: SyncEventType,
  entityType: SyncEvent['entityType'],
  entityId: string,
  payload: any
): Promise<void> => {
  await tryRecordOfflineEvent(type, entityType, entityId, payload);
};

export const recordDeliveryEventBeforeRemoteWhenOffline = async (
  type: SyncEventType,
  entityId: string,
  payload: Record<string, unknown>
): Promise<OfflineQueueAttempt> => {
  if (!connectivityService.explicitlyOffline) return 'not-offline';
  return (await tryRecordOfflineEvent(type, 'order', entityId, payload)) ? 'saved' : 'failed';
};

export const assertSingleFulfillmentSchedule = (data: Record<string, any>) => {
  if (hasSeparateFulfillments(data.shipping?.scheduling, data.items)) {
    throw new Error('Selecione uma operação do pedido para realizar a entrega separadamente.');
  }
};

interface OfflineAwareStepPersistParams {
  orderId: string;
  eventType: SyncEventType;
  payload: Record<string, unknown>;
  updatedData: Record<string, any>;
  dbUpdate: Record<string, unknown>;
  warnMessage: string;
}

export const persistOfflineAwareDeliveryStep = async ({
  orderId,
  eventType,
  payload,
  updatedData,
  dbUpdate,
  warnMessage,
}: OfflineAwareStepPersistParams) => {
  const offlineQueueAttempt = await recordDeliveryEventBeforeRemoteWhenOffline(
    eventType,
    orderId,
    payload
  );

  if (offlineQueueAttempt !== 'saved') {
    try {
      await supabase.from('orders').update(dbUpdate).eq('id', orderId);
    } catch (dbErr) {
      console.warn(warnMessage, dbErr);
    }
  }

  await syncLocalOrderCaches(orderId, updatedData);
  if (offlineQueueAttempt === 'not-offline') {
    await safeRecordOfflineEvent(eventType, 'order', orderId, payload);
  }
};
