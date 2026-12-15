import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  connected: false,
  from: vi.fn(),
  getWorkingSet: vi.fn(),
  cacheWorkingSet: vi.fn(),
}));
vi.mock('../supabaseClient', () => ({ supabase: { from: state.from } }));
vi.mock('../offline/connectivityService', () => ({
  connectivityService: { get connected() { return state.connected; } },
}));
vi.mock('../offline/offlineStorageService', () => ({
  offlineStorageService: {
    getWorkingSet: state.getWorkingSet,
    cacheWorkingSet: state.cacheWorkingSet,
  },
  generateUUID: () => 'generated',
}));

import { fetchCalendarEvents } from './scheduleEventsService';

const cached = { id: 'cached', title: 'Vistoria', date: '2026-12-15' };
const pending = { id: 'pending', title: 'Reunião', date: '2026-12-16', created_at: '2026-12-15' };

beforeEach(() => {
  state.connected = false;
  state.from.mockReset();
  state.cacheWorkingSet.mockReset().mockResolvedValue(undefined);
  state.getWorkingSet.mockReset().mockImplementation(async (key: string) => ({
    data: key === 'schedule_calendar_events_pending_v1' ? [pending] : [cached],
  }));
});
afterEach(() => { vi.useRealTimers(); });

describe('leitura de eventos da Agenda', () => {
  it('usa eventos salvos e pendentes sem requisitar o servidor offline', async () => {
    const rows = await fetchCalendarEvents();
    expect(rows.map((event) => event.id)).toEqual(['cached', 'pending']);
    expect(state.from).not.toHaveBeenCalled();
  });

  it('cancela uma leitura remota que ultrapassa dez segundos e usa o cache', async () => {
    vi.useFakeTimers();
    state.connected = true;
    state.getWorkingSet.mockImplementation(async (key: string) => ({
      data: key === 'schedule_calendar_events_pending_v1' ? [] : [cached],
    }));
    const query: any = {
      select: vi.fn(() => query),
      order: vi.fn(() => query),
      abortSignal: vi.fn(() => new Promise(() => {})),
    };
    state.from.mockReturnValue(query);
    const read = fetchCalendarEvents();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await read).toEqual([cached]);
    expect(query.abortSignal.mock.calls[0][0].aborted).toBe(true);
  });

  it('atualiza a lista e o cache com a resposta remota quando há conexão', async () => {
    state.connected = true;
    state.getWorkingSet.mockImplementation(async () => ({ data: [] }));
    const query: any = {
      select: vi.fn(() => query),
      order: vi.fn().mockResolvedValue({ data: [cached], error: null }),
    };
    state.from.mockReturnValue(query);
    expect(await fetchCalendarEvents()).toEqual([cached]);
    expect(state.from).toHaveBeenCalledWith('calendar_events');
    expect(state.cacheWorkingSet).toHaveBeenCalledWith('schedule_calendar_events_v1', [cached]);
  });

  it('interrompe a leitura remota quando a tela cancela a consulta', async () => {
    state.connected = true;
    state.getWorkingSet.mockResolvedValue({ data: [] });
    const query: any = {
      select: vi.fn(() => query),
      order: vi.fn(() => query),
      abortSignal: vi.fn((signal: AbortSignal) => new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve({ data: null, error: new Error('cancelada') }), { once: true });
      })),
    };
    state.from.mockReturnValue(query);
    const controller = new AbortController();
    const read = fetchCalendarEvents(undefined, { signal: controller.signal });
    await vi.waitFor(() => expect(query.abortSignal).toHaveBeenCalledOnce());
    controller.abort();
    await expect(read).rejects.toThrow('cancelada');
    expect(query.abortSignal.mock.calls[0][0].aborted).toBe(true);
    expect(state.cacheWorkingSet).not.toHaveBeenCalled();
  });

  it('na reconexão mescla os pendentes sem iniciar uma segunda sincronização', async () => {
    state.connected = true;
    const query: any = {
      select: vi.fn(() => query),
      order: vi.fn().mockResolvedValue({ data: [cached], error: null }),
      upsert: vi.fn(),
      insert: vi.fn(),
    };
    state.from.mockReturnValue(query);
    const rows = await fetchCalendarEvents(undefined, { syncPending: false });
    expect(rows.map((event) => event.id)).toEqual(['cached', 'pending']);
    expect(query.upsert).not.toHaveBeenCalled();
    expect(query.insert).not.toHaveBeenCalled();
  });
});
