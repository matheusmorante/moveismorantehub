// @vitest-environment happy-dom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabelPrintAgentPanel } from '../components/LabelPrintAgentPanel';

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: 'test-session' } }, error: null })),
    },
  },
}));

const remoteUrl = '/api/label-print-agents';
const localUrl = 'http://127.0.0.1:40405/health';
const agent = { id: 'station-1', name: 'Estação atual', last_seen_at: null, mine: true };
const jsonResponse = (body: unknown) => ({ ok: true, json: async () => body });

let visibility: DocumentVisibilityState;
let visibilityDescriptor: PropertyDescriptor | undefined;
let fetchMock: ReturnType<typeof vi.fn>;

const remoteGets = () => fetchMock.mock.calls.filter(([url, options]) =>
  url === remoteUrl && (!options?.method || options.method === 'GET')
);

const changeVisibility = async (next: DocumentVisibilityState) => {
  await act(async () => {
    visibility = next;
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === localUrl) return jsonResponse({ paired: false });
    if (url === remoteUrl && options?.method === 'POST') return jsonResponse({ success: true });
    if (url === remoteUrl) return jsonResponse({ agents: [agent] });
    throw new Error(`Requisição inesperada: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (visibilityDescriptor) Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
  else delete (document as Partial<Document>).visibilityState;
});

describe('atualização da lista de estações', () => {
  it('suspende buscas na aba oculta e recupera ao voltar ou reconectar', async () => {
    await act(async () => { render(<LabelPrintAgentPanel />); });
    expect(remoteGets()).toHaveLength(1);
    expect(screen.getByText(/Estação atual/)).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(remoteGets()).toHaveLength(2);
    await changeVisibility('hidden');
    await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
    expect(remoteGets()).toHaveLength(2);

    await changeVisibility('visible');
    expect(remoteGets()).toHaveLength(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(29_999); });
    expect(remoteGets()).toHaveLength(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(remoteGets()).toHaveLength(4);

    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(remoteGets()).toHaveLength(5);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(remoteGets()).toHaveLength(6);
  });

  it('aguarda visibilidade na montagem e remove os ouvintes ao desmontar', async () => {
    visibility = 'hidden';
    let unmount!: () => void;
    await act(async () => { ({ unmount } = render(<LabelPrintAgentPanel />)); });
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(remoteGets()).toHaveLength(0);
    await changeVisibility('visible');
    expect(remoteGets()).toHaveLength(1);
    unmount();
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(remoteGets()).toHaveLength(1);
  });

  it('ignora uma resposta antiga que termina após o retorno à aba', async () => {
    let resolveOld!: (value: ReturnType<typeof jsonResponse>) => void;
    const oldResponse = new Promise<ReturnType<typeof jsonResponse>>((resolve) => { resolveOld = resolve; });
    let remoteRequest = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === localUrl) return jsonResponse({ paired: false });
      if (url === remoteUrl && remoteRequest++ === 0) return oldResponse;
      if (url === remoteUrl) return jsonResponse({ agents: [agent] });
      throw new Error(`Requisição inesperada: ${url}`);
    });

    await act(async () => { render(<LabelPrintAgentPanel />); });
    await changeVisibility('hidden');
    await changeVisibility('visible');
    expect(screen.getByText(/Estação atual/)).toBeTruthy();
    await act(async () => {
      resolveOld(jsonResponse({ agents: [{ ...agent, name: 'Estação desatualizada' }] }));
    });
    expect(screen.queryByText(/Estação desatualizada/)).toBeNull();
    expect(screen.getByText(/Estação atual/)).toBeTruthy();
  });

  it('encerra uma busca demorada e permite a próxima atualização', async () => {
    let firstSignal: AbortSignal | undefined;
    let remoteRequest = 0;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === localUrl) return jsonResponse({ paired: false });
      if (url === remoteUrl && remoteRequest++ === 0) {
        firstSignal = options?.signal as AbortSignal;
        return new Promise(() => undefined);
      }
      if (url === remoteUrl) return jsonResponse({ agents: [agent] });
      throw new Error(`Requisição inesperada: ${url}`);
    });

    await act(async () => { render(<LabelPrintAgentPanel />); });
    expect(screen.getByText('Consultando estações…')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(firstSignal?.aborted).toBe(true);
    expect(screen.queryByText('Consultando estações…')).toBeNull();
    expect(screen.getByText(/Não foi possível consultar as estações a tempo/)).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(screen.getByText(/Estação atual/)).toBeTruthy();
    warn.mockRestore();
  });

  it('mantém a estação desconectada mesmo se uma leitura anterior terminar depois', async () => {
    await act(async () => { render(<LabelPrintAgentPanel />); });
    let resolveOld!: (value: ReturnType<typeof jsonResponse>) => void;
    const oldResponse = new Promise<ReturnType<typeof jsonResponse>>((resolve) => { resolveOld = resolve; });
    fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === localUrl) return jsonResponse({ paired: false });
      if (url === remoteUrl && options?.method === 'POST') return jsonResponse({ success: true });
      if (url === remoteUrl) return oldResponse;
      throw new Error(`Requisição inesperada: ${url}`);
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Desconectar' })); });
    expect(screen.queryByText(/Estação atual/)).toBeNull();
    await act(async () => { resolveOld(jsonResponse({ agents: [agent] })); });
    expect(screen.queryByText(/Estação atual/)).toBeNull();
  });
});
