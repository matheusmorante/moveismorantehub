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

export function registerConflictRetryAndScheduleCases({
  state,
}: OfflineSyncCaseContext) {
  it('1 & 2. Reconcilia conflito de versão concorrente (VERSION_CONFLICT) e garante idempotência após falha de rede no meio do envio', async () => {
    const orderId = 'order-conflict-1';
    // Dispositivo A tem versão 1 localmente
    await OrderRepository.saveLocal({
      id: orderId,
      status: 'scheduled',
      orderData: { id: orderId, status: 'scheduled', deliveryStatus: 'in_progress' },
      version: 1,
      updatedAt: '2026-10-20T08:00:00.000Z',
      isPendingLocal: true,
    });

    // Enquanto Dispositivo A está offline, overlayPendingLocalOrders preserva o estado otimista local
    const staleRemoteList = [
      { id: orderId, status: 'scheduled', order_data: { id: orderId, status: 'scheduled' } },
    ];
    const overlaidBeforeSync = await OrderRepository.overlayPendingLocalOrders(staleRemoteList);
    expect(overlaidBeforeSync[0].order_data.deliveryStatus).toBe('in_progress');

    // Dispositivo B já atualizou o mesmo pedido no servidor para syncVersion = 3 ('completed')
    state.ordersById[orderId] = {
      id: orderId,
      status: 'fulfilled',
      version: 3,
      order_data: {
        id: orderId,
        status: 'fulfilled',
        deliveryStatus: 'completed',
        syncVersion: 3,
      },
    };
    await offlineStorageService.cacheWorkingSet('logistics_orders', staleRemoteList);

    const evt = await offlineSyncManager.recordEvent(
      'DELIVERY_ARRIVE_DESTINATION',
      'order',
      orderId,
      { occurredAt: '2026-10-20T08:30:00.000Z' }
    );

    state.rpcError = { code: 'PGRST202', message: 'Could not find function sync_entity_operation' };
    state.connected = true;

    await offlineSyncManager.processQueue();

    // Deve identificar VERSION_CONFLICT e reconciliar o estado local com o server_state (completed / fulfilled)
    const summary = await offlineSyncManager.getSummary();
    expect(summary.conflictCount).toBeGreaterThanOrEqual(1);

    const reconciledLocal = await OrderRepository.getById(orderId);
    expect(reconciledLocal?.status).toBe('fulfilled');
    expect(reconciledLocal?.orderData.deliveryStatus).toBe('completed');
    expect(reconciledLocal?.isPendingLocal).toBe(false);

    const reconciledCache = await offlineStorageService.getWorkingSet<any[]>('logistics_orders');
    expect(reconciledCache?.data?.[0]?.status).toBe('fulfilled');
    expect(reconciledCache?.data?.[0]?.deliveryStatus).toBe('completed');
    expect(evt.eventId).toBeTruthy();
  });

  it('2 & 3. Tolera queda de conexão durante o envio (retry) e não duplica quando o servidor já processou o mesmo idempotencyKey', async () => {
    const orderId = 'order-unstable-net';
    state.ordersById[orderId] = {
      id: orderId,
      status: 'scheduled',
      version: 1,
      order_data: {
        id: orderId,
        status: 'scheduled',
        deliveryStatus: 'in_progress',
        deliveryStartedAt: '2026-10-20T08:00:00.000Z',
      },
    };

    await OrderRepository.saveLocal({
      id: orderId,
      status: 'scheduled',
      orderData: state.ordersById[orderId].order_data,
      version: 1,
      updatedAt: '2026-10-20T08:00:00.000Z',
      isPendingLocal: true,
    });

    const arrivalEvent = await offlineSyncManager.recordEvent(
      'DELIVERY_ARRIVE_DESTINATION',
      'order',
      orderId,
      { deliveryStatus: 'arrived', deliveryArrivedAt: '2026-10-20T08:30:00.000Z' }
    );
    const serviceEvent = await offlineSyncManager.recordEvent(
      'DELIVERY_START_SERVICE',
      'order',
      orderId,
      { deliveryStatus: 'in_service', deliveryServiceStartedAt: '2026-10-20T08:35:00.000Z' }
    );

    state.rpcError = { code: 'PGRST202', message: 'Missing RPC' };
    state.failAfterOrderCommit = true; // A gravação chega ao servidor, mas a resposta se perde.
    state.connected = true;

    await offlineSyncManager.processQueue();

    // A primeira etapa foi aplicada remotamente, mas a fila ainda precisa recuperá-la por idempotência.
    const activeAfterFailure = await SyncQueueRepository.listActive();
    const failedItem = activeAfterFailure.find((i) => i.entityId === orderId);
    expect(failedItem?.status).toBe('failed');
    expect(failedItem?.retryCount).toBe(1);
    expect(activeAfterFailure.find((i) => i.id !== failedItem?.id)?.expectedVersion).toBe(1);
    expect(state.ordersById[orderId].order_data.syncVersion).toBe(2);
    expect(state.ordersById[orderId].order_data.lastSyncEventId).toBe(arrivalEvent.eventId);

    // A repetição reconhece o primeiro commit, avança a versão do segundo evento e conclui a cadeia.
    await offlineSyncManager.processQueue();
    const activeAfterRecovery = await SyncQueueRepository.listActive();
    expect(activeAfterRecovery.find((i) => i.entityId === orderId)).toBeUndefined();
    expect(state.ordersById[orderId].order_data.deliveryStatus).toBe('in_service');
    expect(state.ordersById[orderId].order_data.syncVersion).toBe(3);
    expect(state.ordersById[orderId].order_data.lastSyncEventId).toBe(serviceEvent.eventId);
  });

  it('4. Agenda: preserva eventos criados offline com UUID idempotente e precedência sobre leitura remota', async () => {
    // 1. Carrega evento remoto existente enquanto online
    state.connected = true;
    state.calendarRemoteRows = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Vistoria Pré-existente',
        date: '2026-10-20',
        created_at: '2026-10-19T10:00:00.000Z',
      },
    ];
    const initialEvents = await fetchCalendarEvents();
    expect(initialEvents).toHaveLength(1);

    // 2. Entra em modo avião e cria novo compromisso
    state.connected = false;
    const createdOffline = await createCalendarEvent({
      title: 'Reunião Criada em Modo Avião',
      date: '2026-10-21',
      time_or_period: 'Manhã (08:00 - 12:00)',
      type: 'REUNION',
    });

    expect(createdOffline.success).toBe(true);
    // Verifica que o ID gerado é um UUID v4 válido para idempotência no PostgreSQL
    expect(createdOffline.data?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    // Consulta offline retorna tanto o evento previamente carregado quanto o criado offline
    const offlineList = await fetchCalendarEvents();
    expect(offlineList).toHaveLength(2);
    expect(offlineList.map((e) => e.title)).toContain('Vistoria Pré-existente');
    expect(offlineList.map((e) => e.title)).toContain('Reunião Criada em Modo Avião');

    // 3. Restaura conexão e sincroniza sem duplicar mesmo se chamado duas vezes
    state.connected = true;
    const syncedList = await fetchCalendarEvents();
    await fetchCalendarEvents();

    expect(state.calendarInserted).toHaveLength(1);
    expect(await getPendingLocalCalendarEvents()).toHaveLength(0);
    expect(syncedList).toHaveLength(2);
  });

}
