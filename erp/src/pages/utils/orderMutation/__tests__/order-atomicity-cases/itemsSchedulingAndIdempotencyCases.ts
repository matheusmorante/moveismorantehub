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

export function registerItemsSchedulingAndIdempotencyCases({
  mocks,
  testIdentity,
  scheduledSale,
  splitPayments,
  statementTimeout,
}: OrderAtomicityCaseContext) {
  it('não envia notificação ao editar um pedido de teste', async () => {
    const testOrder = {
      ...scheduledSale,
      id: 'pedido-teste',
      is_test: true,
      orderIndex: 123,
      customerData: { id: 'cliente-teste' },
    };
    mocks.rpc.mockResolvedValue({ data: { order_data: testOrder }, error: null });

    await executeUpdateOrder('pedido-teste', { observation: 'ajuste de teste' } as any, testOrder as any);

    expect(mocks.dispatchUpdateNotifications).not.toHaveBeenCalled();
  });

  it('guarda a versão conferida do pedido dentro da transação comercial e de estoque', async () => {
    mocks.rpc.mockResolvedValue({ data: { order_data: scheduledSale }, error: null });

    await executeUpdateOrder(
      'pedido-1',
      { observation: 'alteração confirmada' } as any,
      { ...scheduledSale, id: 'pedido-1' } as any,
      '2026-10-09T10:00:00.000Z'
    );

    expect(mocks.rpc).toHaveBeenCalledWith(
      'update_order_with_inventory_transaction_if_version',
      expect.objectContaining({
        p_order_id: 'pedido-1',
        p_expected_updated_at: '2026-10-09T10:00:00.000Z',
        p_items: scheduledSale.items,
        p_payments: scheduledSale.payments,
      })
    );
  });

  it('não perde os pagamentos quando salvar um pedido existente pelo fluxo de salvar', async () => {
    const updateOrder = vi.fn().mockResolvedValue(undefined);
    const existingSale = { id: 'pedido-1', payments: splitPayments };

    await expect(executeSaveOrder(existingSale as any, updateOrder)).resolves.toBe('pedido-1');

    expect(updateOrder).toHaveBeenCalledTimes(1);
    expect(updateOrder).toHaveBeenCalledWith('pedido-1', existingSale);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('não grava pedido por fallback quando a RPC ou a movimentação falha', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('falha na movimentação') });

    await expect(executeSaveOrder(scheduledSale as any, vi.fn())).rejects.toThrow(
      'falha na movimentação'
    );
    expect(mocks.from.mock.calls.every(([table]) => table === 'products')).toBe(true);
    expect(mocks.recordHistory).not.toHaveBeenCalled();
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
  });

  it('bloqueia no serviço/backend agendamento com período de data ou horário inválido antes da RPC', async () => {
    const invalidDateRangeSale = {
      ...scheduledSale,
      shipping: {
        deliveryMethod: 'delivery',
        scheduling: {
          dateType: 'range',
          date: '2026-10-22',
          endDate: '2026-10-20',
          type: 'range',
          startTime: '09:00',
          endTime: '12:00',
        },
      },
    };

    await expect(executeSaveOrder(invalidDateRangeSale as any, vi.fn())).rejects.toThrow(
      'A data final não pode ser anterior à data inicial.'
    );
    expect(mocks.rpc).not.toHaveBeenCalled();

    const invalidTimeRangeSale = {
      ...scheduledSale,
      shipping: {
        deliveryMethod: 'delivery',
        scheduling: {
          dateType: 'fixed',
          date: '2026-10-22',
          endDate: '',
          type: 'range',
          startTime: '14:00',
          endTime: '13:00',
        },
      },
    };

    await expect(
      executeUpdateOrder('pedido-1', invalidTimeRangeSale as any, async () => scheduledSale as any)
    ).rejects.toThrow('O horário final deve ser posterior ao horário inicial.');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('recupera rascunho já persistido quando a criação colide na chave de idempotência', async () => {
    const draftOrder = { ...scheduledSale, status: 'draft', orderIndex: 123 };
    const orderQuery: any = {
      select: vi.fn(() => orderQuery),
      eq: vi.fn(() => orderQuery),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: '550e8400-e29b-41d4-a716-446655440010', status: 'draft', order_type: 'sale', order_index: 123 },
        error: null,
      }),
    };
    mocks.from.mockImplementation((table: string) =>
      table === 'orders'
        ? orderQuery
        : { select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) }
    );
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'P0001', message: 'Identificador do pedido já utilizado com conteúdo diferente' },
    });
    const updateOrder = vi.fn().mockResolvedValue(undefined);

    await expect(
      executeSaveOrder(draftOrder as any, updateOrder, {
        idempotencyKey: '550e8400-e29b-41d4-a716-446655440010',
      })
    ).resolves.toBe('550e8400-e29b-41d4-a716-446655440010');

    expect(updateOrder).toHaveBeenCalledWith(
      '550e8400-e29b-41d4-a716-446655440010',
      expect.objectContaining({ id: '550e8400-e29b-41d4-a716-446655440010', status: 'draft' })
    );
  });

  it('informa quando a chave de idempotência já pertence a pedido finalizado sem duplicar', async () => {
    const orderQuery: any = {
      select: vi.fn(() => orderQuery),
      eq: vi.fn(() => orderQuery),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: '550e8400-e29b-41d4-a716-446655440010', status: 'scheduled', order_type: 'sale', order_index: 13702 },
        error: null,
      }),
    };
    mocks.from.mockImplementation((table: string) =>
      table === 'orders'
        ? orderQuery
        : { select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) }
    );
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'P0001', message: 'Identificador do pedido já utilizado com conteúdo diferente' },
    });
    const updateOrder = vi.fn();

    await expect(
      executeSaveOrder({ ...scheduledSale, orderIndex: 13702 } as any, updateOrder, {
        idempotencyKey: '550e8400-e29b-41d4-a716-446655440010',
      })
    ).rejects.toThrow('O pedido #13702 já foi salvo anteriormente');

    expect(updateOrder).not.toHaveBeenCalled();
  });

  it('rejeita item composto inline sem consultar banco e reutiliza validação em cache curto', async () => {
    await expect(
      assertOrderHasNoCompositionLines({
        orderType: 'sale',
        items: [{ description: 'Conjunto Quarto', itemType: 'composition' } as any],
      })
    ).rejects.toThrow('serve apenas para selecionar os componentes');
    expect(mocks.from).not.toHaveBeenCalled();

    const productId = '11111111-1111-4111-8111-111111111111';
    mocks.from.mockReturnValue({
      select: () => ({
        in: () => Promise.resolve({ data: [{ id: productId, name: 'Mesa', item_type: 'product' }], error: null }),
      }),
    });

    await assertOrderHasNoCompositionLines({ orderType: 'sale', items: [{ productId } as any] });
    await assertOrderHasNoCompositionLines({ orderType: 'sale', items: [{ productId } as any] });
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });
}
