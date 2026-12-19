import { expect, it, vi } from 'vitest';
import { executeSaveOrder } from '../../orderCreationService';
import { executeUpdateOrder } from '../../orderUpdateService';
import {
  assertOrderHasNoCompositionLines,
  clearVerifiedCompositionProductCache,
} from '../../orderCompositionRules';
import { setPersistedOrderDataSnapshot } from '../../../orderMapper';
import {
  bindTestArtifactContext,
  clearTestArtifactContext,
} from '../../../../../../../shared-utils/testing/testArtifactContext';

export type OrderAtomicityCaseContext = {
  mocks: Record<string, any>;
  testIdentity: { runId: string; ownerId: string };
  scheduledSale: Record<string, any>;
  splitPayments: Array<Record<string, any>>;
  statementTimeout: { code: string; message: string };
};

export function registerStatusAndCancellationSnapshotCases({
  mocks,
  testIdentity,
  scheduledSale,
  splitPayments,
  statementTimeout,
}: OrderAtomicityCaseContext) {
  it('envia o pedido à RPC que também grava as movimentações', async () => {
    mocks.rpc.mockResolvedValue({
      data: { id: 'pedido-1', order_index: 123, order_data: scheduledSale },
      error: null,
    });

    await expect(executeSaveOrder(scheduledSale as any, vi.fn())).resolves.toBe('pedido-1');
    expect(mocks.rpc).toHaveBeenCalledWith(
      'create_order_with_inventory_transaction',
      expect.objectContaining({ p_order_id: expect.any(String), p_items: scheduledSale.items })
    );
    expect(mocks.from.mock.calls.every(([table]) => table === 'products')).toBe(true);
    expect(mocks.dispatchNotifications).toHaveBeenCalledTimes(1);
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['orders'] });
  });

  it('grava orçamento concluído com status quoted pela RPC existente', async () => {
    const budget = { orderType: 'budget', status: 'quoted', items: [], payments: [] };
    mocks.rpc.mockResolvedValue({
      data: { id: 'orcamento-1', order_index: 123, order_data: budget },
      error: null,
    });

    await expect(executeSaveOrder(budget as any, vi.fn())).resolves.toBe('orcamento-1');

    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith(
      'create_order_with_inventory_transaction',
      expect.objectContaining({ p_order_payload: expect.objectContaining({ status: 'quoted' }) })
    );
    expect(mocks.from.mock.calls.every(([table]) => table === 'products')).toBe(true);
  });

  it('bloqueia status quoted para registros que não são orçamentos', async () => {
    await expect(
      executeSaveOrder({ ...scheduledSale, status: 'quoted' } as any, vi.fn())
    ).rejects.toThrow('Somente orçamentos podem ser cadastrados com este status');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.getNextOrderIndex).not.toHaveBeenCalled();
  });

  it('invalida a lista de pedidos depois que a atualização persiste com sucesso', async () => {
    mocks.rpc.mockResolvedValue({ data: { order_data: scheduledSale }, error: null });

    await executeUpdateOrder(
      'pedido-1',
      { observation: 'alteração confirmada' } as any,
      { ...scheduledSale, id: 'pedido-1', orderIndex: 123 } as any
    );

    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['orders'] });
  });

  it('bloqueia a mudança para quoted em venda antes de chamar a RPC', async () => {
    await expect(
      executeUpdateOrder(
        'pedido-1',
        { status: 'quoted' } as any,
        { ...scheduledSale, id: 'pedido-1', orderIndex: 123 } as any
      )
    ).rejects.toThrow('Somente orçamentos podem ser cadastrados com este status');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('preserva o snapshot fiscal ao cancelar pedido quando currentOrder tem updatedAt e ausência no WeakMap', async () => {
    const originalOrderData = {
      ...scheduledSale,
      items: [{ productId: 'prod-fiscal', quantity: 2, fiscal: { cst: '102' } }],
    };
    mocks.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { order_data: originalOrderData },
            error: null,
          }),
        }),
      }),
    });
    mocks.rpc.mockResolvedValue({
      data: { order_data: { ...originalOrderData, status: 'cancelled' } },
      error: null,
    });

    await expect(
      executeUpdateOrder(
        'pedido-fiscal-1',
        { status: 'cancelled' } as any,
        {
          ...scheduledSale,
          id: 'pedido-fiscal-1',
          updatedAt: '2026-10-14T01:30:00.000Z',
        } as any
      )
    ).resolves.toBeUndefined();

    expect(mocks.rpc).toHaveBeenCalledWith(
      'create_order_with_inventory_transaction',
      expect.objectContaining({
        p_order_id: 'pedido-fiscal-1',
        p_order_payload: expect.objectContaining({
          status: 'cancelled',
          order_data: expect.objectContaining({
            status: 'cancelled',
            items: originalOrderData.items,
          }),
        }),
      })
    );
  });

  it('usa fallback seguro para merged ao cancelar pedido se banco retornar order_data vazio sem lançar erro', async () => {
    mocks.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: null,
          }),
        }),
      }),
    });
    mocks.rpc.mockResolvedValue({
      data: { order_data: { ...scheduledSale, status: 'cancelled' } },
      error: null,
    });

    await expect(
      executeUpdateOrder(
        'pedido-fallback-1',
        { status: 'cancelled' } as any,
        {
          ...scheduledSale,
          id: 'pedido-fallback-1',
          updatedAt: '2026-10-14T01:30:00.000Z',
        } as any
      )
    ).resolves.toBeUndefined();

    expect(mocks.rpc).toHaveBeenCalledWith(
      'create_order_with_inventory_transaction',
      expect.objectContaining({
        p_order_id: 'pedido-fallback-1',
        p_order_payload: expect.objectContaining({
          status: 'cancelled',
        }),
      })
    );
  });

  it('usa uma chave estável de idempotência quando a fixture a fornece', async () => {
    mocks.rpc.mockResolvedValue({
      data: { id: '550e8400-e29b-41d4-a716-446655440010', order_index: 123, order_data: scheduledSale },
      error: null,
    });

    await executeSaveOrder(scheduledSale as any, vi.fn(), {
      idempotencyKey: '550e8400-e29b-41d4-a716-446655440010',
    });

    expect(mocks.rpc.mock.calls[0][1].p_order_id).toBe('550e8400-e29b-41d4-a716-446655440010');
  });
}
