// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type Order from '@/pages/types/order.type';
import { createOrderForOperation, getOrderOperations } from '@/pages/App/SalesOrder/OrderActions/operationActionScope';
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

  it('mostra os pagamentos pagos em venda de operação única mesmo quando appointment.payments está vazio', () => {
    const order = {
      id: 'paid-single-op',
      orderNumber: 14375,
      date: '2026-12-17',
      status: 'scheduled',
      orderType: 'sale',
      seller: 'Atendente',
      customerData: {
        fullName: 'Cliente Pago',
        phone: '41999999999',
        fullAddress: { street: 'Rua A', number: '10', city: 'Curitiba' },
      },
      items: [{
        orderItemId: 'item-1',
        description: 'Cômoda',
        quantity: 1,
        unitPrice: 778,
        unitDiscount: 0,
        discountType: 'fixed',
        handlingType: 'Na caixa > Montagem no deposito > Entregue montado',
      }],
      itemsSummary: { itemsTotalValue: 778, itemsSubtotal: 778, totalFixedDiscount: 0, totalQuantity: 1, totalItemsCost: 0 },
      payments: [
        { id: 'pay-1', method: 'Cartão de Crédito 10x', amount: 778, fee: 0, feeType: 'fixed', status: 'Pago' },
      ],
      paymentsSummary: { totalOrderValue: 778, totalAmountPaid: 778, amountRemaining: 0, totalPaymentsFee: 0 },
      shipping: {
        deliveryMethod: 'delivery',
        value: 0,
        useCustomerAddress: true,
        scheduling: {
          date: '2026-12-17',
          time: '13:00 às 18:00',
          type: 'range',
          appointments: [
            {
              id: 'principal',
              deliveryMethod: 'delivery',
              itemIds: ['item-1'],
              payments: [],
              notices: { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: false },
              scheduling: { date: '2026-12-17', time: '13:00 às 18:00', type: 'range' },
            },
          ],
        },
      },
    } as unknown as Order;

    const [operation] = getOrderOperations(order);
    const operationOrder = createOrderForOperation(order, operation, 1);

    render(<OrderPrintDocument order={operationOrder} isOperationInfo />);

    expect(screen.getByText('PAGAMENTOS')).toBeTruthy();
    expect(screen.getByText('CARTÃO DE CRÉDITO 10X')).toBeTruthy();
    expect(screen.getByText('Pago')).toBeTruthy();
    expect(screen.queryByText('Receber pagamento')).toBeNull();
  });

  it('mostra tanto os pagamentos pagos quanto os pendentes em venda de operação única mista', () => {
    const order = {
      id: 'mixed-single-op',
      orderNumber: 14096,
      date: '2026-12-17',
      status: 'fulfilled',
      orderType: 'sale',
      seller: 'Atendente',
      customerData: { fullName: 'Cliente Misto' },
      items: [{
        orderItemId: 'item-1',
        description: 'Mesa',
        quantity: 1,
        unitPrice: 115,
        unitDiscount: 0,
        discountType: 'fixed',
      }],
      payments: [
        { id: 'pay-paid', method: 'Dinheiro', amount: 100, fee: 0, feeType: 'fixed', status: 'Pago' },
        { id: 'pay-pending', method: 'Pix', amount: 15, fee: 0, feeType: 'fixed', status: 'Pendente' },
      ],
      shipping: {
        deliveryMethod: 'delivery',
        value: 0,
        useCustomerAddress: true,
        scheduling: {
          date: '2026-12-17',
          time: '13:00',
          type: 'fixed',
          appointments: [
            {
              id: 'principal',
              deliveryMethod: 'delivery',
              itemIds: ['item-1'],
              payments: [{ id: 'pay-pending', method: 'Pix', amount: 15, fee: 0, feeType: 'fixed', status: 'Pendente' }],
              scheduling: { date: '2026-12-17', time: '13:00', type: 'fixed' },
            },
          ],
        },
      },
    } as unknown as Order;

    const [operation] = getOrderOperations(order);
    const operationOrder = createOrderForOperation(order, operation, 1);

    render(<OrderPrintDocument order={operationOrder} isOperationInfo />);

    expect(screen.getByText('DINHEIRO')).toBeTruthy();
    expect(screen.getByText('PIX')).toBeTruthy();
    expect(screen.getByText('Receber pagamento')).toBeTruthy();
  });

  it('mantém pagamentos pagos visíveis e isola pendentes legados quando impresso via createOrderForOperation em venda com 2 operações', () => {
    const order = {
      id: 'multi-op-create',
      orderNumber: 14204,
      date: '2026-12-17',
      status: 'scheduled',
      orderType: 'sale',
      seller: 'Atendente',
      customerData: { fullName: 'Cliente Multi' },
      items: [
        { orderItemId: 'item-1', description: 'Guarda Roupa', quantity: 1, unitPrice: 1259, unitDiscount: 0, discountType: 'fixed' },
        { orderItemId: 'item-2', description: 'Cadeira', quantity: 2, unitPrice: 99, unitDiscount: 0, discountType: 'fixed' },
      ],
      payments: [
        { id: 'pay-paid', method: 'Cartão de Débito', amount: 1259, fee: 0, feeType: 'fixed', status: 'Pago' },
        { method: 'Pix pendente legado', amount: 198, fee: 0, feeType: 'fixed', status: 'Pendente' },
      ],
      shipping: {
        deliveryMethod: 'delivery',
        value: 0,
        useCustomerAddress: true,
        scheduling: {
          date: '2026-12-18',
          time: '09:00',
          type: 'fixed',
          appointments: [
            { id: 'op-1', deliveryMethod: 'delivery', itemIds: ['item-1'], scheduling: { date: '2026-12-18', time: '09:00', type: 'fixed' } },
            { id: 'op-2', deliveryMethod: 'pickup', itemIds: ['item-2'], payments: [], scheduling: { immediatePickup: true } },
          ],
        },
      },
    } as unknown as Order;

    const operations = getOrderOperations(order);
    const op1Order = createOrderForOperation(order, operations[0], operations.length);
    const op2Order = createOrderForOperation(order, operations[1], operations.length);

    const { rerender } = render(<OrderPrintDocument order={op1Order} isOperationInfo />);
    expect(screen.getByText('CARTÃO DE DÉBITO')).toBeTruthy();
    expect(screen.getByText('PIX PENDENTE LEGADO')).toBeTruthy();

    rerender(<OrderPrintDocument order={op2Order} isOperationInfo />);
    expect(screen.getByText('CARTÃO DE DÉBITO')).toBeTruthy();
    expect(screen.queryByText('PIX PENDENTE LEGADO')).toBeNull();
  });
});
