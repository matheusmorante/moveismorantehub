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

export function registerRetriesAndSnapshotsCases({
  mocks,
  testIdentity,
  scheduledSale,
  splitPayments,
  statementTimeout,
}: OrderAtomicityCaseContext) {
  it('repete uma criação cancelada pelo PostgreSQL com os mesmos argumentos e notifica uma vez', async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: statementTimeout })
      .mockResolvedValueOnce({
        data: { id: 'saved-order', order_index: 123, order_data: scheduledSale },
        error: null,
      });

    await expect(executeSaveOrder({ ...scheduledSale, orderIndex: 123 } as any, vi.fn(), {
      idempotencyKey: 'sale-request-id',
    })).resolves.toBe('saved-order');
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.rpc.mock.calls[1]).toEqual(mocks.rpc.mock.calls[0]);
    expect(mocks.dispatchNotifications).toHaveBeenCalledOnce();
  });

  it('propaga a falha de transporte sem repetir uma gravação de resultado incerto', async () => {
    const transportError = { code: '', message: 'Failed to fetch' };
    mocks.rpc.mockResolvedValueOnce({ data: null, error: transportError });

    await expect(executeSaveOrder({ ...scheduledSale, orderIndex: 123 } as any, vi.fn()))
      .rejects.toEqual(transportError);
    expect(mocks.rpc).toHaveBeenCalledOnce();
    expect(mocks.dispatchNotifications).not.toHaveBeenCalled();
  });

  it('protege a repetição de uma atualização contra edição concorrente', async () => {
    const current = { ...scheduledSale, id: 'saved-order', orderIndex: 123, updatedAt: '2026-11-21T13:00:00.000Z' } as any;
    setPersistedOrderDataSnapshot(current, current);
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: statementTimeout })
      .mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'ORDER_VERSION_CONFLICT' } });

    await expect(executeUpdateOrder(current.id, { status: 'fulfilled' }, current))
      .rejects.toThrow('O pedido mudou durante o salvamento.');
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    const [, initial] = mocks.rpc.mock.calls[0];
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'update_order_with_inventory_transaction_if_version', {
      p_order_id: initial.p_order_id,
      p_expected_updated_at: current.updatedAt,
      p_order_payload: initial.p_order_payload,
      p_items: initial.p_items,
      p_payments: initial.p_payments,
    });
    expect(mocks.dispatchUpdateNotifications).not.toHaveBeenCalled();
  });

  it('recupera a versão persistida para repetir o registro de uma ação pós-venda recém-criada', async () => {
    const updatedAt = '2026-11-21T13:00:00.000Z';
    const orderData = { ...scheduledSale, orderIndex: 123 };
    const select = vi.fn().mockReturnValue({
      eq: () => ({
        single: async () => ({
          data: { order_data: orderData, updated_at: updatedAt },
          error: null,
        }),
      }),
    });
    mocks.from.mockReturnValue({ select });
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: statementTimeout })
      .mockResolvedValueOnce({ data: { order_data: orderData }, error: null });

    await executeUpdateOrder('saved-order', { isButtonsClicked: { sendCustomerReviews: true } },
      undefined, undefined, { metadataOnly: true });

    expect(mocks.from).toHaveBeenCalledWith('orders');
    expect(select).toHaveBeenCalledWith(expect.stringContaining('updated_at'));
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'update_order_with_inventory_transaction_if_version',
      expect.objectContaining({ p_order_id: 'saved-order', p_expected_updated_at: updatedAt }));
    expect(mocks.dispatchUpdateNotifications).not.toHaveBeenCalled();
  });

  it('prepara o snapshot do cliente e os snapshots fiscais dos itens em paralelo na criação', async () => {
    let customerStarted = false;
    let fiscalStarted = false;
    let resolveCustomer!: (order: any) => void;
    let resolveFiscal!: (items: any[]) => void;
    mocks.resolveCustomerSnapshot.mockImplementation((_order: any) => {
      customerStarted = true;
      return new Promise((resolve) => { resolveCustomer = resolve; });
    });
    mocks.ensureFiscalSnapshots.mockImplementation((_items: any[]) => {
      fiscalStarted = true;
      return new Promise((resolve) => { resolveFiscal = resolve; });
    });
    mocks.rpc.mockResolvedValue({
      data: { id: 'saved-order', order_data: scheduledSale, order_index: 123 },
      error: null,
    });

    const pendingSave = executeSaveOrder(
      { ...scheduledSale, status: 'draft', orderIndex: 123, customerData: { id: 'customer' } } as any,
      vi.fn()
    );
    const startedInParallel = customerStarted && fiscalStarted;
    resolveCustomer({ ...scheduledSale, status: 'draft', orderIndex: 123, customerData: { id: 'customer' } });
    resolveFiscal(scheduledSale.items);
    await pendingSave;

    expect(startedInParallel).toBe(true);
  });

  it('prepara o snapshot do cliente e os snapshots fiscais dos itens em paralelo na edição', async () => {
    let customerStarted = false;
    let fiscalStarted = false;
    let resolveCustomer!: (order: any) => void;
    let resolveFiscal!: (items: any[]) => void;
    mocks.resolveCustomerSnapshot.mockImplementation((_order: any) => {
      customerStarted = true;
      return new Promise((resolve) => { resolveCustomer = resolve; });
    });
    mocks.ensureFiscalSnapshots.mockImplementation((_items: any[]) => {
      fiscalStarted = true;
      return new Promise((resolve) => { resolveFiscal = resolve; });
    });
    mocks.rpc.mockResolvedValue({ data: { order_data: scheduledSale }, error: null });
    const current: any = {
      ...scheduledSale,
      id: 'order-to-edit',
      orderIndex: 123,
      updatedAt: '2026-10-18T12:00:00Z',
      customerData: { id: 'customer' },
    };

    const pendingUpdate = executeUpdateOrder(
      current.id,
      { items: scheduledSale.items } as any,
      current,
      current.updatedAt
    );
    await vi.waitFor(() => expect(customerStarted && fiscalStarted).toBe(true));
    const startedInParallel = customerStarted && fiscalStarted;
    resolveCustomer(current);
    resolveFiscal(scheduledSale.items);
    await pendingUpdate;

    expect(startedInParallel).toBe(true);
  });

  it('consulta o pedido e valida os produtos em paralelo antes de concluir o rascunho', async () => {
    let resolveOrder!: (value: unknown) => void;
    let productLookupStarted = false;
    const orderQuery: any = {};
    orderQuery.select = vi.fn(() => orderQuery);
    orderQuery.eq = vi.fn(() => orderQuery);
    orderQuery.single = vi.fn(() => new Promise((resolve) => { resolveOrder = resolve; }));
    mocks.from.mockImplementation((table: string) => table === 'orders'
      ? orderQuery
      : { select: () => ({ in: () => {
        productLookupStarted = true;
        return Promise.resolve({ data: [], error: null });
      } }) });
    mocks.rpc.mockResolvedValue({ data: { order_data: scheduledSale }, error: null });

    const update = executeUpdateOrder('draft-id', {
      ...scheduledSale,
      orderIndex: 123,
      customerData: { id: 'customer' },
    } as any);
    expect(orderQuery.single).toHaveBeenCalledTimes(1);
    expect(productLookupStarted).toBe(true);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(orderQuery.select).toHaveBeenCalledWith(expect.not.stringContaining('*'));

    resolveOrder({ data: { order_data: { ...scheduledSale, status: 'draft' }, status: 'draft' }, error: null });
    await update;
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it('preserva snapshot, itens e pagamentos não editados ao salvar metadados fiscais', async () => {
    const raw = { ...scheduledSale, id: 'pedido-1', payments: splitPayments,
      items: [{ ...scheduledSale.items[0], id: 'snapshot-item' }],
      customerData: { id: 'customer', fullName: 'Nome histórico' },
      shipping: { deliveryMethod: 'pickup', deliveryAddress: { street: 'Endereço histórico' } } };
    const current: any = { ...raw, updatedAt: '2026-10-18T12:00:00Z',
      items: [{ ...raw.items[0], id: 'normalized-row-id' }],
      customerData: { id: 'customer', fullName: 'Nome reidratado' },
      shipping: { deliveryMethod: 'pickup' } };
    setPersistedOrderDataSnapshot(current, raw);
    const nfeDraft = { '2': { items: [{ fiscal: { ncm: '123' } }] } };
    mocks.rpc.mockResolvedValue({ data: { order_data: { ...raw, nfeDraft } }, error: null });

    await executeUpdateOrder('pedido-1', { nfeDraft } as any, current, current.updatedAt, { metadataOnly: true });

    const [, args] = mocks.rpc.mock.calls[0];
    expect(args.p_order_payload.order_data).toEqual({ ...raw, nfeDraft });
    expect(args.p_items).toEqual(raw.items);
    expect(args.p_payments).toEqual(raw.payments);
    expect(args.p_expected_updated_at).toBe(current.updatedAt);
    expect(mocks.dispatchUpdateNotifications).not.toHaveBeenCalled();
    expect(mocks.syncCustomer).not.toHaveBeenCalled();
  });

  it.each([
    { previousStatus: 'fulfilled', status: 'scheduled', autoFulfillExempt: true },
    { previousStatus: 'scheduled', status: 'fulfilled' },
    { previousStatus: 'scheduled', status: 'cancelled' },
  ])('preserva linhas e pagamentos originais em mudança apenas de status para $status', async ({ previousStatus, ...changes }) => {
    const raw = { ...scheduledSale, id: 'pedido-status', status: previousStatus,
      items: [{ ...scheduledSale.items[0], id: 'snapshot-item', retainedLineAudit: 'original' }],
      payments: splitPayments };
    const current: any = { ...raw, updatedAt: '2026-10-18T12:00:00Z',
      items: [{ ...raw.items[0], id: 'normalized-row-id' }],
      payments: [{ ...splitPayments[0], id: 'normalized-payment-id' }] };
    setPersistedOrderDataSnapshot(current, raw);
    mocks.rpc.mockResolvedValue({ data: { order_data: { ...raw, ...changes } }, error: null });

    await executeUpdateOrder(raw.id, changes as any, current, current.updatedAt);

    const [, args] = mocks.rpc.mock.calls[0];
    expect(args.p_order_payload.order_data).toEqual({ ...raw, ...changes });
    expect(args.p_items).toEqual(raw.items);
    expect(args.p_order_payload.items).toEqual(raw.items);
    expect(args.p_payments).toEqual(raw.payments);
  });

  it('impede concluir a venda inteira quando o snapshot original tem vários agendamentos', async () => {
    const raw = { ...scheduledSale, id: 'pedido-status', shipping: { deliveryMethod: 'delivery', scheduling: {
      date: '2026-11-20', time: '09:00', startTime: '09:00', type: 'fixed', appointments: [
        { id: 'a', itemIds: ['item-a'], scheduling: { date: '2026-11-20', time: '09:00', type: 'fixed' } },
        { id: 'b', itemIds: ['item-b'], scheduling: { date: '2026-11-21', time: '09:00', type: 'fixed' } },
      ],
    } } };
    const current: any = { ...scheduledSale, id: raw.id, updatedAt: '2026-10-18T12:00:00Z' };
    setPersistedOrderDataSnapshot(current, raw);
    await expect(executeUpdateOrder(raw.id, { status: 'fulfilled' }, current, current.updatedAt))
      .rejects.toThrow('A conclusão individual de cada agendamento ainda não está disponível');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('consulta o snapshot original quando o proprietário de metadados não possui WeakMap', async () => {
    const raw = { ...scheduledSale, payments: splitPayments, customRetainedField: { source: 'audit' } };
    const query: any = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { order_data: raw }, error: null }) };
    mocks.from.mockReturnValue(query);
    mocks.rpc.mockResolvedValue({ data: { order_data: raw }, error: null });
    const current: any = { ...scheduledSale, id: 'pedido-1', updatedAt: '2026-10-18T12:00:00Z' };

    await executeUpdateOrder('pedido-1', { fiscalContext: { finalConsumer: true } }, current, current.updatedAt, { metadataOnly: true });

    expect(mocks.rpc.mock.calls[0][1].p_order_payload.order_data).toEqual({ ...raw, fiscalContext: { finalConsumer: true } });
  });

  it('preserva alterações explícitas de itens no backfill fiscal de metadados', async () => {
    const raw = { ...scheduledSale, payments: splitPayments, retainedAudit: 'original' };
    const current: any = { ...raw, id: 'pedido-1', updatedAt: '2026-10-18T12:00:00Z' };
    setPersistedOrderDataSnapshot(current, raw);
    const items = raw.items.map(item => ({ ...item, fiscal: { ...item.fiscal, ncm: '94036000' } }));
    mocks.rpc.mockResolvedValue({ data: { order_data: { ...raw, items } }, error: null });

    await executeUpdateOrder('pedido-1', { items }, current, current.updatedAt, { metadataOnly: true });

    expect(mocks.rpc.mock.calls[0][1].p_items).toEqual(items);
    expect(mocks.rpc.mock.calls[0][1].p_order_payload.order_data).toEqual({ ...raw, items });
  });

  it('não grava metadados sem conferir o snapshot original', async () => {
    const query: any = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: { message: 'offline' } }) };
    mocks.from.mockReturnValue(query);
    await expect(executeUpdateOrder('pedido-1', { nfeDraft: {} }, { ...scheduledSale, id: 'pedido-1' } as any, undefined, { metadataOnly: true }))
      .rejects.toThrow('Não foi possível conferir o snapshot original');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
}
