// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), remove: vi.fn(), orders: vi.fn(), settings: vi.fn(), change: undefined as undefined | (() => void), orderChange: undefined as undefined | (() => void) }));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: {
  rpc: mocks.rpc, from: mocks.from, removeChannel: mocks.remove,
  channel: () => ({ on(_name: string, filter: { table: string }, callback: () => void) { if (filter.table === 'products') mocks.change = callback; return this; }, subscribe() { return this; } }),
  auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }) },
} }));
vi.mock('../settingsService', () => ({ getSettings: () => ({ stockNotificationConditions: ['novo'] }), subscribeToSettings: () => mocks.settings }));
vi.mock('../orderSyncQueries/sharedOrdersRealtime', () => ({ subscribeToOrderChanges: (callback: () => void) => { mocks.orderChange = callback; return mocks.orders; } }));
import { markAsRead, subscribeToNotifications } from '../notifications/notificationService';

beforeEach(() => {
  localStorage.clear(); vi.useFakeTimers();
  mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
    ? { data: [{ id: 'product', description: 'Mesa', stock: 0, has_variations: false, active: true, deleted: false, item_type: 'product', condition: 'novo' }], error: null }
    : { data: 0, error: null });
  const query: any = { select: () => query, eq: vi.fn().mockResolvedValue({ data: [], error: null }) };
  mocks.from.mockReturnValue(query);
});
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe('snapshot compartilhado de alertas', () => {
  it.each([
    { data: null, error: { code: '57014' } },
    { data: {}, error: null },
  ])('mantém o snapshot e dispensa a contagem após falha no resumo', async (response) => {
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalled());
      expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count');
      const snapshot = callback.mock.lastCall?.[0];
      mocks.rpc.mockClear();
      mocks.rpc.mockResolvedValueOnce(response);
      mocks.change?.();
      await vi.advanceTimersByTimeAsync(751);
      expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual(['notification_product_summaries']);
      expect(callback.mock.lastCall?.[0]).toEqual(snapshot);
    } finally { stop(); }
  });

  it('sino e dashboard compartilham a consulta e a leitura sem baixar os produtos outra vez', async () => {
    const first = vi.fn(), second = vi.fn();
    const stopA = subscribeToNotifications(first), stopB = subscribeToNotifications(second);
    try {
      await vi.waitFor(() => expect(first).toHaveBeenCalled());
      expect(mocks.rpc.mock.calls.filter(([name]) => name === 'notification_product_summaries')).toHaveLength(1);
      expect(first.mock.lastCall?.[0][0]).toMatchObject({ id: 'stock_zero_product', read: false });
      markAsRead('stock_zero_product');
      expect(second.mock.lastCall?.[0][0]).toMatchObject({ read: true });
      expect(mocks.rpc.mock.calls.filter(([name]) => name === 'notification_product_summaries')).toHaveLength(1);
      stopA(); expect(mocks.remove).not.toHaveBeenCalled(); stopB(); expect(mocks.remove).toHaveBeenCalledOnce();
    } finally { stopA(); stopB(); }
  });

  it('repete a leitura compartilhada se a primeira tentativa falhar', async () => {
    let attempts = 0;
    mocks.rpc.mockImplementation(async (name) => {
      if (name !== 'notification_product_summaries') return { data: 0, error: null };
      attempts += 1;
      return attempts === 1 ? { data: null, error: { code: '57014' } }
        : { data: [{ id: 'product', description: 'Mesa', stock: 0, active: true, item_type: 'product', condition: 'novo' }], error: null };
    });
    const first = vi.fn(), second = vi.fn();
    const stopA = subscribeToNotifications(first), stopB = subscribeToNotifications(second);
    try {
      await vi.waitFor(() => expect(second.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ id: 'stock_zero_product' }),
      ]));
      expect(attempts).toBe(2);
    } finally { stopA(); stopB(); }
  });

  it('preserva uma atualização recebida enquanto a leitura compartilhada está em andamento', async () => {
    let finishFirst: ((value: { data: unknown[]; error: null }) => void) | undefined;
    let productCalls = 0;
    mocks.rpc.mockImplementation((name) => {
      if (name !== 'notification_product_summaries') return Promise.resolve({ data: 0, error: null });
      productCalls += 1;
      if (productCalls === 1) return new Promise((resolve) => { finishFirst = resolve; });
      return Promise.resolve({ data: [], error: null });
    });
    const stopA = subscribeToNotifications(vi.fn()), stopB = subscribeToNotifications(vi.fn());
    try {
      mocks.change?.();
      await vi.advanceTimersByTimeAsync(751);
      finishFirst?.({ data: [], error: null });
      await vi.waitFor(() => expect(productCalls).toBe(2));
      expect(mocks.rpc.mock.calls.filter(([name]) => name === 'notification_draft_order_count')).toHaveLength(1);
    } finally { stopA(); stopB(); }
  });
  it('uma alteração invalida o snapshot e repete a leitura compacta com debounce', async () => {
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    await vi.waitFor(() => expect(callback).toHaveBeenCalled());
    mocks.change?.(); mocks.change?.();
    await vi.advanceTimersByTimeAsync(751);
    expect(mocks.rpc.mock.calls.filter(([name]) => name === 'notification_product_summaries')).toHaveLength(2);
    stop();
  });

  it('atualiza a contagem de rascunhos sem repetir o resumo de produtos', async () => {
    let count = 2;
    mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
      ? { data: [], error: null }
      : { data: count, error: null });
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ id: 'draft_orders_alert_2' }),
      ]));
      count = 1;
      mocks.rpc.mockClear();
      mocks.orderChange?.();
      await vi.advanceTimersByTimeAsync(751);
      expect(mocks.rpc).toHaveBeenCalledOnce();
      expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count');
      expect(callback.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ id: 'draft_orders_alert_1' }),
      ]);
    } finally { stop(); }
  });

  it('conserva os alertas quando a contagem de rascunhos é inválida', async () => {
    let count: number | null = 2;
    mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
      ? { data: [], error: null }
      : { data: count, error: null });
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ id: 'draft_orders_alert_2' }),
      ]));
      count = null;
      mocks.orderChange?.();
      await vi.advanceTimersByTimeAsync(751);
      expect(callback.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ id: 'draft_orders_alert_2' }),
      ]);
    } finally { stop(); }
  });

  it('preserva nome, identificador e nota do alerta da variação no contrato reduzido', async () => {
    mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
      ? { data: [{ id: 'parent', description: 'Mesa', has_variations: true, active: true, item_type: 'product', condition: 'novo',
        notification_config: { enabled: true, notifyCustom: 'Conferir reposição' },
        variations: [{ id: 'white', name: 'Branca', stock: 0 }],
      }], error: null }
      : { data: 0, error: null });
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalled());
      expect(callback.mock.lastCall?.[0]).toEqual([expect.objectContaining({
        id: 'stock_zero_var_parent_white', title: 'Variação sem Estoque',
        description: '"Mesa" (Branca) está sem estoque.\nNota: Conferir reposição', severity: 'critical',
      })]);
    } finally { stop(); }
  });

  it('mantém a desativação individual de avisos e a condição escolhida nas configurações', async () => {
    mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
      ? { data: [{ id: 'parent', description: 'Mesa', stock: 0, has_variations: false, active: true, item_type: 'product',
        condition: 'novo', notification_config: { enabled: false },
      }], error: null }
      : { data: 0, error: null });
    const callback = vi.fn(), stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalled());
      expect(callback.mock.lastCall?.[0]).toEqual([]);
      expect(mocks.rpc).toHaveBeenCalledWith('notification_product_summaries', { p_conditions: ['novo'] });
    } finally { stop(); }
  });
});
