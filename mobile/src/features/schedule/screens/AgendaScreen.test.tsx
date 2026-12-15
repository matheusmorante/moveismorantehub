import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { Window } from '../../../../../erp/node_modules/happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchCalendarEvents: vi.fn(),
  reloadOrders: vi.fn(),
  refreshOrders: vi.fn(),
}));

vi.mock('react-native', () => ({
  View: ({ children }: any) => React.createElement('div', null, children),
  Text: ({ children }: any) => React.createElement('span', null, children),
  TouchableOpacity: ({ children, onPress }: any) => React.createElement('button', { onClick: onPress }, children),
  StyleSheet: { create: (styles: unknown) => styles },
  SectionList: ({ sections, refreshControl }: any) => React.createElement(
    'div',
    null,
    sections.flatMap((section: any) => section.data.map((item: any) => React.createElement('div', { key: item.id }, item.title))),
    React.createElement('button', { onClick: refreshControl.props.onRefresh }, 'Atualizar agenda'),
  ),
  ActivityIndicator: () => null,
  RefreshControl: () => null,
  Platform: { OS: 'android' },
  StatusBar: { currentHeight: 24 },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
vi.mock('lucide-react-native', () => ({ Calendar: () => null, Plus: () => null }));
vi.mock('../components/AgendaItemCard', () => ({ AgendaItemCard: () => null }));
vi.mock('../components/CreateEventModal', () => ({
  CreateEventModal: ({ visible, onEventCreated }: any) => visible
    ? React.createElement('button', { onClick: () => onEventCreated({ id: 'new-event' }) }, 'Evento criado')
    : null,
}));
vi.mock('../../../services/logistics/scheduleEventsService', () => ({
  fetchCalendarEvents: mocks.fetchCalendarEvents,
}));
vi.mock('../../logistics/hooks/useScopedOrderSchedule', () => ({
  useScopedOrderSchedule: () => ({
    orders: [], counts: {}, loading: false, refreshing: false, showingOffline: false, error: '',
    reload: mocks.reloadOrders, onRefresh: mocks.refreshOrders,
  }),
}));

import { AgendaScreen } from './AgendaScreen';

let dom: Window;
let root: Root;
let container: HTMLDivElement;

const click = async (label: string) => {
  const button = Array.from(container.querySelectorAll('button')).find((item) => item.textContent === label);
  expect(button, `Botão não encontrado: ${label}`).toBeDefined();
  await act(async () => { button!.click(); });
};

beforeEach(async () => {
  dom = new Window({ url: 'http://localhost/' });
  (globalThis as any).window = dom;
  (globalThis as any).document = dom.document;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.fetchCalendarEvents.mockReset().mockResolvedValue([{ id: 'old-event', title: 'Evento anterior', date: '2026-12-14' }]);
  mocks.reloadOrders.mockReset().mockResolvedValue(undefined);
  mocks.refreshOrders.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  const { createRoot } = await import('react-dom/client');
  root = createRoot(container);
  await act(async () => { root.render(<AgendaScreen />); });
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  await dom.happyDOM.close();
  delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  delete (globalThis as any).document;
  delete (globalThis as any).window;
});

describe('atualização da Agenda após criar um evento', () => {
  it('atualiza os eventos exibidos sem recarregar os pedidos', async () => {
    expect(mocks.fetchCalendarEvents).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Evento anterior');
    mocks.fetchCalendarEvents.mockResolvedValueOnce([
      { id: 'old-event', title: 'Evento anterior', date: '2026-12-14' },
      { id: 'new-event', title: 'Novo evento', date: '2026-12-14' },
    ]);

    await click('Novo Evento');
    await click('Evento criado');

    expect(container.textContent).toContain('Novo evento');
    expect(mocks.fetchCalendarEvents).toHaveBeenCalledTimes(2);
    expect(mocks.reloadOrders).not.toHaveBeenCalled();
    expect(mocks.refreshOrders).not.toHaveBeenCalled();
  });

  it('mantém a atualização manual de eventos e pedidos', async () => {
    await click('Atualizar agenda');
    expect(mocks.fetchCalendarEvents).toHaveBeenCalledTimes(2);
    expect(mocks.refreshOrders).toHaveBeenCalledOnce();
  });

  it('mantém eventos existentes se a nova leitura falhar', async () => {
    mocks.fetchCalendarEvents.mockRejectedValueOnce(new Error('indisponível'));
    await click('Novo Evento');
    await click('Evento criado');
    expect(container.textContent).toContain('Evento anterior');
    expect(mocks.reloadOrders).not.toHaveBeenCalled();
  });

  it('não busca eventos nem recarrega pedidos na criação com filtro de entregas', async () => {
    await click('Entregas');
    mocks.fetchCalendarEvents.mockClear();
    await click('Novo Evento');
    await click('Evento criado');
    expect(mocks.fetchCalendarEvents).not.toHaveBeenCalled();
    expect(mocks.reloadOrders).not.toHaveBeenCalled();
    expect(mocks.refreshOrders).not.toHaveBeenCalled();
  });
});
