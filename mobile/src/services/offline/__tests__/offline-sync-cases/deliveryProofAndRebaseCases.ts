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

export function registerDeliveryProofAndRebaseCases({
  state,
  uploadDeliveryProofMock,
}: OfflineSyncCaseContext) {
  it('envia a prova local ao reconectar antes de sincronizar a ocorrência da entrega', async () => {
    const orderId = 'order-offline-proof-1';
    const localProof = {
      uri: 'file:///documents/delivery-proofs/proof.png',
      fileName: 'proof.png',
      contentType: 'image/png',
    };
    const remoteProofUrl = 'https://storage.test/delivery-proofs/proof.png';
    const initialOrder = {
      id: orderId,
      status: 'scheduled',
      version: 1,
      order_data: { id: orderId, status: 'scheduled', deliveryStatus: 'arrived' },
    };
    state.ordersById[orderId] = initialOrder;
    await offlineStorageService.cacheWorkingSet('logistics_orders', [initialOrder]);
    state.connected = false;

    await deliveryFlowService.recordUnattended({
      orderId,
      currentData: initialOrder.order_data,
      reason: 'Ninguém Atendeu no Local',
      notes: 'Interfone sem resposta.',
      proofUrls: [localProof.uri],
      proofMetadata: [localProof],
    });

    const queuedBeforeReconnect = await SyncQueueRepository.listActive();
    expect(queuedBeforeReconnect).toHaveLength(1);
    expect(queuedBeforeReconnect[0].payload.order_data_patch.unattendedProofUrls).toEqual([
      localProof.uri,
    ]);

    uploadDeliveryProofMock
      .mockRejectedValueOnce(new Error('Upload temporariamente indisponível'))
      .mockResolvedValueOnce(remoteProofUrl);
    state.connected = true;
    await offlineSyncManager.processQueue();

    const queuedAfterUploadFailure = await SyncQueueRepository.listActive();
    expect(queuedAfterUploadFailure).toHaveLength(1);
    expect(queuedAfterUploadFailure[0].status).toBe('failed');
    expect(queuedAfterUploadFailure[0].retryCount).toBe(1);
    expect(queuedAfterUploadFailure[0].payload.order_data_patch.unattendedProofUrls).toEqual([
      localProof.uri,
    ]);

    await offlineSyncManager.processQueue();

    expect(uploadDeliveryProofMock).toHaveBeenNthCalledWith(
      2,
      localProof.uri,
      expect.stringContaining('proof.png'),
      localProof.contentType
    );
    expect(state.ordersById[orderId].order_data.unattendedProofUrls).toEqual([remoteProofUrl]);
    expect(state.ordersById[orderId].order_data.unattendedProofUrl).toBe(remoteProofUrl);
    expect(JSON.stringify(state.ordersById[orderId].order_data)).not.toContain('file://');
  });

  it('rebaseia etapas offline sequenciais quando o RPC exige a versão esperada', async () => {
    const orderId = 'order-offline-rpc-sequence-1';
    const initialOrder = {
      id: orderId,
      status: 'scheduled',
      version: 1,
      order_data: { id: orderId, status: 'scheduled', deliveryStatus: 'in_progress' },
    };
    state.ordersById[orderId] = initialOrder;
    await OrderRepository.saveLocal({
      id: orderId,
      status: 'scheduled',
      orderData: initialOrder.order_data,
      version: 1,
      updatedAt: '2026-10-20T08:00:00.000Z',
      isPendingLocal: true,
    });
    state.connected = false;

    await offlineSyncManager.recordEvent('DELIVERY_ARRIVE_DESTINATION', 'order', orderId, {
      deliveryStatus: 'arrived',
      deliveryArrivedAt: '2026-10-20T08:30:00.000Z',
    });
    await offlineSyncManager.recordEvent('DELIVERY_START_SERVICE', 'order', orderId, {
      deliveryStatus: 'in_service',
      deliveryServiceStartedAt: '2026-10-20T08:35:00.000Z',
    });

    expect((await SyncQueueRepository.listActive()).map((item) => item.expectedVersion)).toEqual([
      1, 1,
    ]);
    state.connected = true;
    await offlineSyncManager.processQueue();

    expect((await offlineSyncManager.getSummary()).conflictCount).toBe(0);
    expect(state.ordersById[orderId].version).toBe(3);
    expect(state.ordersById[orderId].order_data.deliveryStatus).toBe('in_service');
    expect((await SyncQueueRepository.listActive())).toHaveLength(0);
  });

}
