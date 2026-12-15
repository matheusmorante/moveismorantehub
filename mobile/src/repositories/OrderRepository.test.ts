import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getAll: vi.fn(), database: vi.fn(), migrate: vi.fn() }));
vi.mock('../services/sqlite/database', () => ({ getSQLiteDatabase: mocks.database }));
vi.mock('../services/sqlite/migrations', () => ({ runMigrations: mocks.migrate }));

import { OrderRepository } from './OrderRepository';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.database.mockResolvedValue({ getAllAsync: mocks.getAll });
  mocks.migrate.mockResolvedValue(undefined);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('leitura local dos snapshots solicitados', () => {
  it('consulta somente IDs distintos, em lotes limitados, preservando versão e pendência', async () => {
    const ids = Array.from({ length: 205 }, (_, index) => `order-${index}`);
    mocks.getAll
      .mockResolvedValueOnce([{ id: ids[0], order_data: '{"__orderSummary":true}', version: 2, updated_at: 'a', is_pending_local: 1 }])
      .mockResolvedValueOnce([{ id: ids[100], order_data: '{"items":[1]}', version: 3, updated_at: 'b', is_pending_local: 0 }])
      .mockResolvedValueOnce([{ id: ids[200], order_data: 'invalid-json', version: 1, updated_at: 'c', is_pending_local: 0 }]);

    const result = await OrderRepository.listSnapshotStates([...ids, ids[0]]);
    expect(mocks.getAll).toHaveBeenCalledTimes(3);
    expect(mocks.getAll.mock.calls.map(([, params]) => params.length)).toEqual([100, 100, 5]);
    expect(mocks.getAll.mock.calls[0][0]).toContain('WHERE id IN (');
    expect(mocks.getAll.mock.calls[0][1]).toEqual(ids.slice(0, 100));
    expect(result).toEqual([
      { id: ids[0], orderData: { __orderSummary: true }, version: 2, updatedAt: 'a', isPendingLocal: true },
      { id: ids[100], orderData: { items: [1] }, version: 3, updatedAt: 'b', isPendingLocal: false },
      { id: ids[200], orderData: {}, version: 1, updatedAt: 'c', isPendingLocal: false },
    ]);
  });

  it('usa a leitura anterior se o armazenamento ignorar o filtro de IDs', async () => {
    mocks.getAll.mockResolvedValue([{ id: 'unrelated' }]);
    const fallback = vi.spyOn(OrderRepository, 'list').mockResolvedValue([
      { id: 'requested', status: 'scheduled', orderData: {}, version: 1, updatedAt: 'now', isPendingLocal: true },
    ]);
    const result = await OrderRepository.listSnapshotStates(['requested']);
    expect(fallback).toHaveBeenCalledOnce();
    expect(result[0]).toMatchObject({ id: 'requested', isPendingLocal: true });
  });

  it('descarta resultados parciais e usa a leitura anterior se um lote falhar', async () => {
    const ids = Array.from({ length: 101 }, (_, index) => `order-${index}`);
    mocks.getAll.mockResolvedValueOnce([{ id: ids[0], order_data: '{}', version: 1, updated_at: 'a', is_pending_local: 0 }]);
    mocks.getAll.mockRejectedValueOnce(new Error('Falha no armazenamento'));
    const fallback = vi.spyOn(OrderRepository, 'list').mockResolvedValue([
      { id: ids[100], status: 'scheduled', orderData: {}, version: 2, updatedAt: 'b', isPendingLocal: true },
    ]);
    const result = await OrderRepository.listSnapshotStates(ids);
    expect(fallback).toHaveBeenCalledOnce();
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: ids[100], isPendingLocal: true });
  });

  it('interrompe lotes locais quando a consulta é cancelada', async () => {
    const controller = new AbortController();
    mocks.getAll.mockImplementationOnce(async () => { controller.abort(); return []; });
    const result = await OrderRepository.listSnapshotStates(Array.from({ length: 101 }, (_, index) => `order-${index}`), controller.signal);
    expect(result).toEqual([]);
    expect(mocks.getAll).toHaveBeenCalledOnce();
  });
});
