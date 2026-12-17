// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  orders: vi.fn(),
  showroom: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
  events: new Map<string, () => void>(),
  status: new Map<string, (status: string) => void>(),
  ordersBindings: 0,
}));
vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: { channel: mocks.channel, removeChannel: mocks.removeChannel },
}));
vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: () => ({}),
  subscribeToSettings: (notify: (settings: object) => void) => {
    notify({});
    return () => undefined;
  },
}));
vi.mock('@/pages/utils/showcaseAssemblyService', () => ({ getShowcaseAssemblies: mocks.showroom }));
vi.mock('../services/assemblyOrderListService', () => ({ fetchAssemblyOrderRows: mocks.orders }));

import { subscribeToOrderChanges } from '@/pages/utils/orderSyncQueries/sharedOrdersRealtime';
import { useAssemblyListQuery } from './useAssemblyListQuery';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.events.clear();
  mocks.status.clear();
  mocks.ordersBindings = 0;
  mocks.orders.mockReset().mockResolvedValue([]);
  mocks.showroom.mockReset().mockResolvedValue([]);
  mocks.removeChannel.mockReset().mockResolvedValue('ok');
  mocks.channel.mockReset().mockImplementation((topic: string) => {
    const channel = {
      on: (_event: string, _filter: { event?: string }, callback: () => void) => {
        if (topic === 'erp-orders-refresh') mocks.ordersBindings += 1;
        mocks.events.set(topic, callback);
        return channel;
      },
      subscribe: (callback: (status: string) => void) => {
        mocks.status.set(topic, callback);
        return channel;
      },
    };
    return channel;
  });
});

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('usa uma inscrição Broadcast de orders e recarrega ao receber sinal ou reconexão', async () => {
  const stopGlobal = subscribeToOrderChanges(vi.fn());
  try {
    const sharedStatus = mocks.status.get('erp-orders-refresh');
    sharedStatus?.('SUBSCRIBED');
    const view = renderHook(() => useAssemblyListQuery());
    await act(async () => {});
    expect(mocks.ordersBindings).toBe(1);
    expect(mocks.orders).toHaveBeenCalledTimes(1);
    expect(mocks.showroom).toHaveBeenCalledTimes(1);
    expect(mocks.channel).toHaveBeenCalledTimes(1);

    await act(async () => {
      mocks.events.get('erp-orders-refresh')?.();
      mocks.events.get('erp-orders-refresh')?.();
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.orders).toHaveBeenCalledTimes(2);
    expect(mocks.showroom).toHaveBeenCalledTimes(1);

    await act(async () => {
      sharedStatus?.('CHANNEL_ERROR');
      sharedStatus?.('SUBSCRIBED');
    });
    expect(mocks.orders).toHaveBeenCalledTimes(3);
    expect(mocks.showroom).toHaveBeenCalledTimes(1);

    view.unmount();
    stopGlobal();
    expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
  } finally {
    stopGlobal();
  }
});
