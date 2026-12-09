// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type Order from '@/pages/types/order.type';
import { OrderPrintDocument } from '../OrderPrintDocument';

vi.mock('../OrderHeader', () => ({ default: () => null }));
vi.mock('../OrderSubHeader', () => ({ default: () => null }));
vi.mock('../CustomerData', () => ({ default: () => null }));
vi.mock('../ItemsTable', () => ({ default: () => null }));
vi.mock('../OrderOperationalNotices', () => ({ default: () => null }));
vi.mock('../OrderPrintStyles', () => ({ default: () => null }));

afterEach(cleanup);

describe('OrderPrintDocument para informações de uma operação', () => {
  it('mostra só os pagamentos e avisos da operação escolhida e avisa da máquina para cartão', () => {
    const order = {
      id: 'order-1',
      orderNumber: 1001,
      date: '2026-12-08',
      status: 'scheduled',
      orderType: 'sale',
      seller: 'Atendente',
      customerData: {
        fullName: 'Cliente',
        phone: '41999999999',
        fullAddress: { street: 'Rua A', number: '10', city: 'Curitiba' },
      },
      items: [{
        orderItemId: 'item-1',
        description: 'Mesa',
        quantity: 1,
        unitPrice: 200,
        unitDiscount: 0,
        discountType: 'fixed',
        handlingType: 'retirada',
      }],
      itemsSummary: { itemsTotalValue: 200, itemsSubtotal: 200, totalFixedDiscount: 0, totalQuantity: 1, totalItemsCost: 0 },
      payments: [
        { id: 'payment-1', method: 'Dinheiro', amount: 50, fee: 0, feeType: 'fixed', status: 'Pendente' },
        { id: 'payment-2', method: 'Cartão de Débito', amount: 150, fee: 0, feeType: 'fixed', status: 'Pendente' },
      ],
      paymentsSummary: { totalOrderValue: 200, totalAmountPaid: 0, amountRemaining: 200, totalPaymentsFee: 0 },
      shipping: {
        deliveryMethod: 'delivery',
        value: 0,
        useCustomerAddress: true,
        scheduling: {
          date: '2026-12-08',
          time: '09:00',
          type: 'fixed',
          appointments: [
            {
              id: 'operation-1',
              deliveryMethod: 'delivery',
              itemIds: ['item-1'],
              payments: [{ id: 'payment-1', method: 'Dinheiro', amount: 50, fee: 0, feeType: 'fixed', status: 'Pendente' }],
              notices: { instructions: 'Aviso exclusivo operação um' },
              scheduling: { date: '2026-12-08', time: '09:00', type: 'fixed' },
            },
            {
              id: 'operation-2',
              deliveryMethod: 'delivery',
              itemIds: ['item-1'],
              payments: [{ id: 'payment-2', method: 'Cartão de Débito', amount: 150, fee: 0, feeType: 'fixed', status: 'Pendente' }],
              notices: { bringCardMachine: false, instructions: 'Aviso exclusivo operação dois' },
              scheduling: { date: '2026-12-09', time: '10:00', type: 'fixed' },
            },
          ],
        },
      },
      observation: 'Aviso geral da venda',
      operationContext: { appointmentId: 'operation-2', operationNumber: 2 },
    } as unknown as Order;

    render(<OrderPrintDocument order={order} isOperationInfo />);

    expect(screen.getByText('CARTÃO DE DÉBITO')).toBeTruthy();
    expect(screen.queryByText('DINHEIRO')).toBeNull();
    expect(screen.getByText('Aviso exclusivo operação dois')).toBeTruthy();
    expect(screen.queryByText('Aviso exclusivo operação um')).toBeNull();
    expect(screen.queryByText('Aviso geral da venda')).toBeNull();
    expect(screen.getByText('Levar máquina de cartão')).toBeTruthy();
  });

  it('mostra na Operação 1 pagamentos pendentes antigos sem operação e não os leva à Operação 2', () => {
    const order = {
      id: 'legacy-order-1',
      orderNumber: 1002,
      date: '2026-12-08',
      status: 'scheduled',
      orderType: 'sale',
      seller: 'Atendente',
      customerData: { fullName: 'Cliente' },
      items: [{
        orderItemId: 'item-1', description: 'Mesa', quantity: 1, unitPrice: 100,
        unitDiscount: 0, discountType: 'fixed', handlingType: 'retirada',
      }],
      payments: [{
        method: 'Pix antigo', amount: 100, fee: 0, feeType: 'fixed', status: 'Pendente',
      }],
      shipping: {
        deliveryMethod: 'pickup',
        value: 0,
        scheduling: {
          date: '2026-12-08', time: '09:00', type: 'fixed',
          appointments: [
            { id: 'operation-1', itemIds: ['item-1'], payments: [], scheduling: {} },
            { id: 'operation-2', itemIds: ['item-1'], payments: [], scheduling: {} },
          ],
        },
      },
      operationContext: { appointmentId: 'operation-1', operationNumber: 1 },
    } as unknown as Order;

    const { rerender } = render(<OrderPrintDocument order={order} isOperationInfo />);
    expect(screen.getByText('PIX ANTIGO')).toBeTruthy();

    rerender(
      <OrderPrintDocument
        order={{ ...order, operationContext: { appointmentId: 'operation-2', operationNumber: 2 } }}
        isOperationInfo
      />,
    );
    expect(screen.queryByText('PIX ANTIGO')).toBeNull();
  });
});
