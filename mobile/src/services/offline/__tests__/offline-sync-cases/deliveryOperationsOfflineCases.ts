import { expect, it, vi } from 'vitest';
import { offlineSyncManager } from '../../offlineSyncManager';
import { offlineStorageService } from '../../offlineStorageService';
import { getSQLiteDatabase } from '../../../sqlite/database';
import { OrderRepository } from '../../../../repositories/OrderRepository';
import { SyncQueueRepository } from '../../../../repositories/SyncQueueRepository';
import {
  createCalendarEvent,
  fetchCalendarEvents,
  getPendingLocalCalendarEvents,
} from '../../../logistics/scheduleEventsService';
import {
  saveLocalInventoryDraft,
  getLocalInventoryDraft,
} from '../../../sqlite/inventoryDrafts';
import {
  freezeInventorySubmission,
  getInventorySubmission,
} from '../../../sqlite/inventoryOutbox';
import { saveLocalInventoryCatalogSnapshot } from '../../../sqlite/inventoryCatalog';
import { syncPendingInventorySubmissions } from '../../../../features/stock/inventory/services/inventoryFinalizer';
import {
  deleteInventoryDraft,
  fetchInventorySessions,
  fetchInventorySessionDetails,
} from '../../../stock/stockInventoryService';
import {
  INVENTORY_SESSION_DETAILS_CACHE_KEY,
  INVENTORY_SESSIONS_CACHE_KEY,
} from '../../../stock/inventory/inventorySessionQueryService';
import {
  completeGoodsReceiptCheck,
  fetchReceipts,
  getGoodsReceiptCheckDraft,
  getPendingGoodsReceiptChecks,
  saveGoodsReceiptCheckDraft,
  syncPendingGoodsReceipts,
  GOODS_RECEIPTS_CACHE_KEY,
  GOODS_RECEIPTS_PENDING_SYNC_KEY,
} from '../../../stock/stockReceiptsService';
import { deliveryFlowService } from '../../../../features/orders/services/deliveryFlowService';
import { saveDeliveryOperation } from '../../../../features/orders/services/deliveryOperationService';

export type OfflineSyncCaseContext = {
  state: Record<string, any>;
  uploadDeliveryProofMock: ReturnType<typeof vi.fn>;
};

export function registerDeliveryOperationsOfflineCases({
  state,
  uploadDeliveryProofMock,
}: OfflineSyncCaseContext) {
  it('sincroniza entregas offline do mesmo pedido sem misturar estados ou pagamentos', async () => {
    const orderId = 'separate-operations';
    const orderData = { status: 'scheduled', items: [{ id: 'a' }, { id: 'b' }], payments: [{ amount: 10, status: 'Pago' }],
      deliveryOperations: { one: { revision: 0 }, two: { revision: 0 } } };
    state.ordersById[orderId] = { id: orderId, status: 'scheduled', version: 1, order_data: orderData };
    await OrderRepository.saveLocal({ id: orderId, status: 'scheduled', version: 1, orderData,
      updatedAt: '2026-11-15T10:00:00Z', isPendingLocal: false });
    const one = await saveDeliveryOperation({ orderId, operationId: 'one', currentData: orderData,
      type: 'DELIVERY_START_ROUTE', patch: { deliveryStatus: 'in_progress', deliveryStartedAt: 'first' } });
    await saveDeliveryOperation({ orderId, operationId: 'two', currentData: one.updatedData,
      type: 'DELIVERY_START_ROUTE', patch: { deliveryStatus: 'in_progress', deliveryStartedAt: 'second' } });
    expect((await SyncQueueRepository.listActive()).filter((item) => item.entityId === orderId)).toHaveLength(2);
    state.connected = true;
    await offlineSyncManager.processQueue();
    const remote = state.ordersById[orderId];
    expect(remote.order_data.deliveryOperations.one).toMatchObject({ revision: 1, deliveryStartedAt: 'first' });
    expect(remote.order_data.deliveryOperations.two).toMatchObject({ revision: 1, deliveryStartedAt: 'second' });
    expect(remote.order_data.items).toEqual(orderData.items);
    expect(remote.order_data.payments).toEqual(orderData.payments);
    expect((await OrderRepository.getById(orderId))?.isPendingLocal).toBe(false);
  });

  it('confirma no modo online somente a operação que foi iniciada', async () => {
    const orderId = 'online-separate-operations';
    const orderData = { status: 'scheduled', items: [{ id: 'a' }, { id: 'b' }],
      deliveryOperations: { one: { revision: 0 }, two: { revision: 0 } } };
    state.ordersById[orderId] = { id: orderId, status: 'scheduled', version: 1, order_data: orderData };
    await OrderRepository.saveLocal({ id: orderId, status: 'scheduled', version: 1, orderData,
      updatedAt: '2026-11-15T10:00:00Z', isPendingLocal: false });
    state.connected = true;
    const result = await saveDeliveryOperation({ orderId, operationId: 'one', currentData: orderData,
      type: 'DELIVERY_START_ROUTE', patch: { deliveryStatus: 'in_progress', deliveryStartedAt: 'first' } });
    expect(result.pendingSync).toBe(false);
    expect(result.updatedData.deliveryOperations.one).toMatchObject({ revision: 1, deliveryStatus: 'in_progress' });
    expect(result.updatedData.deliveryOperations.two).toEqual({ revision: 0 });
  });

  it('mantém a segunda alteração pendente quando a sincronização cai após a primeira', async () => {
    const orderId = 'operations-interrupted';
    const orderData = { status: 'scheduled', deliveryOperations: { one: { revision: 0 }, two: { revision: 0 } } };
    state.ordersById[orderId] = { id: orderId, status: 'scheduled', version: 1, order_data: orderData };
    await OrderRepository.saveLocal({ id: orderId, status: 'scheduled', version: 1, orderData,
      updatedAt: '2026-11-15T10:00:00Z', isPendingLocal: false });
    const first = await saveDeliveryOperation({ orderId, operationId: 'one', currentData: orderData,
      type: 'DELIVERY_START_ROUTE', patch: { deliveryStatus: 'in_progress', deliveryStartedAt: 'first' } });
    await saveDeliveryOperation({ orderId, operationId: 'two', currentData: first.updatedData,
      type: 'DELIVERY_START_ROUTE', patch: { deliveryStatus: 'in_progress', deliveryStartedAt: 'second' } });
    state.failOperationId = 'two';
    state.connected = true;
    await offlineSyncManager.processQueue();
    const local = await OrderRepository.getById(orderId);
    expect(local?.isPendingLocal).toBe(true);
    expect((local?.orderData.deliveryOperations as any).one.deliveryStartedAt).toBe('first');
    expect((local?.orderData.deliveryOperations as any).two.deliveryStartedAt).toBe('second');
    expect((await SyncQueueRepository.listActive()).find(item => item.entityId === orderId)?.status).toBe('failed');
    state.failOperationId = '';
    await offlineSyncManager.processQueue();
    expect((await OrderRepository.getById(orderId))?.isPendingLocal).toBe(false);
    expect(state.ordersById[orderId].order_data.deliveryOperations.two.deliveryStartedAt).toBe('second');
  });

  it('envia o comprovante offline apenas para a operação que registrou insucesso', async () => {
    const orderId = 'operation-proof';
    const orderData = { status: 'scheduled', deliveryOperations: {
      one: { revision: 1, deliveryStatus: 'arrived' }, two: { revision: 1, deliveryStatus: 'in_progress' },
    } };
    state.ordersById[orderId] = { id: orderId, status: 'scheduled', version: 1, order_data: orderData };
    await OrderRepository.saveLocal({ id: orderId, status: 'scheduled', version: 1, orderData,
      updatedAt: '2026-11-15T10:00:00Z', isPendingLocal: false });
    await saveDeliveryOperation({ orderId, operationId: 'one', currentData: orderData,
      type: 'DELIVERY_UNATTENDED', patch: { deliveryStatus: 'unattended', unattendedAt: 'now',
        unattendedReason: 'Ninguém Atendeu no Local', unattendedProofUrls: ['file:///proof.png'],
        unattendedProofUrl: 'file:///proof.png', unattendedProofMetadata: [{ uri: 'file:///proof.png', fileName: 'proof.png' }] } });
    state.connected = true;
    await offlineSyncManager.processQueue();
    const operations = state.ordersById[orderId].order_data.deliveryOperations;
    expect(uploadDeliveryProofMock).toHaveBeenCalledOnce();
    expect(operations.one.unattendedProofUrls).toEqual(['https://storage.test/delivery-proofs/proof.png']);
    expect(operations.one).not.toHaveProperty('unattendedProofMetadata');
    expect(operations.two).toEqual(orderData.deliveryOperations.two);
  });

}
