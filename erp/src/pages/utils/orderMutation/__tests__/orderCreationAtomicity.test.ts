import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  getNextOrderIndex: vi.fn(async () => 123),
  resolveCustomerSnapshot: vi.fn(async (order: any) => order),
  ensureFiscalSnapshots: vi.fn(async (items: any[], _nfeData: any, resolveActual?: (items: any[], nfeData: any) => Promise<any[]>) =>
    resolveActual ? resolveActual(items, _nfeData) : items
  ),
  recordHistory: vi.fn(),
  syncCustomer: vi.fn(),
  dispatchNotifications: vi.fn(),
  dispatchUpdateNotifications: vi.fn(),
  invalidateQueries: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock('@/lib/queryClient', () => ({
  queryClient: { invalidateQueries: mocks.invalidateQueries },
}));
vi.mock('../../orderCode', () => ({
  getNextOrderIndex: mocks.getNextOrderIndex,
  getOrderIndex: (order: any) =>
    order?.orderIndex ?? order?.order_index ?? order?.order_data?.orderIndex ?? null,
  resolveOrderIndexForUpdate: () => 123,
}));
vi.mock('../../orderSnapshotResolution', () => ({
  resolveOrderCustomerSnapshot: mocks.resolveCustomerSnapshot,
  buildOrderPersistencePayload: (order: any) => ({
    order_index: Number(order.orderIndex || order.orderNumber || 0) || null,
    order_number: String(order.orderIndex || order.orderNumber || ''),
    order_type: order.orderType,
    status: order.status,
    order_data: order,
  }),
}));
vi.mock('../../orderFiscalSnapshotService', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    ensureOrderItemsHaveFiscalSnapshots: (items: any[], nfeData: any) =>
      mocks.ensureFiscalSnapshots(items, nfeData, actual.ensureOrderItemsHaveFiscalSnapshots),
  };
});
vi.mock('../orderCrmSyncService', () => ({
  ensureCustomerInCrm: async () => undefined,
  syncCustomerToCrmBackground: mocks.syncCustomer,
}));
vi.mock('../orderNotificationDispatcher', () => ({
  dispatchOrderCreationNotifications: mocks.dispatchNotifications,
  dispatchOrderUpdateNotifications: mocks.dispatchUpdateNotifications,
}));
vi.mock('../orderStatusWorkflowService', () => ({ recordOrderStatusHistory: mocks.recordHistory }));

import { executeSaveOrder } from '../orderCreationService';
import { executeUpdateOrder } from '../orderUpdateService';
import { assertOrderHasNoCompositionLines, clearVerifiedCompositionProductCache } from '../orderCompositionRules';
import { setPersistedOrderDataSnapshot } from '../../orderMapper';
import { bindTestArtifactContext, clearTestArtifactContext } from '../../../../../../shared-utils/testing/testArtifactContext';
import { registerOrderTestArtifactGuardCases } from './orderTestArtifactGuardCases';
import { registerOrderPaymentPersistenceCases } from './orderPaymentPersistenceCases';

import { registerRetriesAndSnapshotsCases } from './order-atomicity-cases/retriesAndSnapshotsCases';
import { registerStatusAndCancellationSnapshotCases } from './order-atomicity-cases/statusAndCancellationSnapshotCases';
import { registerItemsSchedulingAndIdempotencyCases } from './order-atomicity-cases/itemsSchedulingAndIdempotencyCases';
const testIdentity = {
  runId: '550e8400-e29b-41d4-a716-446655440000',
  ownerId: '550e8400-e29b-41d4-a716-446655440001',
};

const scheduledSale = {
  orderType: 'sale',
  status: 'scheduled',
  items: [{
    productId: '00000000-0000-0000-0000-000000000001',
    quantity: 1,
    fiscalSnapshotVersion: 1,
    fiscal: { commercialUnit: 'UN', taxableUnit: 'UN' },
  }],
  payments: [],
};

const splitPayments = [
  { method: 'PIX', amount: 500, fee: 0, feeType: 'fixed', status: 'PAGO', installments: 1 },
  {
    method: 'Cartão de Crédito',
    amount: 250,
    fee: 12.5,
    feeType: 'percentage',
    status: 'PENDENTE',
    installments: 2,
  },
];

const statementTimeout = { code: '57014', message: 'canceling statement due to statement timeout' };

describe('cadastro de pedido com estoque atômico', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearVerifiedCompositionProductCache();
    mocks.from.mockReset();
    mocks.from.mockImplementation((table: string) => {
      if (table !== 'products') throw new Error(`Unexpected table: ${table}`);
      return { select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) };
    });
    mocks.resolveCustomerSnapshot.mockImplementation(async (order: any) => order);
    mocks.ensureFiscalSnapshots.mockImplementation(
      async (items: any[], nfeData: any, resolveActual?: (items: any[], nfeData: any) => Promise<any[]>) =>
        resolveActual ? resolveActual(items, nfeData) : items
    );
    clearTestArtifactContext();
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    mocks.invalidateQueries.mockResolvedValue(undefined);
  });

  const ctx = { mocks, testIdentity, scheduledSale, splitPayments, statementTimeout };
  registerRetriesAndSnapshotsCases(ctx);
  registerStatusAndCancellationSnapshotCases(ctx);
  registerOrderTestArtifactGuardCases({
    mocks,
    scheduledSale,
    testIdentity,
    executeSaveOrder,
    bindTestArtifactContext,
  });

  it('envia somente itens normais vinculados à RPC ao criar ou atender a venda', async () => {
    const items = [
      {
        productId: 'normal', condition: 'novo', quantity: 1,
        fiscalSnapshotVersion: 1, fiscal: { commercialUnit: 'UN', taxableUnit: 'UN' },
      },
      { productId: 'salvado', variationId: 'var-s', condition: 'salvado', quantity: 1 },
      { productId: 'usado', variationId: 'var-u', condition: 'usado', quantity: 1 },
    ];
    const order = { ...scheduledSale, items };
    mocks.rpc.mockResolvedValue({
      data: { id: 'pedido-1', order_index: 123, order_data: order },
      error: null,
    });

    await executeSaveOrder(order as any, vi.fn());
    const createdItems = mocks.rpc.mock.calls[0][1].p_items;
    expect(createdItems.map((item: any) => item.productId)).toEqual([
      'normal',
      undefined,
      undefined,
    ]);
    expect(createdItems.slice(1)).toEqual([
      expect.objectContaining({
        condition: 'salvado', isTemporaryProduct: true, fiscalSnapshotVersion: 1,
        fiscal: { commercialUnit: 'UN', taxableUnit: 'UN' },
      }),
      expect.objectContaining({
        condition: 'usado', isTemporaryProduct: true, fiscalSnapshotVersion: 1,
        fiscal: { commercialUnit: 'UN', taxableUnit: 'UN' },
      }),
    ]);

    mocks.rpc.mockClear();
    await executeUpdateOrder(
      'pedido-1',
      { status: 'fulfilled' } as any,
      {
        ...order,
        id: 'pedido-1',
        orderIndex: 123,
        items: createdItems,
      } as any
    );
    expect(mocks.rpc.mock.calls[0][1].p_items).toEqual(createdItems);
  });

  registerOrderPaymentPersistenceCases(mocks, scheduledSale, splitPayments);
  registerItemsSchedulingAndIdempotencyCases(ctx);
});
