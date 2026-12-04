// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../../../utils/orderDetailsLoader', () => ({ loadCompleteOrder: mocks.load }));
vi.mock('../../SalesOrder/ShippingComponents/MapRoute', () => ({ default: () => null }));
vi.mock('../OrderDetailsModalComponents/ItemsFinancialInfo', () => ({
  ItemsTable: () => null,
  FinancialSummary: () => null,
  PaymentDetails: () => null,
}));
vi.mock('@/pages/utils/settingsService', () => ({ getSettings: () => ({}) }));
vi.mock('../ScheduleCardView/components/CardHeaderBadges', () => ({ CardHeaderBadges: () => null }));
vi.mock('../ScheduleCardView/components/CardTimeStatusBar', () => ({ CardTimeStatusBar: () => null }));
vi.mock('../ScheduleCardView/components/CardItemsList', () => ({ CardItemsList: () => null }));
vi.mock('../ScheduleCardView/components/CardLinkedOrderOverlay', () => ({ CardLinkedOrderOverlay: () => null }));

import OrderDetailsModal from '../OrderDetailsModal';
import { DeliveryOrderCard } from '../ScheduleCardView/components/DeliveryOrderCard';
import { resolveOperationAddress } from '../../../../../../shared-utils/orders/operationAddress';
import { expandOrderAppointments } from '../../../../../../shared-utils/orderAppointmentOccurrences';

const fullOrder: any = {
  id: 'sale-1', orderType: 'sale',
  customerData: { fullName: 'Cliente', fullAddress: { street: 'Rua do Cliente', number: '10', city: 'Colombo' } },
  items: [{ orderItemId: 'a', quantity: 1 }, { orderItemId: 'b', quantity: 1 }],
  shipping: {
    deliveryMethod: 'delivery', useCustomerAddress: true,
    scheduling: { appointments: [
      { id: 'custom', deliveryMethod: 'delivery', itemIds: ['a'], useCustomerAddress: false,
        deliveryAddress: { street: 'Rua da Operação', number: '20', city: 'Curitiba', observation: 'Portão azul' },
        scheduling: {} },
      { id: 'customer', deliveryMethod: 'delivery', itemIds: ['b'], useCustomerAddress: true, scheduling: {} },
    ] },
  },
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('endereço das operações nos detalhes da venda', () => {
  it('apresenta o endereço e a observação de cada operação na venda completa', () => {
    mocks.load.mockResolvedValue(fullOrder);
    render(<OrderDetailsModal order={fullOrder} onClose={() => {}} />);
    expect(screen.getByText('Operação 1/2')).toBeTruthy();
    expect(screen.getByText('Operação 2/2')).toBeTruthy();
    expect(screen.getByText(/Rua da Operação, 20, Curitiba/i)).toBeTruthy();
    expect(screen.getByText('Portão azul')).toBeTruthy();
    expect(screen.getByText(/Rua do Cliente, 10, Colombo/i)).toBeTruthy();
  });

  it('mantém a operação selecionada após carregar uma venda resumida', async () => {
    mocks.load.mockResolvedValue(fullOrder);
    render(<OrderDetailsModal order={{ id: 'sale-1', __orderSummary: true,
      scheduleAppointment: { appointmentId: 'custom' } } as any} onClose={() => {}} />);
    expect(await screen.findByText(/Rua da Operação, 20, Curitiba/i)).toBeTruthy();
    expect(screen.queryByText(/Rua do Cliente, 10, Colombo/i)).toBeNull();
    expect(screen.getByText('Operação 1/2')).toBeTruthy();
  });

  it('respeita a escolha do cliente e não completa outro endereço com os dados dele', () => {
    const customer = fullOrder.customerData;
    expect(resolveOperationAddress({ useCustomerAddress: true, deliveryAddress: { street: 'Antiga' } }, customer))
      .toEqual(customer.fullAddress);
    expect(resolveOperationAddress({ useCustomerAddress: false, deliveryAddress: { city: 'Curitiba' } }, customer))
      .toEqual({ city: 'Curitiba' });
    expect(resolveOperationAddress({ useCustomerAddress: false }, customer)).toBeUndefined();
    expect(resolveOperationAddress({ deliveryAddress: {} }, customer)).toEqual(customer.fullAddress);
  });

  it('exibe no cartão da agenda o endereço da operação, não o do cadastro', () => {
    const occurrence = expandOrderAppointments(fullOrder)[0];
    render(<DeliveryOrderCard order={occurrence} index={0} onOrderClick={() => {}} />);
    expect(screen.getByText(/Rua da Operação, 20, Portão azul, Curitiba/i)).toBeTruthy();
    expect(screen.queryByText(/Rua do Cliente/i)).toBeNull();
  });
});
