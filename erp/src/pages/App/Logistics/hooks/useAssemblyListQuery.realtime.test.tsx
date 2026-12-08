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
      on: (_event: string, filter: { table: string }, callback: () => void) => {
        if (filter.table === 'orders') mocks.ordersBindings += 1;
        mocks.events.set(filter.table, callback);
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

it('usa uma inscrição de orders e recarrega cada fonte apenas quando ela muda ou retorna', async () => {
  const stopGlobal = subscribeToOrderChanges(vi.fn());
  try {
    const sharedStatus = mocks.status.get('orders_changes_shared');
    sharedStatus?.('SUBSCRIBED');
    const view = renderHook(() => useAssemblyListQuery());
    await act(async () => {});
    expect(mocks.ordersBindings).toBe(1);
    expect(mocks.orders).toHaveBeenCalledTimes(1);
    expect(mocks.showroom).toHaveBeenCalledTimes(1);
    const showroomStatus = [...mocks.status.entries()].find(([topic]) => topic !== 'orders_changes_shared')?.[1];

    await act(async () => {
      showroomStatus?.('SUBSCRIBED');
      mocks.events.get('orders')?.();
      mocks.events.get('orders')?.();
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

    await act(async () => {
      showroomStatus?.('CHANNEL_ERROR');
      showroomStatus?.('SUBSCRIBED');
    });
    expect(mocks.orders).toHaveBeenCalledTimes(3);
    expect(mocks.showroom).toHaveBeenCalledTimes(2);

    view.unmount();
    stopGlobal();
    expect(mocks.removeChannel).toHaveBeenCalledTimes(2);
  } finally {
    stopGlobal();
  }
});
