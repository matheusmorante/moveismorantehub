import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getWorkingSet: vi.fn(),
  cacheWorkingSet: vi.fn(),
  rpc: vi.fn(),
  sendFallback: vi.fn(),
}));

vi.mock('../supabaseClient', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: vi.fn(),
  },
}));

vi.mock('./offlineStorageService', () => ({
  offlineStorageService: {
    getWorkingSet: mocks.getWorkingSet,
    cacheWorkingSet: mocks.cacheWorkingSet,
  },
}));

vi.mock('./offlineOrderDirectFallback', () => ({
  sendOrderDirectFallback: mocks.sendFallback,
}));

import {
  getOperationPatchId,
  isConflictReason,
  isMissingRpcError,
  resolveServerVersion,
  sendOfflineSyncItem,
  updateWorkingSetsFromServerOrder,
} from './offlineSyncTransport';

describe('offlineSyncTransport', () => {
  it('resolve versão, razões de conflito e operationId com segurança sem any', () => {
    expect(isConflictReason('VERSION_CONFLICT')).toBe(true);
    expect(isConflictReason('OTHER')).toBe(false);
    expect(isMissingRpcError({ code: 'PGRST202' })).toBe(true);
    expect(getOperationPatchId({ operationId: 'op-99' })).toBe('op-99');
    expect(getOperationPatchId({})).toBeUndefined();
    expect(
      resolveServerVersion(
        { success: true, server_state: { order_data: { syncVersion: 7 } } },
        2,
      ),
    ).toBe(7);
  });

  it('usa fallback direto em pedidos quando sync_entity_operation não existe no servidor', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } });
    mocks.sendFallback.mockResolvedValueOnce({ success: true, server_version: 3 });

    const res = await sendOfflineSyncItem({
      id: 'evt-1',
      entityType: 'order',
      entityId: 'ord-1',
      operation: 'update',
      expectedVersion: 1,
      idempotencyKey: 'evt-1',
      payload: { event_type: 'ORDER_UPDATE', order_data_patch: {} },
      status: 'pending',
      retryCount: 0,
      createdAt: '2026-11-23T00:00:00Z',
      updatedAt: '2026-11-23T00:00:00Z',
    });

    expect(res.success).toBe(true);
    expect(mocks.sendFallback).toHaveBeenCalledOnce();
  });

  it('registra aviso em vez de suprimir silenciosamente erro ao atualizar working set', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.getWorkingSet.mockRejectedValue(new Error('storage full'));

    await updateWorkingSetsFromServerOrder('ord-1', 'delivered', { deliveryStatus: 'delivered' });

    expect(warnSpy).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });
});
