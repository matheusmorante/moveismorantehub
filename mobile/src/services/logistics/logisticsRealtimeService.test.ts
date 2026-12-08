import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  callbacks: new Map<string, () => void>(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
  status: undefined as undefined | ((status: string) => void),
}));
vi.mock('../supabaseClient', () => ({
  supabase: { channel: mocks.channel, removeChannel: mocks.removeChannel },
}));

import { subscribeToLogisticsChanges } from './logisticsRealtimeService';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.callbacks.clear();
  mocks.status = undefined;
  mocks.removeChannel.mockResolvedValue('ok');
  mocks.channel.mockImplementation(() => {
    const channel = {
      on: (_event: string, filter: { table: string }, callback: () => void) => {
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
