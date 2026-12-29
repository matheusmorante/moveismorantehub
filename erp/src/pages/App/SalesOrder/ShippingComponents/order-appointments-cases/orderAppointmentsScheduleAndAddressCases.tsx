import React, { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type Shipping from '@/pages/types/Shipping.type';
import type CustomerData from '@/pages/types/customerData.type';
import { OrderAppointments } from '../OrderAppointments';
import type { OrderAppointmentsTestContext } from './orderAppointmentsTestContext';

export function registerOrderAppointmentsScheduleAndAddressCases({
  initial,
  Harness,
  openOperation,
  expandOperationAddress,
  closeOperation,
  addOperation,
}: OrderAppointmentsTestContext): void {
  it('ao mudar retirada imediata para entrega, pede uma programação de entrega', () => {
    const pickup = { ...initial, deliveryMethod: 'pickup', scheduling: { ...initial.scheduling, immediatePickup: true, notInformed: true } } as Shipping;
    render(<Harness initialShipping={pickup} />);
    openOperation(1);
    fireEvent.click(screen.getByRole('radio', { name: 'Entrega' }));
    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.deliveryMethod).toBe('delivery');
    expect(state.scheduling).toMatchObject({ immediatePickup: false, notInformed: false, date: '', startTime: '' });
  });

  it('limpa a memória visual da programação ao alternar uma segunda operação para pendente', () => {
    const scheduled = {
      ...initial,
      scheduling: {
        ...initial.scheduling,
        appointments: [
          {
            id: 'operation-1', deliveryMethod: 'delivery' as const, itemIds: ['line-1'],
            itemQuantities: { 'line-1': 1 },
            scheduling: { ...initial.scheduling, date: '2026-11-18', startTime: '09:00' },
          },
          {
            id: 'operation-2', deliveryMethod: 'pickup' as const, itemIds: ['line-2'],
            itemQuantities: { 'line-2': 1 },
            scheduling: { ...initial.scheduling, date: '2026-11-19', startTime: '14:00' },
          },
        ],
      },
    } as Shipping;

    render(<Harness initialShipping={scheduled} />);
    openOperation(2);
    expect(JSON.parse(screen.getByTestId('schedule-memory').textContent!)).toMatchObject({
      customDate: '2026-11-19', customTime: '14:00',
    });

    fireEvent.click(screen.getByRole('radio', { name: 'Agendar depois' }));
    expect(JSON.parse(screen.getByTestId('schedule-memory').textContent!)).toMatchObject({
      dateMode: null, timeMode: null, customDate: '', customTime: '',
    });
    expect(JSON.parse(screen.getByTestId('shipping').textContent!).scheduling.appointments[1].scheduling)
      .toMatchObject({ pendingScheduling: true, date: '', startTime: '', endTime: '' });

    fireEvent.click(screen.getByRole('radio', { name: 'Agendar' }));
    expect(JSON.parse(screen.getByTestId('schedule-memory').textContent!)).toMatchObject({
      dateMode: null, timeMode: null, customDate: '', customTime: '',
    });
    expect(JSON.parse(screen.getByTestId('shipping').textContent!).scheduling.appointments[1].scheduling)
      .toMatchObject({ pendingScheduling: false, date: '', startTime: '', endTime: '' });
  });

  it('guarda o frete na operação de entrega, atualiza o card e oculta o campo na retirada', () => {
    render(<Harness />);
    openOperation(1);
    expandOperationAddress();
    expect(screen.getByText('Frete')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Definir frete da operação' }));
    closeOperation();

    expect(screen.getAllByText(/Frete R\$ 35,00/)).toHaveLength(2);
    expect(JSON.parse(screen.getByTestId('shipping').textContent!).value).toBe(35);

    openOperation(1);
    fireEvent.click(screen.getByRole('radio', { name: 'Retirada' }));
    expect(screen.queryByText('Frete')).toBeNull();
    expect(JSON.parse(screen.getByTestId('shipping').textContent!).value).toBe(0);
  });

  it('marca como pendente o endereço ausente e mostra o erro no tópico da operação', () => {
    render(<Harness errors={{
      shipping_appointment_principal_address_street: 'Rua é obrigatória.',
    }} />);

    expect(screen.getAllByText('Falta preencher').length).toBeGreaterThan(0);
    openOperation(1);
    expandOperationAddress();

    const addressLegend = screen.getByText('Endereço', { exact: true });
    expect(addressLegend.getAttribute('title')).toBe('Rua é obrigatória.');
    expect(addressLegend.className).toContain('text-red-600');
  });

  it('salva endereço diferente somente na operação editada', async () => {
    const twoOperations = {
      ...initial,
      scheduling: {
        ...initial.scheduling,
        appointments: [
          {
            id: 'first', deliveryMethod: 'delivery' as const, itemIds: ['line-1'],
            itemQuantities: { 'line-1': 1 }, useCustomerAddress: true, scheduling: initial.scheduling,
          },
          {
            id: 'second', deliveryMethod: 'delivery' as const, itemIds: ['line-2'],
            itemQuantities: { 'line-2': 2 }, useCustomerAddress: true, scheduling: initial.scheduling,
          },
        ],
      },
    } as Shipping;
    render(<Harness initialShipping={twoOperations} />);
    openOperation(2);
    expandOperationAddress();

    fireEvent.click(screen.getByRole('radio', { name: 'Usar endereço diferente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar endereço' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Rua/Avenida' }), { target: { value: 'Rua da Operação' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: 123'), { target: { value: '25' } });
    fireEvent.change(screen.getByPlaceholderText('Nome da cidade'), { target: { value: 'Colombo' } });
    expect((screen.getByRole('textbox', { name: 'Rua/Avenida' }) as HTMLInputElement).value).toBe('Rua da Operação');
    expect((screen.getByPlaceholderText('Ex: 123') as HTMLInputElement).value).toBe('25');
    expect((screen.getByPlaceholderText('Nome da cidade') as HTMLInputElement).value).toBe('Colombo');
    fireEvent.click(screen.getByRole('button', { name: /^Adicionar$/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Adicionar endereço' })).toBeNull());

    const state = JSON.parse(screen.getByTestId('shipping').textContent!);
    expect(state.scheduling.appointments[0]).toMatchObject({ useCustomerAddress: true });
    expect(state.scheduling.appointments[0].deliveryAddress).toBeUndefined();
    expect(state.scheduling.appointments[1]).toMatchObject({
      useCustomerAddress: false,
      deliveryAddress: { street: 'Rua da Operação', number: '25', city: 'Colombo' },
    });
  });

  it('só exibe frete depois da operação nova ser definida como entrega', () => {
    render(<Harness isNewSale />);
    addOperation();
    expect(screen.queryByText('Frete')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Entrega' }));
    expandOperationAddress();
    expect(screen.getByText('Frete')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Retirada' }));
    expect(screen.queryByText('Frete')).toBeNull();
  });

  it('atualiza o endereço do cliente e recalcula a rota ao voltar de outro endereço para o endereço do cliente', async () => {
    const initialCustomer: CustomerData = {
      id: 'cliente-1',
      fullName: 'Ana Teste',
      phone: '41999998888',
      noAddress: false,
      fullAddress: {
        street: 'Rua Antiga',
        number: '10',
        neighborhood: 'Centro',
        city: 'Curitiba',
        state: 'PR',
        cep: '80000-000',
        complement: '',
        observation: '',
      },
    };
    const updatedCustomer: CustomerData = {
      ...initialCustomer,
      fullAddress: {
        ...initialCustomer.fullAddress,
        street: 'Rua Nova Atualizada',
        number: '250',
      },
    };
    const onAutoCalculateDistance = vi.fn(async () => {});
    const onRefreshCustomerData = vi.fn<() => Promise<CustomerData | null>>();

    function CustomerRefreshHarness() {
      const [shipping, setShipping] = useState(initial);
      const [customerData, setCustomerData] = useState(initialCustomer);
      onRefreshCustomerData.mockImplementation(async () => {
        setCustomerData(updatedCustomer);
        return updatedCustomer;
      });
      return (
        <OrderAppointments
          shipping={shipping}
          setShipping={setShipping}
          items={[
            { orderItemId: 'line-1', description: 'Mesa', quantity: 1 },
          ] as any}
          customerData={customerData}
          errors={{}}
          onAutoCalculateDistance={onAutoCalculateDistance}
          onRefreshCustomerData={onRefreshCustomerData}
        />
      );
    }

    render(<CustomerRefreshHarness />);
    openOperation(1);
    fireEvent.click(screen.getByRole('button', { name: 'Avançar para Itens' }));
    fireEvent.click(screen.getByRole('button', { name: 'Avançar para Endereço e frete' }));
    expect(screen.getByText(/Rua Antiga, 10/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Usar endereço diferente' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Usar o mesmo endereço do cliente' }));

    await waitFor(() => {
      expect(onRefreshCustomerData).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Rua Nova Atualizada, 250/)).toBeTruthy();
      expect(onAutoCalculateDistance).toHaveBeenCalledWith(
        expect.objectContaining({ street: 'Rua Nova Atualizada', number: '250' }),
        expect.objectContaining({ silentSuccess: true }),
      );
    });
  });
}
