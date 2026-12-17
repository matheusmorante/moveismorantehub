import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  callbacks: new Map<string, () => void>(),
  appState: undefined as undefined | ((state: string) => void),
  removeAppState: vi.fn(),
  topic: undefined as string | undefined,
  channelOptions: undefined as Record<string, unknown> | undefined,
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
  mocks.topic = undefined;
  mocks.channelOptions = undefined;
  mocks.appState = undefined;
  mocks.status = undefined;
  mocks.removeChannel.mockResolvedValue('ok');
  mocks.channel.mockImplementation((topic: string, options?: Record<string, unknown>) => {
    mocks.topic = topic;
    mocks.channelOptions = options;
    const channel = {
      on: (_event: string, filter: { event?: string }, callback: () => void) => {
        if (filter.event) mocks.callbacks.set(filter.event, callback);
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
    expect(mocks.topic).toBe('erp-orders-refresh');
    expect(mocks.channelOptions).toEqual({ config: { private: true } });
    mocks.status?.('SUBSCRIBED');
    const oldCallback = mocks.callbacks.get('refresh');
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

it('distribui eventos de Broadcast de pedidos para todos os escopos sem abrir assinatura de settings', async () => {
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
    expect(mocks.callbacks.size).toBe(1);
    mocks.callbacks.get('refresh')?.();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(route).toHaveBeenCalledTimes(1);
    expect(logistics).toHaveBeenCalledTimes(1);
    expect(agenda).toHaveBeenCalledTimes(1);
    expect(assembly).toHaveBeenCalledTimes(1);
  } finally {
    stops.forEach((stop) => stop());
    await Promise.resolve();
  }
  expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
});
