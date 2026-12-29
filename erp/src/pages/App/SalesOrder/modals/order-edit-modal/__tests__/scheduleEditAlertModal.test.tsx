// @vitest-environment happy-dom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Order from '@/pages/types/order.type';
import {
  getScheduleEditAlertChanges,
  isOrderEligibleForScheduleEditAlert,
} from '../utils/scheduleEditChanges';
import { ScheduleEditAlertModal } from '../components/ScheduleEditAlertModal';

const { sendShippingMock, sendCustomerMock, printShippingMock, updateOrderMock } = vi.hoisted(() => ({
  sendShippingMock: vi.fn(),
  sendCustomerMock: vi.fn(),
  printShippingMock: vi.fn().mockResolvedValue(undefined),
  updateOrderMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/pages/utils/orderHistoryService', () => ({
  updateOrder: updateOrderMock,
}));

vi.mock('../../../OrderActions/orderActionsConfig', () => ({
  actionsMap: {
    SEND_SHIPPING_ORDER: sendShippingMock,
    SEND_CUSTOMER_ORDER: sendCustomerMock,
    PRINT_SHIPPING_ORDER: printShippingMock,
  },
}));

const makeSaleOrder = (overrides: Partial<Order> = {}): Order => ({
  id: 'order-1',
  orderNumber: 123,
  orderIndex: 123,
  orderType: 'sale',
  status: 'scheduled',
  date: '2026-12-29T12:00:00.000Z',
  updatedAt: '2026-12-29T12:00:00.000Z',
  seller: 'Vendedor',
  observation: '',
  items: [
    { orderItemId: 'item-1', description: 'Sofá 3 lugares', quantity: 1, unitPrice: 1000, unitDiscount: 0 } as any,
    { orderItemId: 'item-2', description: 'Poltrona', quantity: 1, unitPrice: 500, unitDiscount: 0 } as any,
  ],
  itemsSummary: { totalQuantity: 2, itemsSubtotal: 1500, totalDiscount: 0 } as any,
  payments: [],
  paymentsSummary: { totalPaid: 0, remaining: 1500 } as any,
  customerData: {
    fullName: 'Maria Silva',
    fullAddress: { street: 'Rua A', number: '10', neighborhood: 'Centro', city: 'Colombo', state: 'PR' },
  } as any,
  shipping: {
    deliveryMethod: 'delivery',
    value: 0,
    useCustomerAddress: true,
    scheduling: {
      dateType: 'fixed',
      date: '2026-12-30',
      type: 'range',
      startTime: '08:00',
      endTime: '12:00',
      appointments: [
        {
          id: 'op-1',
          itemIds: ['item-1'],
          itemQuantities: { 'item-1': 1 },
          deliveryMethod: 'delivery',
          useCustomerAddress: true,
          scheduling: { dateType: 'fixed', date: '2026-12-30', type: 'range', startTime: '08:00', endTime: '12:00' },
        },
        {
          id: 'op-2',
          itemIds: ['item-2'],
          itemQuantities: { 'item-2': 1 },
          deliveryMethod: 'pickup',
          useCustomerAddress: true,
          scheduling: { dateType: 'fixed', date: '2026-12-31', type: 'range', startTime: '13:00', endTime: '17:00' },
        },
      ],
    },
  } as any,
  ...overrides,
});

describe('modal de alerta ao editar agendamento após 15 minutos', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('valida elegibilidade de 15 minutos e ignora rascunhos ou vendas não-sale', () => {
    const now = Date.parse('2026-12-29T12:15:00.000Z');

    expect(
      isOrderEligibleForScheduleEditAlert(makeSaleOrder({ updatedAt: '2026-12-29T12:00:00.000Z' }), now),
    ).toBe(true);
    expect(
      isOrderEligibleForScheduleEditAlert(makeSaleOrder({ updatedAt: '2026-12-29T12:00:01.000Z' }), now),
    ).toBe(false);
    expect(
      isOrderEligibleForScheduleEditAlert(makeSaleOrder({ status: 'draft', updatedAt: '2026-12-29T11:00:00.000Z' }), now),
    ).toBe(false);
    expect(
      isOrderEligibleForScheduleEditAlert(makeSaleOrder({ orderType: 'budget', updatedAt: '2026-12-29T11:00:00.000Z' }), now),
    ).toBe(false);
  });

  it('detecta apenas as operações alteradas e ignora edição sem mudança de agendamento', () => {
    const now = Date.parse('2026-12-29T13:00:00.000Z');
    const prev = makeSaleOrder();
    const unchanged = makeSaleOrder({ seller: 'Outro vendedor' });
    expect(getScheduleEditAlertChanges(prev, unchanged, now)).toEqual([]);

    const bothChanged = makeSaleOrder({
      shipping: {
        ...prev.shipping,
        scheduling: {
          ...prev.shipping.scheduling,
          appointments: [
            {
              ...prev.shipping.scheduling.appointments![0],
              scheduling: { dateType: 'fixed', date: '2027-01-02', type: 'range', startTime: '09:00', endTime: '12:00' },
            },
            {
              ...prev.shipping.scheduling.appointments![1],
              scheduling: { dateType: 'fixed', date: '2027-01-03', type: 'range', startTime: '14:00', endTime: '17:00' },
            },
          ],
        },
      } as any,
    });

    const changes = getScheduleEditAlertChanges(prev, bothChanged, now);
    expect(changes).toHaveLength(2);
    expect(changes.map((c) => c.entry.id)).toEqual(['op-1', 'op-2']);
  });

  it('bloqueia fechamento por 5 segundos, exibe tópicos por operação e aciona envio/impressão', async () => {
    const prev = makeSaleOrder();
    const next = makeSaleOrder({
      shipping: {
        ...prev.shipping,
        scheduling: {
          ...prev.shipping.scheduling,
          appointments: [
            {
              ...prev.shipping.scheduling.appointments![0],
              scheduling: { dateType: 'fixed', date: '2027-01-02', type: 'range', startTime: '09:00', endTime: '12:00' },
            },
            {
              ...prev.shipping.scheduling.appointments![1],
              scheduling: { dateType: 'fixed', date: '2027-01-03', type: 'range', startTime: '14:00', endTime: '17:00' },
            },
          ],
        },
      } as any,
    });
    const changes = getScheduleEditAlertChanges(prev, next, Date.parse('2026-12-29T13:00:00.000Z'));
    const onClose = vi.fn();

    render(<ScheduleEditAlertModal order={next} changes={changes} onClose={onClose} />);

    expect(screen.getByText(/avise os entregadores se possível \(presencialmente, por ligação ou marcando eles no grupo de entregas\)/i)).toBeTruthy();
    expect(screen.getByTestId('schedule-edit-topic-op-1')).toBeTruthy();
    expect(screen.getByTestId('schedule-edit-topic-op-2')).toBeTruthy();

    const closeBtn = screen.getByRole('button', { name: 'Fechar (5s)' });
    expect((closeBtn as HTMLButtonElement).disabled).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByRole('button', { name: 'Fechar (1s)' }).hasAttribute('disabled')).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const unlockedCloseBtn = screen.getByRole('button', { name: 'Fechar' });
    expect((unlockedCloseBtn as HTMLButtonElement).disabled).toBe(false);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar para a equipe/i }));
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Imprimir papel da operação 1/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sendShippingMock).toHaveBeenCalledTimes(1);
    expect(printShippingMock).toHaveBeenCalledTimes(1);
    expect(printShippingMock.mock.calls[0][0].operationContext.appointmentId).toBe('op-1');

    fireEvent.click(unlockedCloseBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
