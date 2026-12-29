// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type Order from '@/pages/types/order.type';
import { getSaoPauloDayInfo } from '../../../../../../../shared-utils/commercialOrderRules';

const fetchScheduledAndDraftOrdersMock = vi.fn();
let realtimeListener: (() => void) | null = null;
const unsubscribeMock = vi.fn();

vi.mock('@/pages/utils/orderHistoryService', () => ({
  fetchScheduledAndDraftOrders: (...args: unknown[]) => fetchScheduledAndDraftOrdersMock(...args),
  subscribeToOrderChanges: (callback: () => void) => {
    realtimeListener = callback;
    return () => {
      unsubscribeMock();
      if (realtimeListener === callback) realtimeListener = null;
    };
  },
}));

vi.mock('@/hooks/useDailyWeather', () => ({
  useDailyWeatherForecast: () => ({}),
}));

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: () => ({
    orderTypeColors: { delivery: 'green', pickup: 'purple', assistance: 'orange' },
    deliveryHandlingOptions: [],
    pickupHandlingOptions: [],
    orderStatuses: [
      { id: 'draft', label: 'Rascunho', color: 'slate' },
      { id: 'scheduled', label: 'Agendado', color: 'amber' },
      { id: 'fulfilled', label: 'Atendido', color: 'emerald' },
      { id: 'cancelled', label: 'Cancelado', color: 'rose' },
    ],
    showScheduleNoticeLabels: false,
  }),
  subscribeToSettings: () => () => {},
}));

vi.mock('@/pages/App/DeliverySchedule/OrderDetailsModal', () => ({
  default: ({
    order,
    onClose,
    isReadOnly,
  }: {
    order: Order;
    onClose: () => void;
    isReadOnly?: boolean;
  }) => (
    <div data-testid="order-details-modal" data-readonly={String(Boolean(isReadOnly))}>
      <span>Detalhes: {order.customerData?.fullName}</span>
      <button type="button" onClick={onClose}>
        Fechar detalhes
      </button>
    </div>
  ),
}));

import { clearScheduledDayOperationsCache } from '@/hooks/useScheduledDayOperations';
import { ScheduledDateCardsSection } from '../agendamento/ScheduledDateCardsSection';

const makeOrder = (overrides: Partial<Order> & { id: string; customerName: string; date: string; time?: string }): Order =>
  ({
    id: overrides.id,
    orderType: overrides.orderType ?? 'sale',
    status: overrides.status ?? 'scheduled',
    customerData: {
      fullName: overrides.customerName,
      phone: '',
      fullAddress: { street: 'Rua Teste', number: '100', neighborhood: 'Centro', city: 'Sorocaba' },
    },
    shipping: {
      value: 0,
      deliveryMethod: overrides.shipping?.deliveryMethod ?? 'delivery',
      orderType: 'sale',
      scheduling: {
        date: overrides.date,
        time: overrides.time ?? '09:00',
        startTime: overrides.time ?? '09:00',
        type: 'fixed',
        dateType: 'fixed',
      },
      ...(overrides.shipping || {}),
    },
    items: overrides.items ?? [{ description: 'Sofá Teste', quantity: 1 }],
  }) as Order;

describe('ScheduledDateCardsSection — operações por dia', () => {
  const todayIso = getSaoPauloDayInfo(0).isoDate;
  const tomorrowIso = getSaoPauloDayInfo(1).isoDate;

  beforeEach(() => {
    clearScheduledDayOperationsCache();
    fetchScheduledAndDraftOrdersMock.mockReset();
    unsubscribeMock.mockReset();
    realtimeListener = null;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('não consulta operações quando a seção está recolhida', () => {
    render(
      <ScheduledDateCardsSection
        baseId="test"
        isExpanded={false}
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={vi.fn()}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    expect(fetchScheduledAndDraftOrdersMock).not.toHaveBeenCalled();
  });

  it('exibe singular/plural com linha tracejada, abre modal sem tópico e preserva seleção de data', async () => {
    const onSelectDateMode = vi.fn();
    const orders = [
      makeOrder({ id: 'ord-1', customerName: 'Maria Silva', date: todayIso, time: '09:00' }),
      makeOrder({ id: 'ord-2', customerName: 'João Souza', date: tomorrowIso, time: '10:00' }),
      makeOrder({
        id: 'ord-3',
        customerName: 'Ana Lima',
        date: tomorrowIso,
        time: '14:00',
        shipping: {
          value: 0,
          deliveryMethod: 'pickup',
          orderType: 'sale',
          scheduling: { date: tomorrowIso, time: '14:00', startTime: '14:00', type: 'fixed', dateType: 'fixed' },
        },
      }),
    ];
    fetchScheduledAndDraftOrdersMock.mockResolvedValue(orders);

    render(
      <ScheduledDateCardsSection
        baseId="test"
        isExpanded
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={onSelectDateMode}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    // Uma única chamada para todo o intervalo visível
    await waitFor(() => {
      expect(screen.getByTestId(`day-operations-trigger-${todayIso}`)).toHaveTextContent('1 operação');
    });
    expect(fetchScheduledAndDraftOrdersMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(`day-operations-trigger-${tomorrowIso}`)).toHaveTextContent('2 operações');

    // Verifica linha tracejada e ícone SVG de abrir
    const todayTrigger = screen.getByTestId(`day-operations-trigger-${todayIso}`);
    expect(todayTrigger.querySelector('.border-dashed')).not.toBeNull();
    expect(todayTrigger.querySelector('svg')).not.toBeNull();

    // Clicar no gatilho de operações NÃO deve selecionar a data
    fireEvent.click(todayTrigger);
    expect(onSelectDateMode).not.toHaveBeenCalled();

    // Modal deve abrir com o card da operação, sem o tópico sticky da Agenda (#date-...)
    const modal = await screen.findByTestId(`day-operations-modal-${todayIso}`);
    expect(modal).toBeInTheDocument();
    expect(modal.querySelector(`[id="date-${todayIso}"]`)).toBeNull();
    expect(screen.getByText('Maria Silva')).toBeInTheDocument();
    expect(screen.queryByText('João Souza')).not.toBeInTheDocument();

    // Clicar no card abre detalhes somente leitura e Escape fecha primeiro os detalhes
    fireEvent.click(screen.getByText('Maria Silva'));
    const details = await screen.findByTestId('order-details-modal');
    expect(details).toHaveAttribute('data-readonly', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('order-details-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId(`day-operations-modal-${todayIso}`)).toBeInTheDocument();

    // Segundo Escape fecha o modal do dia
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId(`day-operations-modal-${todayIso}`)).not.toBeInTheDocument();

    // Clicar na área principal do card continua selecionando a data normalmente
    fireEvent.click(screen.getByRole('button', { name: /^Hoje,/i }));
    expect(onSelectDateMode).toHaveBeenCalledWith('today');
  });

  it('mostra 0 operações e estado vazio no modal quando não há agendamentos no dia', async () => {
    fetchScheduledAndDraftOrdersMock.mockResolvedValue([]);

    render(
      <ScheduledDateCardsSection
        baseId="test"
        isExpanded
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={vi.fn()}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    const todayTrigger = await screen.findByTestId(`day-operations-trigger-${todayIso}`);
    await waitFor(() => {
      expect(todayTrigger).toHaveTextContent('0 operações');
    });

    fireEvent.click(todayTrigger);
    expect(await screen.findByText('Nenhuma operação agendada para este dia.')).toBeInTheDocument();
  });

  it('exibe erro com retry e reutiliza cache ao reabrir', async () => {
    fetchScheduledAndDraftOrdersMock
      .mockRejectedValueOnce(new Error('Falha de rede'))
      .mockResolvedValueOnce([
        makeOrder({ id: 'ord-9', customerName: 'Carlos Eduardo', date: todayIso }),
      ]);

    const { unmount } = render(
      <ScheduledDateCardsSection
        baseId="test"
        isExpanded
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={vi.fn()}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    const todayTrigger = await screen.findByTestId(`day-operations-trigger-${todayIso}`);
    await waitFor(() => {
      expect(todayTrigger).toHaveTextContent('Operações');
    });

    fireEvent.click(todayTrigger);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as operações deste período.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Carlos Eduardo')).toBeInTheDocument();
    expect(fetchScheduledAndDraftOrdersMock).toHaveBeenCalledTimes(2);

    // Remontar dentro do TTL reutiliza cache sem nova consulta
    unmount();
    render(
      <ScheduledDateCardsSection
        baseId="test-2"
        isExpanded
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={vi.fn()}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId(`day-operations-trigger-${todayIso}`)).toHaveTextContent('1 operação');
    });
    expect(fetchScheduledAndDraftOrdersMock).toHaveBeenCalledTimes(2);
  });

  it('invalida o cache e recarrega com debounce quando o realtime sinaliza alteração', async () => {
    fetchScheduledAndDraftOrdersMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        makeOrder({ id: 'ord-rt', customerName: 'Cliente Novo', date: todayIso }),
      ]);

    render(
      <ScheduledDateCardsSection
        baseId="test-rt"
        isExpanded
        onToggleExpanded={vi.fn()}
        isScheduleReadOnly={false}
        isRequired
        effectiveDateMode=""
        customDateValue=""
        customRangeStartDateValue=""
        customRangeEndDateValue=""
        onSelectDateMode={vi.fn()}
        onCustomDateChange={vi.fn()}
        onCustomDateRangeChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId(`day-operations-trigger-${todayIso}`)).toHaveTextContent('0 operações');
    });
    expect(realtimeListener).not.toBeNull();

    vi.useFakeTimers();
    act(() => {
      realtimeListener?.();
      vi.advanceTimersByTime(450);
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByTestId(`day-operations-trigger-${todayIso}`)).toHaveTextContent('1 operação');
    });
    expect(fetchScheduledAndDraftOrdersMock).toHaveBeenCalledTimes(2);
  });
});
