import React from 'react';
import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type Shipping from '@/pages/types/Shipping.type';
import type Item from '@/pages/types/items.type';
import type { OrderAppointmentsTestContext } from './orderAppointmentsTestContext';

export function registerOrderAppointmentsNoticesAndModalCases({
  initial,
  items,
  Harness,
  openOperation,
  expandOperationItems,
  closeOperation,
  addOperation,
  selectHandling,
}: OrderAppointmentsTestContext): void {
  it('mantém os avisos editados separados em cada operação', () => {
    const withOperations = {
      ...initial,
      scheduling: {
        ...initial.scheduling,
        appointments: [
          {
            id: 'operation-1', deliveryMethod: 'delivery' as const, itemIds: ['line-1'],
            itemQuantities: { 'line-1': 1 },
            notices: { callBeforeDelivery: true, bringCardMachine: false, callOnArrival: false },
            scheduling: initial.scheduling,
          },
          {
            id: 'operation-2', deliveryMethod: 'delivery' as const, itemIds: ['line-2'],
            itemQuantities: { 'line-2': 1 },
            notices: { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: true },
            scheduling: initial.scheduling,
          },
        ],
      },
    } as Shipping;
    render(<Harness initialShipping={withOperations} isSale />);

    openOperation(2);
    expect(screen.getByRole('heading', { name: 'Avisos sobre a Entrega' })).toBeTruthy();
    fireEvent.click(document.querySelector<HTMLInputElement>(
      'input[name="appointment-operation-2-callBeforeDelivery"][value="true"]'
    )!);
    closeOperation();

    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0].notices.callBeforeDelivery).toBe(true);
    expect(state.scheduling.appointments[1].notices).toMatchObject({
      callBeforeDelivery: true,
      bringCardMachine: false,
      callOnArrival: true,
    });
  });

  it('mantém apenas um tópico principal expandido no modal da operação', () => {
    render(<Harness />);
    openOperation(1);

    const itemsSection = screen.getByRole('button', { name: /Itens desta operação/ });
    const addressSection = screen.getByRole('button', { name: 'Endereço e frete' });
    const scheduleSection = screen.getByRole('button', { name: 'Programação' });

    expect(scheduleSection.getAttribute('aria-expanded')).toBe('true');
    expect(itemsSection.getAttribute('aria-expanded')).toBe('false');
    expect(addressSection.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(itemsSection);
    expect(itemsSection.getAttribute('aria-expanded')).toBe('true');
    expect(addressSection.getAttribute('aria-expanded')).toBe('false');
    expect(scheduleSection.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(addressSection);
    expect(addressSection.getAttribute('aria-expanded')).toBe('true');
    expect(itemsSection.getAttribute('aria-expanded')).toBe('false');
    expect(scheduleSection.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(scheduleSection);
    expect(scheduleSection.getAttribute('aria-expanded')).toBe('true');
    expect(itemsSection.getAttribute('aria-expanded')).toBe('false');
    expect(addressSection.getAttribute('aria-expanded')).toBe('false');
  });

  it('migra avisos antigos do pedido somente para a operação 1', () => {
    const withLegacyNotices = {
      ...initial,
      callBeforeDelivery: true,
      bringCardMachine: false,
      callOnArrival: true,
      scheduling: {
        ...initial.scheduling,
        appointments: [
          {
            id: 'operation-1', deliveryMethod: 'delivery' as const, itemIds: ['line-1'],
            itemQuantities: { 'line-1': 1 }, scheduling: initial.scheduling,
          },
          {
            id: 'operation-2', deliveryMethod: 'delivery' as const, itemIds: ['line-2'],
            itemQuantities: { 'line-2': 1 }, scheduling: initial.scheduling,
          },
        ],
      },
    } as Shipping;
    render(<Harness initialShipping={withLegacyNotices} isSale />);

    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0].notices).toMatchObject({
      callBeforeDelivery: true,
      bringCardMachine: false,
      callOnArrival: true,
    });
    expect(state.scheduling.appointments[1].notices).toBeUndefined();
    expect(state).not.toHaveProperty('callBeforeDelivery');
  });

  it('guarda modalidade e manuseio de cada parcela do item separadamente', () => {
    render(<Harness isSale />);
    openOperation(1);
    expandOperationItems();
    selectHandling('Manuseio de Cadeira', 'Entregue montado');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    closeOperation();
    addOperation();
    fireEvent.click(screen.getByRole('radio', { name: 'Retirada' }));
    expect(screen.getByRole('heading', { name: 'Avisos sobre a Retirada' })).toBeTruthy();
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    selectHandling('Manuseio de Cadeira', 'Retirada na caixa');
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0]).toMatchObject({ deliveryMethod: 'delivery', itemHandlings: { 'line-2': { handlingType: 'Entregue montado' } } });
    expect(state.scheduling.appointments[1]).toMatchObject({ deliveryMethod: 'pickup', itemHandlings: { 'line-2': { handlingType: 'Retirada na caixa' } } });
    expect(state.deliveryMethod).toBe('delivery');
  });

  it('abre as opções de manuseio da operação em um diálogo contido na viewport', () => {
    render(<Harness />);
    openOperation(1);
    expandOperationItems();
    fireEvent.click(screen.getByRole('combobox', { name: 'Manuseio de Cadeira' }));

    const dialog = screen.getByRole('dialog', { name: 'Manuseio de Cadeira' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect((dialog as HTMLElement).style.maxHeight).toBe('calc(100dvh - 2rem)');
    expect((screen.getByRole('combobox', { name: 'Manuseio de Cadeira' }) as HTMLButtonElement)
      .getAttribute('aria-haspopup')).toBe('dialog');
    expect((screen.getByRole('listbox', { name: 'Manuseio de Cadeira' }) as HTMLElement).style.maxHeight)
      .toBe('max(6rem, calc(100dvh - 9rem))');

    fireEvent.click(screen.getByRole('option', { name: 'Entregue montado' }));
    expect(screen.queryByRole('dialog', { name: 'Manuseio de Cadeira' })).toBeNull();
  });

  it('permite atribuir um serviço a outra operação sem exigir manuseio de produto', () => {
    const service = { orderItemId: 'service', description: 'Instalação', quantity: 1, itemType: 'service' } as Item;
    render(<Harness orderItems={[...items, service]} />);
    openOperation(1);
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Instalação/ }));
    closeOperation();
    addOperation();
    fireEvent.click(screen.getByRole('radio', { name: 'Entrega' }));
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Instalação/ }));
    expect(screen.queryByRole('combobox', { name: 'Manuseio de Instalação' })).toBeNull();
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[1]).toMatchObject({
      deliveryMethod: 'delivery', itemIds: ['service'], itemQuantities: { service: 1 },
    });
  });
}
