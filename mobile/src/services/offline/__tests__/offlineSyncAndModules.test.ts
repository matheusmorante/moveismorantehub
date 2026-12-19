import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Alert: { alert: vi.fn() },
  Platform: { OS: 'web' },
}));

const uploadDeliveryProofMock = vi.hoisted(() =>
  vi.fn(async () => 'https://storage.test/delivery-proofs/proof.png')
);

vi.mock('../../../features/orders/services/deliveryProofUploadService', () => ({
  uploadDeliveryProof: uploadDeliveryProofMock,
}));

const state = vi.hoisted(() => ({
  connected: false,
  activeSessionUserId: 'user-driver-1' as string | null,
  rpcError: null as any,
  rpcData: null as any,
  ordersById: {} as Record<string, any>,
  receiptsById: {} as Record<string, any>,
  calendarInserted: [] as any[],
  calendarRemoteRows: [] as any[],
  deletedRemoteInventoryIds: [] as string[],
  failNextOrderUpdate: false,
  failAfterOrderCommit: false,
  failOperationId: '' as string,
}));

vi.mock('../connectivityService', () => ({
  connectivityService: {
    get connected() {
      return state.connected;
    },
    set connected(val: boolean) {
      state.connected = val;
    },
    get explicitlyOffline() {
      return !state.connected;
    },
    initialize: vi.fn(),
    subscribe: vi.fn(() => () => {}),
    checkConnection: vi.fn(async () => state.connected),
  },
}));

vi.mock('../../supabaseClient', () => ({
  MASTER_DEFAULT_PROFILE: { email: 'admin@morantehub.test', fullName: 'Admin' },
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: {
          session: state.activeSessionUserId
            ? { user: { id: state.activeSessionUserId } }
            : null,
        },
      })),
    },
    rpc: vi.fn(async (fnName: string, args: any) => {
      if (state.rpcError) {
        return { data: null, error: state.rpcError };
      }
      if (fnName === 'claim_inventory_audit_submission') {
        return {
          data: { auditId: args.p_audit_id, status: 'claimed' },
          error: null,
        };
      }
      if (fnName === 'apply_order_delivery_operation') {
        if (state.failOperationId === args.p_operation_id) return { data: null, error: new Error('Conexão interrompida') };
        const current = state.ordersById[args.p_order_id];
        const operations = current.order_data.deliveryOperations || {};
        const previous = operations[args.p_operation_id] || { revision: 0 };
        if (previous.revision !== args.p_expected_revision) return { data: {
          success: false, reason: 'VERSION_CONFLICT', server_state: current, server_version: current.version,
        }, error: null };
        const updated = { ...current, version: current.version + 1, order_data: { ...current.order_data,
          ...(args.p_payments ? { payments: args.p_payments } : {}),
          deliveryOperations: { ...operations, [args.p_operation_id]: {
            ...previous, ...args.p_patch, revision: previous.revision + 1,
          } },
        } };
        state.ordersById[args.p_order_id] = updated;
        return { data: { success: true, server_version: updated.version, server_state: updated }, error: null };
      }
      if (fnName === 'sync_entity_operation') {
        const orderId = args.p_entity_id;
        const current = state.ordersById[orderId] || {
          id: orderId,
          status: 'scheduled',
          version: 1,
          order_data: { id: orderId, status: 'scheduled' },
        };
        const currentVersion = Number(current.version ?? current.order_data?.syncVersion ?? 1);
        if (Number(args.p_expected_version) !== currentVersion) {
          return {
            data: {
              success: false,
              reason: 'VERSION_CONFLICT',
              server_version: currentVersion,
              server_state: current,
            },
            error: null,
          };
        }
        const patch = args.p_payload?.order_data_patch || args.p_payload || {};
        const mergedData = { ...current.order_data, ...patch, syncVersion: currentVersion + 1 };
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) delete mergedData[key];
        }
        const updated = {
          ...current,
          version: currentVersion + 1,
          status: typeof patch.status === 'string' ? patch.status : current.status,
          delivery_status: mergedData.deliveryStatus ?? null,
          order_data: mergedData,
        };
        state.ordersById[orderId] = updated;
        return {
          data: state.rpcData || {
            success: true,
            server_version: updated.version,
            server_state: updated,
          },
          error: null,
        };
      }
      if (
        fnName === 'finalize_inventory_transaction_v2' ||
        fnName === 'finalize_inventory_transaction' ||
        fnName === 'finalize_inventory_transaction_v2_compact' ||
        fnName === 'finalize_inventory_transaction_compact'
      ) {
        return {
          data: state.rpcData || { status: 'processed', auditId: args.p_audit_id },
          error: null,
        };
      }
      return { data: null, error: null };
    }),
    from: vi.fn((table: string) => {
      if (table === 'orders') {
        let targetId = '';
        const query: any = {
          select: vi.fn(() => query),
          eq: vi.fn((col: string, val: string) => {
            if (col === 'id') targetId = val;
            return query;
          }),
          maybeSingle: vi.fn(async () => {
            const order = state.ordersById[targetId];
            return {
              data: order
                ? { id: order.id, status: order.status, order_data: order.order_data }
                : null,
              error: null,
            };
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (_col: string, val: string) => {
              if (state.failNextOrderUpdate) {
                state.failNextOrderUpdate = false;
                return { error: new Error('Network connection lost mid-flight') };
              }
              if (!state.connected) {
                return { error: new Error('Offline') };
              }
              state.ordersById[val] = {
                ...(state.ordersById[val] || { id: val }),
                ...patch,
              };
              if (state.failAfterOrderCommit) {
                state.failAfterOrderCommit = false;
                return { error: new Error('Connection lost after server commit') };
              }
              return { error: null };
            }),
          })),
        };
        return query;
      }

      if (table === 'goods_receipts') {
        let targetReceiptId = '';
        const query: any = {
          select: vi.fn(() => query),
          order: vi.fn(() => query),
          range: vi.fn(async () => {
            if (!state.connected) {
              return { data: null, error: new Error('Offline') };
            }
            return { data: Object.values(state.receiptsById), error: null };
          }),
          eq: vi.fn((col: string, val: string) => {
            if (col === 'id') targetReceiptId = val;
            return query;
          }),
          maybeSingle: vi.fn(async () => ({
            data: state.receiptsById[targetReceiptId] || null,
            error: null,
          })),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (_col: string, val: string) => {
              if (!state.connected) {
                return { error: new Error('Offline') };
              }
              state.receiptsById[val] = {
                ...(state.receiptsById[val] || { id: val }),
                ...patch,
              };
              return { error: null };
            }),
          })),
        };
        return query;
      }

      if (table === 'calendar_events') {
        const upsertOrInsert = async (rows: any[]) => {
          if (!state.connected) {
            return { error: { message: 'Network request failed' } };
          }
          for (const row of rows) {
            const existingIdx = state.calendarRemoteRows.findIndex((r) => r.id === row.id);
            if (existingIdx >= 0) {
              state.calendarRemoteRows[existingIdx] = row;
            } else {
              state.calendarInserted.push(row);
              state.calendarRemoteRows.push(row);
            }
          }
          return { data: rows, error: null };
        };
        const query: any = {
          select: vi.fn(() => query),
          order: vi.fn(async () => {
            if (!state.connected) {
              throw new Error('Network request failed');
            }
            return { data: state.calendarRemoteRows, error: null };
          }),
          insert: vi.fn(upsertOrInsert),
          upsert: vi.fn(upsertOrInsert),
        };
        return query;
      }

      if (table === 'inventory_moves') {
        const query: any = {
          delete: vi.fn(() => ({
            eq: vi.fn(async (_col: string, val: string) => {
              state.deletedRemoteInventoryIds.push(val);
              return { error: null };
            }),
          })),
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          ilike: vi.fn(() => query),
          order: vi.fn(() => query),
          range: vi.fn(async () =>
            state.connected
              ? { data: [], error: null }
              : { data: null, error: new Error('Offline') }
          ),
          gte: vi.fn(() => query),
          lte: vi.fn(() => query),
          in: vi.fn(() => query),
          single: vi.fn(async () => {
            if (!state.connected) {
              throw new Error('Offline');
            }
            return { data: null, error: { message: 'Not found' } };
          }),
        };
        return query;
      }

      const fallbackQuery: any = {
        select: vi.fn(() => fallbackQuery),
        eq: vi.fn(() => fallbackQuery),
        maybeSingle: vi.fn(async () => {
          if (!state.connected) {
            throw new Error('Offline network error');
          }
          return {
            data: {
              id: 'user-offline-1',
              email: 'driver@morantehub.test',
              full_name: 'Motorista',
              role: 'driver',
              roles: ['driver'],
            },
            error: null,
          };
        }),
      };
      return fallbackQuery;
    }),
  },
}));

import { offlineSyncManager } from '../offlineSyncManager';
import { offlineStorageService } from '../offlineStorageService';
import { getSQLiteDatabase } from '../../sqlite/database';
import { OrderRepository } from '../../../repositories/OrderRepository';
import { SyncQueueRepository } from '../../../repositories/SyncQueueRepository';
import {
  createCalendarEvent,
  fetchCalendarEvents,
  getPendingLocalCalendarEvents,
} from '../../logistics/scheduleEventsService';
import {
  saveLocalInventoryDraft,
  getLocalInventoryDraft,
  clearAllLocalInventoryDrafts,
} from '../../sqlite/inventoryDrafts';
import {
  freezeInventorySubmission,
  getInventorySubmission,
} from '../../sqlite/inventoryOutbox';
import { saveLocalInventoryCatalogSnapshot } from '../../sqlite/inventoryCatalog';
import { clearOfflineInventoryCatalogCache } from '../../../features/stock/inventory/services/offlineInventoryCatalog';
import { syncPendingInventorySubmissions } from '../../../features/stock/inventory/services/inventoryFinalizer';
import {
  deleteInventoryDraft,
  fetchInventorySessions,
  fetchInventorySessionDetails,
} from '../../stock/stockInventoryService';
import {
  INVENTORY_SESSION_DETAILS_CACHE_KEY,
  INVENTORY_SESSIONS_CACHE_KEY,
} from '../../stock/inventory/inventorySessionQueryService';
import {
  completeGoodsReceiptCheck,
  fetchReceipts,
  getGoodsReceiptCheckDraft,
  getPendingGoodsReceiptChecks,
  saveGoodsReceiptCheckDraft,
  syncPendingGoodsReceipts,
  GOODS_RECEIPTS_CACHE_KEY,
  GOODS_RECEIPTS_PENDING_SYNC_KEY,
} from '../../stock/stockReceiptsService';
import { resolveMobileUserProfile } from '../../auth/mobileAuthProfile';
import { registerOfflineProfileCacheCase } from './offlineProfileCacheCase';
import { registerOfflineDeliveryFlowCase } from './offlineDeliveryFlowCase';
import { deliveryFlowService } from '../../../features/orders/services/deliveryFlowService';
import { saveDeliveryOperation } from '../../../features/orders/services/deliveryOperationService';

import { registerDeliveryOperationsOfflineCases } from './offline-sync-cases/deliveryOperationsOfflineCases';
import { registerConflictRetryAndScheduleCases } from './offline-sync-cases/conflictRetryAndScheduleCases';
import { registerInventoryAndReceiptsOfflineCases } from './offline-sync-cases/inventoryAndReceiptsOfflineCases';
import { registerDeliveryProofAndRebaseCases } from './offline-sync-cases/deliveryProofAndRebaseCases';
describe('Auditoria Offline End-to-End (7 Pontos Críticos: Operação, Sincronização, Reconciliação e Segurança)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    state.connected = false;
    state.activeSessionUserId = 'user-driver-1';
    offlineSyncManager.setCurrentUserId('user-driver-1');
    state.rpcError = null;
    state.rpcData = null;
    state.ordersById = {};
    state.receiptsById = {};
    state.calendarInserted = [];
    state.calendarRemoteRows = [];
    state.deletedRemoteInventoryIds = [];
    state.failNextOrderUpdate = false;
    state.failAfterOrderCommit = false;
    state.failOperationId = '';
    await OrderRepository.init();
    const db = await getSQLiteDatabase();
    await db.runAsync('DELETE FROM sync_queue');
    await db.runAsync('DELETE FROM orders_local');
    await clearAllLocalInventoryDrafts();
    await db.runAsync('DELETE FROM inventory_outbox_local');
    await offlineStorageService.cacheWorkingSet('schedule_calendar_events_pending_v1', []);
    await offlineStorageService.cacheWorkingSet('schedule_calendar_events_v1', []);
    await offlineStorageService.cacheWorkingSet(GOODS_RECEIPTS_PENDING_SYNC_KEY, []);
    await offlineStorageService.cacheWorkingSet(GOODS_RECEIPTS_CACHE_KEY, []);
    clearOfflineInventoryCatalogCache();
  });

  const ctx = { state, uploadDeliveryProofMock };
  registerDeliveryOperationsOfflineCases(ctx);
  registerConflictRetryAndScheduleCases(ctx);
  registerInventoryAndReceiptsOfflineCases(ctx);
  registerOfflineProfileCacheCase({
    state,
    resolveMobileUserProfile,
  });

  registerDeliveryProofAndRebaseCases(ctx);
  registerOfflineDeliveryFlowCase(state);
});
