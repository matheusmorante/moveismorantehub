import React from 'react';
import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type Shipping from '@/pages/types/Shipping.type';
import type { SchedulingSessionMemory } from '../Agendamento';
import type { OrderAppointmentsTestContext } from './orderAppointmentsTestContext';

export function registerOrderAppointmentsAllocationCases({
  initial,
  Harness,
  clickLastButton,
  openOperation,
  expandOperationItems,
  expandOperationSchedule,
  closeOperation,
  addOperation,
}: OrderAppointmentsTestContext): void {
  it('mantém quantidade e manuseio visíveis, porém desativados, para item não selecionado', () => {
    const partial = {
      ...initial,
      scheduling: {
        ...initial.scheduling,
        appointments: [{
          id: 'principal',
          deliveryMethod: 'delivery' as const,
          itemIds: ['line-1'],
          itemQuantities: { 'line-1': 1 },
          itemHandlings: { 'line-1': { handlingType: '', assemblyResponsible: '' } },
          scheduling: initial.scheduling,
        }],
      },
    } as Shipping;
    render(<Harness initialShipping={partial} />);
    openOperation(1);
    expandOperationItems();

    const appointmentItemsTable = screen.getAllByRole('table')
      .find((table) => table.className.includes('md:table'));
    expect(appointmentItemsTable).toBeDefined();
    expect(screen.getByRole('columnheader', { name: 'Manuseio' })).toBeTruthy();
    const handlingLabels = Array.from(appointmentItemsTable!.querySelectorAll('td span'))
      .filter((label) => label.textContent?.trim().startsWith('Manuseio'));
    expect(handlingLabels).toHaveLength(2);
    expect(handlingLabels.every((label) => label.className.includes('md:hidden'))).toBe(true);
    const quantityInput = screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }) as HTMLInputElement;
    expect(quantityInput.disabled).toBe(true);
    expect(quantityInput.value).toBe('');
    expect((screen.getByRole('combobox', { name: 'Manuseio de Cadeira' }) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole('checkbox', { name: /Cadeira/ }) as HTMLInputElement).disabled).toBe(false);
    expect(quantityInput.closest('td')?.className).toContain('md:align-bottom');
    expect(quantityInput.closest('td')?.className).toContain('md:pb-0');
    const handlingCell = screen.getByRole('combobox', { name: 'Manuseio de Cadeira' }).closest('td');
    expect(handlingCell?.className).toContain('md:align-bottom');
    expect(handlingCell?.className).toContain('md:pb-0');
  });

  it('isola itens e programação de cada agendamento e espelha o primeiro na raiz', () => {
    render(<Harness />);
    openOperation(1);
    expandOperationItems();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    closeOperation();
    addOperation();
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    expandOperationSchedule();
    fireEvent.click(screen.getByRole('button', { name: /Definir data e horário/ }));

    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.date).toBe('2026-11-18');
    expect(state.scheduling.startTime).toBe('09:00');
    expect(state.scheduling.appointments[0].itemIds).toEqual(['line-1', 'line-2']);
    expect(state.scheduling.appointments[0].itemQuantities).toEqual({ 'line-1': 1, 'line-2': 1 });
    expect(state.scheduling.appointments[0].scheduling.date).toBe('2026-11-18');
    expect(state.scheduling.appointments[1].itemIds).toEqual(['line-2']);
    expect(state.scheduling.appointments[1].itemQuantities).toEqual({ 'line-2': 1 });
    expect(state.scheduling.appointments[1].scheduling).toMatchObject({ date: '2026-11-20', startTime: '10:30', time: '10:30' });

    closeOperation();
    openOperation(1);
    expandOperationSchedule();
    fireEvent.click(screen.getByRole('button', { name: /Definir data e horário/ }));
    const edited = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(edited.scheduling).toMatchObject({ date: '2026-11-20', startTime: '10:30', time: '10:30' });
    expect(edited.scheduling.appointments[1]).toEqual(state.scheduling.appointments[1]);
  });

  it('impede alocar mais unidades do que o pedido e libera unidades ao remover um agendamento', () => {
    render(<Harness />);
    openOperation(1);
    expandOperationItems();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    closeOperation();
    addOperation();
    expandOperationItems();
    expect((screen.getByRole('checkbox', { name: /Mesa/ }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '99' } });
    expect((screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }) as HTMLInputElement).value).toBe('1');
    closeOperation();
    clickLastButton(/Remover operação 2/);
    openOperation(1);
    expandOperationItems();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '2' } });
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0].itemQuantities['line-2']).toBe(2);
  });

  it('disponibiliza apenas as unidades que ainda não foram atribuídas a outro agendamento', () => {
    render(<Harness />);
    openOperation(1);
    expandOperationItems();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    closeOperation();
    addOperation();
    expandOperationItems();
    expect((screen.getByRole('checkbox', { name: /Cadeira/ }) as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    closeOperation();
    addOperation();
    expandOperationItems();
    expect((screen.getByRole('checkbox', { name: /Cadeira/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getAllByText('Todas as unidades já estão em outras operações').length).toBeGreaterThan(0);
    closeOperation();
    openOperation(2);
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    closeOperation();
    openOperation(3);
    expandOperationItems();
    expect((screen.getByRole('checkbox', { name: /Cadeira/ }) as HTMLInputElement).disabled).toBe(false);
  });

  it.each(['quantity', 'selection'])('preserva as quantidades implícitas legadas ao editar %s', (action) => {
    const legacy = { ...initial, scheduling: { ...initial.scheduling, appointments: [
      { id: 'legacy', itemIds: ['line-1', 'line-2'], scheduling: initial.scheduling },
    ] } } as Shipping;
    render(<Harness initialShipping={legacy} errors={{ shipping_appointment_legacy_items: 'Quantidade inválida' }} />);
    openOperation(1);
    expandOperationItems();
    expect(screen.getByRole('checkbox', { name: /Cadeira/ }).getAttribute('title')).toBe('Quantidade inválida');
    if (action === 'quantity') {
      fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    } else {
      fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    }
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0].itemQuantities).toEqual(
      action === 'quantity' ? { 'line-1': 1, 'line-2': 1 } : { 'line-1': 1 }
    );
  });

  it('ao remover o primeiro, promove o próximo e limpa a memória da data anterior', () => {
    const memory = { current: { initialized: true } as SchedulingSessionMemory | null };
    render(<Harness sessionMemoryRef={memory} />);
    openOperation(1);
    expandOperationItems();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quantidade de Cadeira/ }), { target: { value: '1' } });
    closeOperation();
    addOperation();
    expandOperationItems();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cadeira/ }));
    expandOperationSchedule();
    fireEvent.click(screen.getByRole('button', { name: /Definir data e horário/ }));
    closeOperation();
    clickLastButton(/Remover operação 1/);
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments).toHaveLength(1);
    expect(state.scheduling).toMatchObject({ date: '2026-11-20', startTime: '10:30' });
    expect(state.scheduling.appointments[0].itemQuantities).toEqual({ 'line-2': 1 });
    expect(memory.current).toBeNull();
  });
}
