import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { Window } from '../../../../../erp/node_modules/happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connected: true,
  fetchSchedule: vi.fn(),
  stopSync: vi.fn(), stopRealtime: vi.fn(), stopConnection: vi.fn(),
  syncListener: undefined as undefined | (() => void),
  realtimeListener: undefined as undefined | (() => void),
  connectionListener: undefined as undefined | ((online: boolean) => void),
  getWorkingSet: vi.fn(), cacheWorkingSet: vi.fn(), list: vi.fn(),
  overlay: vi.fn(), refreshSnapshots: vi.fn(),
}));

vi.mock('../../../services/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../../services/offline/offlineStorageService', () => ({
  offlineStorageService: { getWorkingSet: mocks.getWorkingSet, cacheWorkingSet: mocks.cacheWorkingSet },
}));
vi.mock('../../../services/offline/offlineSyncManager', () => ({
  offlineSyncManager: {
    subscribeToCompletedSync: (listener: () => void) => {
      mocks.syncListener = listener;
      return mocks.stopSync;
    },
  },
}));
vi.mock('../../../services/offline/connectivityService', () => ({
  connectivityService: {
    get connected() { return mocks.connected; },
    subscribe: (listener: (online: boolean) => void) => {
      mocks.connectionListener = listener;
      listener(mocks.connected);
      return mocks.stopConnection;
    },
  },
}));
vi.mock('../../../repositories/OrderRepository', () => ({
  OrderRepository: { list: mocks.list, overlayPendingLocalOrders: mocks.overlay },
}));
vi.mock('../../../services/logistics/logisticsRealtimeService', () => ({
  subscribeToLogisticsChanges: (listener: () => void) => {
    mocks.realtimeListener = listener;
    return mocks.stopRealtime;
  },
}));
vi.mock('../../../../../shared-utils/orderScheduleServerQuery', () => ({
  fetchOrderScheduleRows: mocks.fetchSchedule,
}));
vi.mock('../../../../../shared-utils/orderSummaryQuery', () => ({ ORDER_SUMMARY_COLUMNS: 'id' }));
vi.mock('../../../services/offline/orderSnapshotCache', () => ({ refreshOfflineOrderSnapshots: mocks.refreshSnapshots }));

import { useScopedOrderSchedule } from './useScopedOrderSchedule';

function ScheduleProbe({ eventsOnly = false }: { eventsOnly?: boolean }) {
  useScopedOrderSchedule(eventsOnly ? 'agenda' : 'logistics', eventsOnly ? { kind: 'events' } : {}, 'logistics_orders');
  return null;
}

let container: HTMLDivElement;
let root: Root;
let dom: Window;

beforeEach(async () => {
  dom = new Window({ url: 'http://localhost/' });
  (globalThis as any).window = dom;
  (globalThis as any).document = dom.document;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.connected = true;
  mocks.syncListener = undefined; mocks.realtimeListener = undefined; mocks.connectionListener = undefined;
  mocks.fetchSchedule.mockReset().mockResolvedValue([]);
  mocks.getWorkingSet.mockReset().mockResolvedValue(null);
  mocks.cacheWorkingSet.mockReset().mockResolvedValue(undefined);
  mocks.list.mockReset().mockResolvedValue([]);
  mocks.overlay.mockReset().mockImplementation(async (rows) => rows);
  mocks.refreshSnapshots.mockReset().mockResolvedValue(undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
  const { createRoot } = await import('react-dom/client');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  await dom.happyDOM.close();
  delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  delete (globalThis as any).document;
  delete (globalThis as any).window;
});

describe('carregamento da agenda por escopo', () => {
  it('dispensa pedidos e assinaturas no filtro de eventos e retoma ao voltar às operações', async () => {
    await act(async () => { root.render(<ScheduleProbe eventsOnly />); });
    expect(mocks.fetchSchedule).not.toHaveBeenCalled();
    expect(mocks.getWorkingSet).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.realtimeListener).toBeUndefined();
    expect(mocks.syncListener).toBeUndefined();

    await act(async () => {
      mocks.connected = false;
      mocks.connectionListener?.(false);
    });
    await act(async () => {
      mocks.connected = true;
      mocks.connectionListener?.(true);
    });
    expect(mocks.fetchSchedule).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();

    await act(async () => { root.render(<ScheduleProbe />); });
    expect(mocks.fetchSchedule).toHaveBeenCalledOnce();
    expect(mocks.realtimeListener).toBeTypeOf('function');
    expect(mocks.syncListener).toBeTypeOf('function');
  });

  it('cancela a busca pendente e não processa pedidos após trocar para eventos', async () => {
    let finish!: (rows: any[]) => void;
    let requestSignal!: AbortSignal;
    mocks.fetchSchedule.mockImplementationOnce((_client, _scope, _filters, _columns, signal) => {
      requestSignal = signal;
      return new Promise((resolve) => { finish = resolve; });
    });
    await act(async () => { root.render(<ScheduleProbe />); });
    expect(requestSignal.aborted).toBe(false);
    await act(async () => { root.render(<ScheduleProbe eventsOnly />); });
    expect(requestSignal.aborted).toBe(true);
    expect(mocks.stopRealtime).toHaveBeenCalledOnce();
    expect(mocks.stopSync).toHaveBeenCalledOnce();
    await act(async () => { finish([{ id: 'antigo' }]); });
    expect(mocks.overlay).not.toHaveBeenCalled();
    expect(mocks.cacheWorkingSet).not.toHaveBeenCalled();
  });

  it('não grava resumos de uma busca cancelada durante a atualização do cache offline', async () => {
    let finishSnapshot!: () => void;
    mocks.refreshSnapshots.mockImplementationOnce(() => new Promise<void>((resolve) => { finishSnapshot = resolve; }));
    await act(async () => { root.render(<ScheduleProbe />); });
    expect(mocks.refreshSnapshots).toHaveBeenCalledOnce();
    await act(async () => { root.render(<ScheduleProbe eventsOnly />); });
    await act(async () => { finishSnapshot(); });
    expect(mocks.getWorkingSet).not.toHaveBeenCalled();
    expect(mocks.cacheWorkingSet).not.toHaveBeenCalled();
  });
  it('busca uma vez ao abrir e consulta novamente quando uma nova sincronização termina', async () => {
    await act(async () => { root.render(<ScheduleProbe />); });
    expect(mocks.fetchSchedule).toHaveBeenCalledTimes(1);

    await act(async () => { mocks.syncListener?.(); });
    expect(mocks.fetchSchedule).toHaveBeenCalledTimes(2);
  });

  it('continua atualizando por evento em tempo real e ao recuperar a conexão', async () => {
    await act(async () => { root.render(<ScheduleProbe />); });
    await act(async () => { mocks.realtimeListener?.(); });
    expect(mocks.fetchSchedule).toHaveBeenCalledTimes(2);

    await act(async () => {
      mocks.connected = false;
      mocks.connectionListener?.(false);
    });
    expect(mocks.list).toHaveBeenCalled();
    await act(async () => {
      mocks.connected = true;
      mocks.connectionListener?.(true);
    });
    expect(mocks.fetchSchedule).toHaveBeenCalledTimes(3);
  });

  it('encerra as três inscrições quando a tela é desmontada', async () => {
    await act(async () => { root.render(<ScheduleProbe />); });
    await act(async () => { root.unmount(); });
    expect(mocks.stopSync).toHaveBeenCalledOnce();
    expect(mocks.stopRealtime).toHaveBeenCalledOnce();
    expect(mocks.stopConnection).toHaveBeenCalledOnce();
  });
});
