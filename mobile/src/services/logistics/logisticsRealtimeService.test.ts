import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  callbacks: new Map<string, () => void>(),
  appState: undefined as undefined | ((state: string) => void),
  removeAppState: vi.fn(),
  orderColumns: undefined as string[] | undefined,
  channel: vi.fn(),
  removeChannel: vi.fn(),
  status: undefined as undefined | ((status: string) => void),
}));
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, callback: (state: string) => void) => {
      mocks.appState = callback;
      return { remove: mocks.removeAppState };
    },
  },
}));
vi.mock('../supabaseClient', () => ({
  supabase: { channel: mocks.channel, removeChannel: mocks.removeChannel },
}));

import { subscribeToLogisticsChanges } from './logisticsRealtimeService';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.callbacks.clear();
  mocks.orderColumns = undefined;
  mocks.appState = undefined;
  mocks.status = undefined;
  mocks.removeChannel.mockResolvedValue('ok');
  mocks.channel.mockImplementation(() => {
    const channel = {
      on: (_event: string, filter: { table: string; select?: string[] }, callback: () => void) => {
        if (filter.table === 'orders') mocks.orderColumns = filter.select;
        mocks.callbacks.set(filter.table, callback);
        return channel;
      },
      subscribe: (callback: (status: string) => void) => {
        mocks.status = callback;
        return channel;
      },
    };
    return channel;
  });
});

it('pausa o canal em segundo plano e recupera todos os escopos com uma única assinatura', async () => {
  const route = vi.fn();
  const assembly = vi.fn();
  const stopRoute = subscribeToLogisticsChanges(route, 'route');
  const stopAssembly = subscribeToLogisticsChanges(assembly, 'assembly_mobile');
  try {
    expect(mocks.orderColumns).toEqual(['id']);
    mocks.status?.('SUBSCRIBED');
    const oldCallback = mocks.callbacks.get('orders');
    mocks.appState?.('background');
    await vi.advanceTimersByTimeAsync(119_000);
    mocks.appState?.('active');
    expect(mocks.removeChannel).not.toHaveBeenCalled();
    mocks.appState?.('background');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(mocks.removeChannel).toHaveBeenCalledOnce();
    oldCallback?.();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).not.toHaveBeenCalled();
    mocks.appState?.('active');
    expect(mocks.channel).toHaveBeenCalledTimes(2);
    mocks.status?.('SUBSCRIBED');
    await vi.advanceTimersByTimeAsync(6_000);
    expect(route).toHaveBeenCalledOnce();
    expect(assembly).toHaveBeenCalledOnce();
  } finally {
    stopRoute();
    stopAssembly();
    await Promise.resolve();
  }
  expect(mocks.removeAppState).toHaveBeenCalledOnce();
});

it('recupera os pedidos perdidos quando o canal é restabelecido', async () => {
  const route = vi.fn();
  const assembly = vi.fn();
  const stopRoute = subscribeToLogisticsChanges(route, 'route');
  const stopAssembly = subscribeToLogisticsChanges(assembly, 'assembly_mobile');
  try {
    mocks.status?.('SUBSCRIBED');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).not.toHaveBeenCalled();
    mocks.status?.('CHANNEL_ERROR');
    mocks.status?.('SUBSCRIBED');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).toHaveBeenCalledTimes(1);
    expect(assembly).toHaveBeenCalledTimes(1);
  } finally {
    stopRoute();
    stopAssembly();
    await Promise.resolve();
  }
});

afterEach(() => { vi.useRealTimers(); });

it('atualiza configurações só nos escopos que as usam e mantém os eventos de pedidos para todos', async () => {
  const route = vi.fn();
  const logistics = vi.fn();
  const agenda = vi.fn();
  const assembly = vi.fn();
  const stops = [
    subscribeToLogisticsChanges(route, 'route'),
    subscribeToLogisticsChanges(logistics, 'logistics'),
    subscribeToLogisticsChanges(agenda, 'agenda'),
    subscribeToLogisticsChanges(assembly, 'assembly_mobile'),
  ];
  try {
    expect(mocks.channel).toHaveBeenCalledTimes(1);
    mocks.callbacks.get('settings')?.();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).not.toHaveBeenCalled();
    expect(logistics).not.toHaveBeenCalled();
    expect(agenda).not.toHaveBeenCalled();
    expect(assembly).toHaveBeenCalledTimes(1);

    mocks.callbacks.get('orders')?.();
    mocks.callbacks.get('settings')?.();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).toHaveBeenCalledTimes(1);
    expect(logistics).toHaveBeenCalledTimes(1);
    expect(agenda).toHaveBeenCalledTimes(1);
    expect(assembly).toHaveBeenCalledTimes(2);
  } finally {
    stops.forEach((stop) => stop());
    await Promise.resolve();
  }
  expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
});
