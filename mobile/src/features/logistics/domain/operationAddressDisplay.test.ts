import { describe, expect, it } from 'vitest';
import { expandOrderAppointments } from '../../../../../shared-utils/orderAppointmentOccurrences';
import { getDetailOperationShippings } from '../../../../../shared-utils/orders/operationAddress';
import { formatFullAddress } from '../../../utils/orderUtils';
import { buildDeliveryRouteItems } from './deliveryRouteBuilder';

describe('endereço da operação no app', () => {
  it('mostra o destino da operação e não mistura campos do endereço do cliente', () => {
    const customer = { fullAddress: { street: 'Rua do Cliente', number: '10', city: 'Colombo' } };
    const shipping = { useCustomerAddress: false, deliveryAddress: { street: 'Rua da Operação', city: 'Curitiba' } };
    expect(formatFullAddress(shipping, customer)).toBe('Rua da Operação - Curitiba');
    expect(formatFullAddress({ useCustomerAddress: true, deliveryAddress: { street: 'Outra' } }, customer))
      .toBe('Rua do Cliente, 10 - Colombo');
    expect(formatFullAddress({ useCustomerAddress: false }, customer)).toBe('');
  });

  it('separa os destinos de cada operação nos detalhes e no cronograma', () => {
    const date = '2026-12-04';
    const order = { id: 'order', status: 'scheduled', order_data: {
      customerData: { fullAddress: { street: 'Rua do Cliente', number: '10', city: 'Colombo' } },
      items: [{ orderItemId: 'a', quantity: 1 }, { orderItemId: 'b', quantity: 1 }],
      shipping: { deliveryMethod: 'delivery', scheduling: { appointments: [
        { id: 'a', itemIds: ['a'], useCustomerAddress: false, deliveryAddress: { street: 'Rua da Operação', number: '20', city: 'Curitiba' }, scheduling: { date } },
        { id: 'b', itemIds: ['b'], useCustomerAddress: true, scheduling: { date } },
      ] } },
    } };
    const shippings = getDetailOperationShippings(order);
    expect(shippings.map(({ shipping }) => formatFullAddress(shipping, order.order_data.customerData)))
      .toEqual(['Rua da Operação, 20 - Curitiba', 'Rua do Cliente, 10 - Colombo']);
    const routes = buildDeliveryRouteItems(expandOrderAppointments(order), 'today', date);
    expect(routes.map((route) => route.fullAddress)).toEqual(['Rua da Operação, 20, Curitiba', 'Rua do Cliente, 10, Colombo']);
  });
});
