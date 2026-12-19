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
import { clearOfflineInventoryCatalogCache } from '../../../../features/stock/inventory/services/offlineInventoryCatalog';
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

export function registerInventoryAndReceiptsOfflineCases({
  state,
}: OfflineSyncCaseContext) {
  it('5. Inventário: bloqueia sincronização automática caso uma variação tenha sido mesclada concorrentemente e sincroniza quando íntegro', async () => {
    const conflictAuditId = 'audit-conflict-var';
    state.connected = false;

    // Catálogo atualizado indica que a variação 'var-merged' foi mesclada em 'var-target'
    await saveLocalInventoryCatalogSnapshot({
      products: { 'prod-1': { id: 'prod-1', name: 'Poltrona', active: true } },
      variations: {
        'var-merged': {
          id: 'var-merged',
          product_id: 'prod-1',
          name: 'Poltrona Azul',
          active: true,
          merged_to_variation_id: 'var-target',
        },
      },
      labels: {},
      suppliers: {},
      cursors: {},
      syncedAt: '2026-10-20T09:00:00.000Z',
    });
    clearOfflineInventoryCatalogCache();

    await saveLocalInventoryDraft({
      id: conflictAuditId,
      userId: 'user-driver-1',
      code: 'INV-CONF-01',
      name: 'Inventário com Variação Mesclada',
      hasStages: false,
      status: 'pending_sync',
      items: [],
    });

    await freezeInventorySubmission({
      contractVersion: 2,
      auditId: conflictAuditId,
      code: 'INV-CONF-01',
      observation: {
        inventoryAudit: true,
        inventoryCode: 'INV-CONF-01',
        items: [
          {
            productId: 'prod-1',
            variationId: 'var-merged',
            name: 'Poltrona Azul',
            physicalCount: 3,
          },
        ],
      },
      items: [{ productId: 'prod-1', variationId: 'var-merged', physicalCount: 3 }],
      responsibleName: 'Estoquista',
      userId: 'user-driver-1',
    });

    // Reconecta: o sincronizador deve detectar o conflito de variação mesclada e preservar o rascunho/outbox
    state.connected = true;
    const syncedConflictCount = await syncPendingInventorySubmissions('user-driver-1');
    expect(syncedConflictCount).toBe(0);
    expect(await getInventorySubmission(conflictAuditId, 'user-driver-1')).not.toBeNull();
    await deleteInventoryDraft(conflictAuditId, 'user-driver-1');

    // Agora testa submissão íntegra sem conflitos
    const validAuditId = 'audit-valid-1';
    state.connected = false;
    await saveLocalInventoryDraft({
      id: validAuditId,
      userId: 'user-driver-1',
      code: 'INV-OK-01',
      name: 'Inventário Galpão Íntegro',
      hasStages: false,
      status: 'pending_sync',
      items: [],
    });
    await freezeInventorySubmission({
      contractVersion: 2,
      auditId: validAuditId,
      code: 'INV-OK-01',
      observation: {
        inventoryAudit: true,
        inventoryCode: 'INV-OK-01',
        items: [{ productId: 'prod-1', name: 'Poltrona', physicalCount: 5 }],
      },
      items: [{ productId: 'prod-1', physicalCount: 5 }],
      responsibleName: 'Estoquista',
      userId: 'user-driver-1',
    });

    const detailsOffline = await fetchInventorySessionDetails(validAuditId, 'user-driver-1');
    expect(detailsOffline.inventoryCode).toBe('INV-OK-01');

    state.connected = true;
    expect(await syncPendingInventorySubmissions('user-driver-1')).toBe(1);
    expect(await getLocalInventoryDraft(validAuditId, 'user-driver-1')).toBeNull();
    expect(await getInventorySubmission(validAuditId, 'user-driver-1')).toBeNull();
  });

  it('6. Recebimentos: salva rascunho de conferência de volumes, conclui offline, sincroniza ao reconectar e respeita estorno no servidor', async () => {
    const receiptId = 'rec-offline-1';
    const reversedReceiptId = 'rec-reversed-2';

    state.receiptsById[receiptId] = {
      id: receiptId,
      receipt_index: 42,
      supplier_name: 'Moveleira Sul',
      status: 'draft',
      is_draft: true,
      total_value: 3200,
      received_at: '2026-10-20T08:00:00.000Z',
      goods_receipt_items: [{ id: 'ri-1', description: 'Mesa Jantar', quantity: 4 }],
    };
    state.receiptsById[reversedReceiptId] = {
      id: reversedReceiptId,
      receipt_index: 43,
      supplier_name: 'Fornecedor Estornado',
      status: 'estornado',
      is_draft: false,
      total_value: 1000,
      received_at: '2026-10-20T08:00:00.000Z',
      goods_receipt_items: [],
    };

    // 1. Carrega lista online e preenche o cache
    state.connected = true;
    const onlineReceipts = await fetchReceipts(0);
    await offlineStorageService.cacheWorkingSet(GOODS_RECEIPTS_CACHE_KEY, onlineReceipts);

    // 2. Entra em modo avião, salva progresso parcial de volumes e depois conclui conferência
    state.connected = false;
    await saveGoodsReceiptCheckDraft(receiptId, { checkedVolumes: 2, totalVolumes: 4 });
    expect((await getGoodsReceiptCheckDraft(receiptId))?.checkedVolumes).toBe(2);

    const completion = await completeGoodsReceiptCheck({
      receiptId,
      checkedVolumes: 4,
      totalVolumes: 4,
      observation: 'Conferido 100% no pátio offline',
      userId: 'user-driver-1',
    });
    expect(completion.success).toBe(true);
    expect(completion.syncedRemotely).toBe(false);

    // Tenta concluir também um recebimento que foi estornado no servidor
    await completeGoodsReceiptCheck({
      receiptId: reversedReceiptId,
      checkedVolumes: 1,
      totalVolumes: 1,
      userId: 'user-driver-1',
    });

    // Verifica que o cache local já reflete status 'received' imediatamente
    const cachedAfterOfflineCheck = await offlineStorageService.getWorkingSet<any[]>(
      GOODS_RECEIPTS_CACHE_KEY
    );
    expect(cachedAfterOfflineCheck?.data?.find((r) => r.id === receiptId)?.status).toBe('received');

    // 3. Reconecta e sincroniza: rec-offline-1 vira 'received' no servidor, mas rec-reversed-2 permanece 'estornado'
    state.connected = true;
    await syncPendingGoodsReceipts('user-driver-1');

    expect(state.receiptsById[receiptId].status).toBe('received');
    expect(state.receiptsById[receiptId].observation).toBe('Conferido 100% no pátio offline');
    expect(state.receiptsById[reversedReceiptId].status).toBe('estornado');
    expect(await getPendingGoodsReceiptChecks()).toHaveLength(0);
  });

  it('7. Segurança Multi-Usuário: impede que operações pendentes do Usuário A sejam sincronizadas na sessão do Usuário B no mesmo aparelho', async () => {
    state.connected = false;
    state.activeSessionUserId = 'user-operator-A';
    offlineSyncManager.setCurrentUserId('user-operator-A');

    // Usuário A realiza operações offline (Entrega, Evento de Agenda, Inventário e Recebimento)
    const orderId = 'order-user-A';
    state.ordersById[orderId] = {
      id: orderId,
      status: 'scheduled',
      version: 1,
      order_data: { id: orderId, status: 'scheduled' },
    };
    await offlineSyncManager.recordEvent(
      'DELIVERY_START_ROUTE',
      'order',
      orderId,
      { deliveryStatus: 'in_progress', deliveryResponsibleName: 'Operador A' }
    );
    await createCalendarEvent({
      title: 'Compromisso Privado Operador A',
      date: '2026-10-22',
      created_by: 'user-operator-A',
    });
    await freezeInventorySubmission({
      contractVersion: 2,
      auditId: 'inv-user-A',
      code: 'INV-A',
      observation: { inventoryAudit: true, responsibleId: 'user-operator-A', items: [] },
      items: [],
      responsibleName: 'Operador A',
      userId: 'user-operator-A',
    });
    await completeGoodsReceiptCheck({
      receiptId: 'rec-user-A',
      checkedVolumes: 3,
      totalVolumes: 3,
      userId: 'user-operator-A',
    });

    // Usuário A faz logout e Usuário B faz login no mesmo aparelho; internet volta
    state.activeSessionUserId = 'user-operator-B';
    state.connected = true;

    // Uma chamada atrasada com o ID antigo não pode sincronizar sob a sessão nova.
    expect(await syncPendingInventorySubmissions('user-operator-A')).toBe(0);
    expect(await getInventorySubmission('inv-user-A', 'user-operator-A')).not.toBeNull();

    offlineSyncManager.setCurrentUserId('user-operator-B');

    await offlineSyncManager.processQueue();

    // NENHUMA operação do Usuário A pode ter sido enviada na sessão do Usuário B
    expect(state.ordersById[orderId].order_data.deliveryStatus).toBeUndefined();
    expect(state.calendarInserted).toHaveLength(0);
    expect(await getInventorySubmission('inv-user-A', 'user-operator-A')).not.toBeNull();
    expect(await getPendingGoodsReceiptChecks()).toHaveLength(1);

    // Quando o Usuário A volta a logar no aparelho, todas as suas operações pendentes são sincronizadas
    state.receiptsById['rec-user-A'] = { id: 'rec-user-A', status: 'draft' };
    state.activeSessionUserId = 'user-operator-A';
    offlineSyncManager.setCurrentUserId('user-operator-A');
    await offlineSyncManager.processQueue();

    expect(state.ordersById[orderId].order_data.deliveryStatus).toBe('in_progress');
    expect(state.calendarInserted).toHaveLength(1);
    expect(await getInventorySubmission('inv-user-A', 'user-operator-A')).toBeNull();
    expect(await getPendingGoodsReceiptChecks()).toHaveLength(0);
  });

  it('isola listas e detalhes de inventários em cache quando outra conta usa o mesmo aparelho', async () => {
    const inventoryId = 'inventory-cache-user-A';
    const cachedDetails = { inventoryAudit: true, inventoryCode: 'INV-A', items: [] };
    const cachedSessions = [{ id: inventoryId, status: 'completed', inventoryCode: 'INV-A' }];
    await offlineStorageService.cacheWorkingSet(
      `${INVENTORY_SESSION_DETAILS_CACHE_KEY}:user-operator-A`,
      { [inventoryId]: cachedDetails }
    );
    await offlineStorageService.cacheWorkingSet(
      `${INVENTORY_SESSIONS_CACHE_KEY}:user-operator-A`,
      cachedSessions
    );

    state.connected = false;
    await expect(fetchInventorySessionDetails(inventoryId, 'user-operator-B')).rejects.toThrow(
      'Não foi possível carregar os detalhes'
    );
    expect(await fetchInventorySessions(0, undefined, undefined, 'user-operator-B')).toEqual([]);
    expect(await fetchInventorySessionDetails(inventoryId, 'user-operator-A')).toEqual({
      ...cachedDetails,
      isStaleLocalSnapshot: true,
    });
    expect(await fetchInventorySessions(0, undefined, undefined, 'user-operator-A')).toEqual(cachedSessions);
  });

}
