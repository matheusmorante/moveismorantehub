// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), from: vi.fn(), remove: vi.fn(), orders: vi.fn(), orderSignals: vi.fn(), settings: vi.fn(),
  change: undefined as undefined | (() => void),
  orderChange: undefined as undefined | ((event?: { reason: 'change' | 'reconnected' }) => void),
  orderSignal: undefined as undefined | ((signal: string) => void),
  channelStatuses: new Map<string, (status: string) => void>(),
  channelStatus: undefined as undefined | ((status: string) => void),
  authEvent: undefined as undefined | ((event: string, session: unknown) => void),
}));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: {
  rpc: mocks.rpc, from: mocks.from, removeChannel: mocks.remove,
  channel: (topic: string) => ({
    on(_name: string, _filter: { event?: string }, callback: () => void) { if (topic === 'erp-stock-refresh') mocks.change = callback; return this; },
    subscribe(callback: (status: string) => void) {
      mocks.channelStatuses.set(topic, callback);
      mocks.channelStatus = (status: string) => {
        for (const fn of mocks.channelStatuses.values()) fn(status);
      };
      callback('SUBSCRIBED');
      return this;
    },
  }),
  auth: { onAuthStateChange: (callback: typeof mocks.authEvent) => { mocks.authEvent = callback; return { data: { subscription: { unsubscribe: vi.fn() } } }; } },
} }));
vi.mock('../settingsService', () => ({ getSettings: () => ({ stockNotificationConditions: ['novo'] }), subscribeToSettings: () => mocks.settings }));
vi.mock('../orderSyncQueries/sharedOrdersRealtime', () => ({
  subscribeToOrderChanges: (callback: NonNullable<typeof mocks.orderChange>) => { mocks.orderChange = callback; return mocks.orders; },
  subscribeToOrderSignals: (callback: (signal: string) => void) => { mocks.orderSignal = callback; return mocks.orderSignals; },
}));
import { markAsRead, subscribeToNotifications } from '../notifications/notificationService';

beforeEach(() => {
  localStorage.clear(); vi.useFakeTimers();
  mocks.change = undefined; mocks.orderChange = undefined; mocks.orderSignal = undefined;
  mocks.channelStatuses.clear(); mocks.channelStatus = undefined; mocks.authEvent = undefined;
  mocks.rpc.mockImplementation(async (name) => name === 'notification_product_summaries'
    ? { data: [{ id: 'product', description: 'Mesa', stock: 0, has_variations: false, active: true, deleted: false, item_type: 'product', condition: 'novo' }], error: null }
    : { data: 0, error: null });
  const query: any = { select: () => query, eq: vi.fn().mockResolvedValue({ data: [], error: null }) };
  mocks.from.mockReturnValue(query);
});
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe('snapshot compartilhado de alertas', () => {
  it('reabre o painel com dados recentes sem consultar novamente e encerra a assinatura ao expirar', async () => {
    const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    const snapshot = first.mock.lastCall?.[0];
    stopFirst();
    expect(mocks.remove).not.toHaveBeenCalled();
    mocks.rpc.mockClear(); mocks.from.mockClear();

    const reopened = vi.fn(), stopReopened = subscribeToNotifications(reopened, { reuseOnReopen: true });
    try {
      expect(reopened.mock.lastCall?.[0]).toEqual(snapshot);
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.from).not.toHaveBeenCalled();
    } finally {
      stopReopened();
      await vi.advanceTimersByTimeAsync(30_000);
    }
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    expect(mocks.orders).toHaveBeenCalledOnce();
    expect(mocks.orderSignals).toHaveBeenCalledOnce();
  });

  it('descarta o resultado quando uma mudança de produto já estava aguardando atualização ao fechar', async () => {
    const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    mocks.change?.();
    stopFirst();
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    mocks.rpc.mockClear();
    const reopened = vi.fn(), stopReopened = subscribeToNotifications(reopened);
    try {
      await vi.waitFor(() => expect(reopened).toHaveBeenCalled());
      expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
        'notification_product_summaries', 'notification_draft_order_count',
      ]);
    } finally { stopReopened(); }
  });

  it.each(['change', 'reconnected', 'disconnected'])(
    'descarta o resultado ao receber o sinal de pedidos %s com o painel fechado',
    async (signal) => {
      const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
      await vi.waitFor(() => expect(first).toHaveBeenCalled());
      stopFirst(); mocks.rpc.mockClear();
      mocks.orderSignal?.(signal);
      expect(mocks.remove).toHaveBeenCalledTimes(2);
      const stopReopened = subscribeToNotifications(vi.fn());
      try {
        await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count'));
        expect(mocks.rpc).toHaveBeenCalledWith('notification_product_summaries', { p_conditions: ['novo'] });
      } finally { stopReopened(); }
    },
  );

  it('descarta o resultado quando o sinal de pedido antecede o fechamento e a leitura ainda está aguardando', async () => {
    const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    mocks.orderSignal?.('change');
    stopFirst();
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    mocks.rpc.mockClear();
    const stopReopened = subscribeToNotifications(vi.fn());
    try {
      await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count'));
    } finally { stopReopened(); }
  });

  it('descarta o resultado ao fechar sem uma conexão de atualizações ativa', async () => {
    const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    mocks.channelStatus?.('CHANNEL_ERROR');
    stopFirst();
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    mocks.rpc.mockClear();
    const stopReopened = subscribeToNotifications(vi.fn());
    try {
      await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count'));
    } finally { stopReopened(); }
  });

  it('desfaz a cópia ociosa após sair e volta a consultar quando uma sessão válida é informada', async () => {
    const first = vi.fn(), stopFirst = subscribeToNotifications(first, { reuseOnReopen: true });
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    stopFirst();
    mocks.authEvent?.('SIGNED_OUT', null);
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    mocks.rpc.mockClear();
    const stopReopened = subscribeToNotifications(vi.fn());
    try {
      expect(mocks.rpc).not.toHaveBeenCalled();
      mocks.authEvent?.('INITIAL_SESSION', { user: { id: 'next-user' } });
      await vi.advanceTimersByTimeAsync(751);
      await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('notification_draft_order_count'));
    } finally { stopReopened(); }
  });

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
      stopA(); expect(mocks.remove).not.toHaveBeenCalled(); stopB(); expect(mocks.remove).toHaveBeenCalledTimes(2);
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

  it.each([false, true])('reaproveita a leitura de foco apenas se cobrir a reconexão e o último pedido (mudança posterior = %s)', async (changed) => {
    const callback = vi.fn();
    const stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalled());
      await vi.advanceTimersByTimeAsync(120_000);
      mocks.rpc.mockClear();
      window.dispatchEvent(new Event('focus'));
      mocks.orderSignal?.('reconnected');
      await vi.advanceTimersByTimeAsync(1_000);
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
      if (changed) mocks.orderSignal?.('change');
      await vi.advanceTimersByTimeAsync(2_000);
      mocks.orderChange?.({ reason: 'reconnected' });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(mocks.rpc).toHaveBeenCalledTimes(changed ? 4 : 2);
    } finally { stop(); }
  });

  it('adia atualizações de aba oculta e evita rajada no foco recente', async () => {
    const callback = vi.fn();
    const stop = subscribeToNotifications(callback);
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalled());
      mocks.rpc.mockClear();

      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(1_000);
      expect(mocks.rpc).not.toHaveBeenCalled();

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      mocks.change?.();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(mocks.rpc).not.toHaveBeenCalled();

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(751);
      expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual(['notification_product_summaries']);
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      stop();
    }
  });
});
