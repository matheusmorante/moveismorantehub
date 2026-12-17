import { describe, expect, it } from 'vitest';
import type Shipping from '@/pages/types/Shipping.type';
import type Item from '@/pages/types/items.type';
import { validateShippingScheduling } from '../../../../../../shared-utils/commercialShippingRules';
import {
  getAppointmentDisplayState,
  getAppointments,
  getAvailableItemQuantityForAppointment,
  syncAppointmentsWithItems,
  syncServiceToolNoticesForAppointments,
} from './orderAppointmentsNormalization';

const baseShipping: Shipping = {
  value: 50,
  distance: 12,
  deliveryMethod: 'delivery',
  orderType: 'sale',
  scheduling: { date: '2026-11-25', time: '09:00', startTime: '09:00', type: 'fixed' },
};

const items = [
  { orderItemId: 'i1', description: 'Mesa', quantity: 2 },
  { orderItemId: 'i2', description: 'Instalação', quantity: 1, itemType: 'service' },
] as Item[];

describe('orderAppointmentsNormalization', () => {
  it('projeta operação principal com frete legado e calcula saldo disponível restante', () => {
    const appointments = getAppointments(baseShipping, items, false);
    expect(appointments).toHaveLength(1);
    expect(appointments[0]).toMatchObject({ id: 'principal', deliveryMethod: 'delivery', freightValue: 50, distance: 12 });

    const split = [
      { ...appointments[0], itemIds: ['i1'], itemQuantities: { i1: 1 } },
      { id: 'op-2', itemIds: [], itemQuantities: {}, scheduling: baseShipping.scheduling },
    ];
    expect(getAvailableItemQuantityForAppointment(split, 'op-2', items[0])).toBe(1);
  });

  it('sincroniza avisos de serviço e resume estado de exibição sem mutar entradas', () => {
    const [principal] = getAppointments(baseShipping, items, false);
    const synced = syncServiceToolNoticesForAppointments([principal], items);
    expect(synced.changed).toBe(true);
    expect(synced.appointments[0].notices?.instructions).toBeTruthy();

    const view = getAppointmentDisplayState({
      appointment: principal,
      index: 0,
      shipping: baseShipping,
      errors: {},
      schedulingValidationErrors: {},
      isNewSaleFlow: false,
      isSale: true,
      cardMachineRequired: false,
    });
    expect(view.isDelivery).toBe(true);
    expect(view.desktopScheduleSummary).toContain('Frete R$ 50,00');
    expect(view.mobileScheduleSummary).toContain('2 itens');
  });

  it('remove vínculos de itens excluídos da venda para não marcar a operação anterior como incompleta ao criar nova operação', () => {
    const initialShipping: Shipping = {
      ...baseShipping,
      scheduling: {
        ...baseShipping.scheduling,
        appointments: [
          {
            id: 'op-1',
            deliveryMethod: 'delivery',
            itemIds: ['item-a', 'item-b'],
            itemQuantities: { 'item-a': 1, 'item-b': 1 },
            itemHandlings: {
              'item-a': { handlingType: 'Entregue montado', assemblyResponsible: '' },
              'item-b': { handlingType: 'Entregue montado', assemblyResponsible: '' },
            },
            useCustomerAddress: true,
            distance: 12,
            freightValue: 50,
            notices: { callBeforeDelivery: true, bringCardMachine: false, callOnArrival: false },
            scheduling: baseShipping.scheduling,
          },
          {
            id: 'op-2',
            deliveryMethod: 'pickup',
            itemIds: ['item-c'],
            itemQuantities: { 'item-c': 1 },
            itemHandlings: {
              'item-c': { handlingType: 'Retirada na caixa', assemblyResponsible: '' },
            },
            useCustomerAddress: true,
            freightValue: 0,
            scheduling: { ...baseShipping.scheduling, immediatePickup: true },
          },
        ],
      },
    };
    // item-b foi removido da venda e item-c foi criado e vinculado à op-2
    const nextItems = [
      { orderItemId: 'item-a', description: 'Mesa', quantity: 1 },
      { orderItemId: 'item-c', description: 'Sofá', quantity: 1 },
    ] as Item[];

    const appointments = getAppointments(initialShipping, nextItems, false);
    expect(appointments[0].itemIds).toEqual(['item-a']);
    expect(appointments[0].itemQuantities).toEqual({ 'item-a': 1 });
    expect(appointments[0].itemHandlings).toEqual({
      'item-a': { handlingType: 'Entregue montado', assemblyResponsible: '' },
    });

    const schedulingErrors = validateShippingScheduling(
      { ...initialShipping.scheduling, appointments },
      initialShipping.deliveryMethod,
      false,
      nextItems,
    );
    expect(schedulingErrors).toEqual({});

    const op1View = getAppointmentDisplayState({
      appointment: appointments[0],
      index: 0,
      shipping: initialShipping,
      customerData: {
        fullName: 'Cliente',
        phone: '41999999999',
        fullAddress: { street: 'Rua A', number: '10', city: 'Colombo' },
      } as any,
      errors: {},
      schedulingValidationErrors: schedulingErrors,
      isNewSaleFlow: false,
      isSale: true,
      cardMachineRequired: false,
    });
    expect(op1View.hasPendingFields).toBe(false);
    expect(op1View.mobileScheduleSummary).toContain('1 item');
  });

  it('ajusta quantidades alocadas nas operações quando a quantidade do item diminui no pedido', () => {
    const appointments = [
      {
        id: 'op-1',
        deliveryMethod: 'delivery' as const,
        itemIds: ['item-a'],
        itemQuantities: { 'item-a': 2 },
        itemHandlings: { 'item-a': { handlingType: 'Na caixa', assemblyResponsible: '' } },
        scheduling: baseShipping.scheduling,
      },
      {
        id: 'op-2',
        deliveryMethod: 'pickup' as const,
        itemIds: ['item-a'],
        itemQuantities: { 'item-a': 2 },
        itemHandlings: { 'item-a': { handlingType: 'Retirada na caixa', assemblyResponsible: '' } },
        scheduling: baseShipping.scheduling,
      },
    ];
    const reducedItems = [{ orderItemId: 'item-a', description: 'Cadeira', quantity: 3 }] as Item[];
    const synced = syncAppointmentsWithItems(appointments, reducedItems);
    expect(synced.changed).toBe(true);
    expect(synced.appointments[0].itemQuantities).toEqual({ 'item-a': 2 });
    expect(synced.appointments[1].itemQuantities).toEqual({ 'item-a': 1 });

    const reducedToTwo = [{ orderItemId: 'item-a', description: 'Cadeira', quantity: 2 }] as Item[];
    const syncedTwo = syncAppointmentsWithItems(appointments, reducedToTwo);
    expect(syncedTwo.appointments[0].itemIds).toEqual(['item-a']);
    expect(syncedTwo.appointments[0].itemQuantities).toEqual({ 'item-a': 2 });
    expect(syncedTwo.appointments[1].itemIds).toEqual([]);
    expect(syncedTwo.appointments[1].itemQuantities).toEqual({});
    expect(syncedTwo.appointments[1].itemHandlings).toEqual({});
  });
});
