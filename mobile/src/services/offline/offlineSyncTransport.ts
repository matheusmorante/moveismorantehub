import { supabase } from '../supabaseClient';
import { offlineStorageService } from './offlineStorageService';
import { sendOrderDirectFallback, type RpcResult } from './offlineOrderDirectFallback';
import {
  attachDeliveryOperationStates,
  type DeliveryOperationEvent,
} from '../../features/orders/services/deliveryOperationState';
import type { ConflictReasonCode, SyncQueueItem } from './offlineTypes';

interface WorkingSetOrderRecord extends Record<string, unknown> {
  id?: unknown;
  status?: string;
  delivery_status?: string | null;
  deliveryStatus?: unknown;
  order_data?: Record<string, unknown>;
}

interface RpcInvoker {
  rpc?: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>;
}

const SYNC_REQUEST_TIMEOUT_MS = 15000;

const KNOWN_CONFLICT_REASONS: ConflictReasonCode[] = [
  'VERSION_CONFLICT',
  'ORDER_ALREADY_COMPLETED',
  'ORDER_CANCELLED',
  'ENTITY_NOT_FOUND',
  'PERMISSION_DENIED',
  'BUSINESS_RULE_REJECTED',
  'NETWORK_ERROR',
  'UNSUPPORTED_OPERATION',
];

export function withSyncTimeout<T>(
  promise: Promise<T>,
  ms = SYNC_REQUEST_TIMEOUT_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('SYNC_NETWORK_TIMEOUT'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export const isConflictReason = (value: unknown): value is ConflictReasonCode =>
  typeof value === 'string' && KNOWN_CONFLICT_REASONS.includes(value as ConflictReasonCode);

export const resolveServerVersion = (result: RpcResult, fallback: number): number => {
  const serverOrderData = result.server_state?.order_data;
  const version = Number(
    result.server_version ??
      result.server_state?.version ??
      (serverOrderData && typeof serverOrderData === 'object'
        ? (serverOrderData as Record<string, unknown>).syncVersion
        : undefined),
  );
  return Number.isFinite(version) ? version : fallback;
};

export const isMissingRpcError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: unknown; message?: unknown };
  const code = String(errObj.code || '');
  const message = String(errObj.message || '');
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /sync_entity_operation|could not find the function/i.test(message)
  );
};

export const getOperationPatchId = (patch: unknown): string | undefined => {
  if (!patch || typeof patch !== 'object') return undefined;
  const opId = (patch as { operationId?: unknown }).operationId;
  return typeof opId === 'string' && opId ? opId : undefined;
};

export async function sendOfflineSyncItem(item: SyncQueueItem): Promise<RpcResult> {
  const operationEvent = item.payload.order_data_patch as unknown as
    | DeliveryOperationEvent
    | undefined;
  const rpcClient = supabase as unknown as RpcInvoker;

  if (item.entityType === 'order' && operationEvent?.operationId && typeof rpcClient.rpc === 'function') {
    const { data, error } = await rpcClient.rpc('apply_order_delivery_operation_with_state', {
      p_order_id: item.entityId,
      p_operation_id: operationEvent.operationId,
      p_event_id: item.idempotencyKey,
      p_event_type: item.payload.event_type,
      p_expected_revision: operationEvent.expectedOperationRevision,
      p_patch: operationEvent.operationPatch,
      p_expected_payments: operationEvent.expectedPayments ?? null,
      p_payments: operationEvent.payments ?? null,
    });
    if (error) throw error;
    if (!data || typeof data !== 'object') {
      throw new Error('Resposta inválida da operação de entrega.');
    }
    return data as RpcResult;
  }

  if (typeof rpcClient.rpc === 'function') {
    const { data, error } = await rpcClient.rpc('sync_entity_operation', {
      p_entity_type: item.entityType,
      p_entity_id: item.entityId,
      p_operation: item.operation,
      p_expected_version: item.expectedVersion,
      p_idempotency_key: item.idempotencyKey,
      p_payload: item.payload,
    });
    if (!error) {
      if (!data || typeof data !== 'object') {
        throw new Error('Resposta inválida de sincronização.');
      }
      return data as RpcResult;
    }
    if (!isMissingRpcError(error) || item.entityType !== 'order') {
      throw error;
    }
  }

  if (item.entityType === 'order') {
    return sendOrderDirectFallback(item);
  }

  return { success: false, reason: 'UNSUPPORTED_OPERATION' };
}

export async function hydrateOperationFallbackServerState(
  entityId: string,
  result: RpcResult,
): Promise<RpcResult> {
  const { data, error } = await withSyncTimeout(
    Promise.resolve(
      supabase
        .from('orders')
        .select(
          'id,status,version,order_data,order_delivery_operations(appointment_id,revision,state),order_payments(payment_index,payment_method,amount,fee,fee_type,status,installments,paid_at)',
        )
        .eq('id', entityId)
        .maybeSingle(),
    ),
  );
  if (error) throw error;
  return data ? { ...result, server_state: attachDeliveryOperationStates(data) } : result;
}

export async function updateWorkingSetsFromServerOrder(
  entityId: string,
  status: string,
  orderData: Record<string, unknown>,
): Promise<void> {
  // Sincronizar também working sets em AsyncStorage para que Cronograma, Operações e Montagens reflitam o estado do servidor
  for (const cacheKey of ['logistics_orders', 'assemblies_orders']) {
    try {
      const cached = await offlineStorageService.getWorkingSet<WorkingSetOrderRecord[]>(cacheKey);
      if (Array.isArray(cached?.data) && cached.data.length > 0) {
        let changed = false;
        const nextData = cached.data.map((ord) => {
          if (ord?.id === entityId) {
            changed = true;
            return {
              ...ord,
              status,
              delivery_status: (orderData.deliveryStatus as string | undefined) ?? null,
              deliveryStatus: orderData.deliveryStatus,
              order_data: orderData,
            };
          }
          return ord;
        });
        if (changed) {
          await offlineStorageService.cacheWorkingSet(cacheKey, nextData);
        }
      }
    } catch (error) {
      console.warn(`[OfflineSync] Falha ao atualizar working set ${cacheKey}:`, error);
    }
  }
}
