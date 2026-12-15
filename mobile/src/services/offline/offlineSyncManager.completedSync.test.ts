import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  online: true,
  getSummary: vi.fn(),
  listActive: vi.fn(),
  updateStatus: vi.fn(),
  saveLocal: vi.fn(),
  syncSupplementary: vi.fn(),
  sendOffline: vi.fn(),
  updateWorkingSets: vi.fn(),
}));

vi.mock('../../repositories/SyncQueueRepository', () => ({
  SyncQueueRepository: { getSummary: mocks.getSummary, listActive: mocks.listActive, updateStatus: mocks.updateStatus },
}));
vi.mock('../../repositories/OrderRepository', () => ({ OrderRepository: { saveLocal: mocks.saveLocal } }));
vi.mock('../../utils/uuid', () => ({ generateUUID: vi.fn() }));
vi.mock('./connectivityService', () => ({
  connectivityService: { get connected() { return mocks.online; } },
}));
vi.mock('./offlineEventPatch', () => ({ eventPatch: vi.fn() }));
vi.mock('./deliveryProofQueuePreparation', () => ({ prepareDeliveryProofs: vi.fn() }));
vi.mock('../../features/orders/services/deliveryOperationState', () => ({ applyDeliveryOperationEvent: vi.fn() }));
vi.mock('./offlineSyncSummaryHelpers', () => ({
  resolveOfflineSessionUserId: vi.fn(async () => 'operator'),
  collectOfflineExtraPendingCount: vi.fn(async () => 0),
  syncSupplementaryOfflineModules: mocks.syncSupplementary,
}));
vi.mock('./offlineSyncTransport', () => ({
  getOperationPatchId: vi.fn(), hydrateOperationFallbackServerState: vi.fn(),
  isConflictReason: vi.fn(), resolveServerVersion: vi.fn(() => 2), sendOfflineSyncItem: mocks.sendOffline,
  updateWorkingSetsFromServerOrder: mocks.updateWorkingSets, withSyncTimeout: (request: Promise<unknown>) => request,
}));

import { offlineSyncManager } from './offlineSyncManager';

const settleSummary = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

beforeEach(() => {
  mocks.online = true;
  mocks.getSummary.mockReset().mockResolvedValue({
    pending: 0, failed: 0, syncing: 0, rejected: 0, conflict: 0,
  });
  mocks.listActive.mockReset().mockResolvedValue([]);
  mocks.updateStatus.mockReset().mockResolvedValue(undefined);
  mocks.saveLocal.mockReset().mockResolvedValue(undefined);
  mocks.syncSupplementary.mockReset().mockResolvedValue(undefined);
  mocks.sendOffline.mockReset().mockResolvedValue({
    success: true, server_state: { status: 'scheduled', order_data: {} }, server_version: 2,
  });
  mocks.updateWorkingSets.mockReset().mockResolvedValue(undefined);
});

afterEach(() => vi.useRealTimers());

describe('notificação de sincronização concluída', () => {
  it('ignora a sincronização anterior e avisa quando uma nova rodada termina', async () => {
    await offlineSyncManager.processQueue();
    const summaryCalls = mocks.getSummary.mock.calls.length;
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      await settleSummary();
      expect(onSync).not.toHaveBeenCalled();
      expect(mocks.getSummary).toHaveBeenCalledTimes(summaryCalls);
      await offlineSyncManager.processQueue();
      expect(onSync).toHaveBeenCalledOnce();
    } finally { stop(); }
  });

  it('avisa quando uma sincronização em andamento termina depois da inscrição', async () => {
    let finishSync: (() => void) | undefined;
    mocks.syncSupplementary.mockImplementationOnce(() => new Promise<void>((resolve) => { finishSync = resolve; }));
    const running = offlineSyncManager.processQueue();
    await vi.waitFor(() => expect(finishSync).toBeTypeOf('function'));
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      finishSync?.();
      await running;
      expect(onSync).toHaveBeenCalledOnce();
    } finally { stop(); }
  });

  it('não repete a leitura quando a conclusão anterior já ocorreu e seu resumo chega depois da inscrição', async () => {
    let finishSummary: ((value: unknown) => void) | undefined;
    mocks.getSummary.mockImplementationOnce(() => new Promise((resolve) => { finishSummary = resolve; }));
    const running = offlineSyncManager.processQueue();
    await vi.waitFor(() => expect(finishSummary).toBeTypeOf('function'));
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      finishSummary?.({ pending: 0, failed: 0, syncing: 0, rejected: 0, conflict: 0 });
      await running;
      expect(onSync).not.toHaveBeenCalled();
      await offlineSyncManager.processQueue();
      expect(onSync).toHaveBeenCalledOnce();
    } finally { stop(); }
  });

  it('identifica duas conclusões mesmo quando têm o mesmo horário', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T14:00:00.000Z'));
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      await settleSummary();
      await offlineSyncManager.processQueue();
      await offlineSyncManager.processQueue();
      expect(onSync).toHaveBeenCalledTimes(2);
    } finally { stop(); }
  });

  it('avisa as telas depois de salvar o pedido sincronizado', async () => {
    mocks.listActive.mockResolvedValueOnce([{
      id: 'event-1', entityType: 'order', entityId: 'order-1', userId: 'operator',
      payload: { order_data_patch: {} }, expectedVersion: 1,
    }]);
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      await offlineSyncManager.processQueue();
      expect(mocks.saveLocal).toHaveBeenCalledOnce();
      expect(mocks.updateStatus).toHaveBeenCalledWith('event-1', 'synced');
      expect(onSync).toHaveBeenCalledOnce();
      expect(mocks.saveLocal.mock.invocationCallOrder[0]).toBeLessThan(onSync.mock.invocationCallOrder[0]);
    } finally { stop(); }
  });

  it('para de avisar depois do cancelamento e preserva a fila offline', async () => {
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    await settleSummary();
    mocks.online = false;
    await offlineSyncManager.processQueue();
    expect(mocks.listActive).not.toHaveBeenCalled();
    expect(onSync).not.toHaveBeenCalled();
    stop();
    mocks.online = true;
    await offlineSyncManager.processQueue();
    expect(onSync).not.toHaveBeenCalled();
  });

  it('não anuncia conclusão quando a sincronização auxiliar falha', async () => {
    const onSync = vi.fn();
    const stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      await settleSummary();
      mocks.syncSupplementary.mockRejectedValueOnce(new Error('falha simulada'));
      await expect(offlineSyncManager.processQueue()).rejects.toThrow('falha simulada');
      expect(onSync).not.toHaveBeenCalled();
    } finally { stop(); }
  });

  it('um observador com erro não impede a notificação das demais telas', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = offlineSyncManager.subscribeToCompletedSync(() => { throw new Error('erro da tela'); });
    const onSync = vi.fn(), stop = offlineSyncManager.subscribeToCompletedSync(onSync);
    try {
      await offlineSyncManager.processQueue();
      expect(onSync).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledOnce();
    } finally {
      broken(); stop(); warning.mockRestore();
    }
  });
});
