import { describe, expect, it } from 'vitest';
import { createOrderDomainSchema } from '../../../../../shared-utils/orders/orderDomainValidation';

const pendingPayment = {
  id: 'payment-1',
  method: 'Pix',
  amount: 100,
  fee: 0,
  feeType: 'fixed' as const,
  status: 'Pendente',
};

const makeOrder = (paymentsByOperation: Array<Array<{ id: string }>>, status = 'Pendente') => ({
  orderType: 'sale',
  status: 'scheduled',
  date: '2026-12-08',
  seller: 'Atendente',
  customerData: { fullName: 'Cliente', phone: '41999999999' },
  items: [{
    orderItemId: 'item-1',
    description: 'Mesa',
    quantity: 1,
    unitPrice: 100,
    unitDiscount: 0,
    discountType: 'fixed',
    handlingType: 'retirada',
    condition: 'novo',
  }],
  payments: [{ ...pendingPayment, status }],
  shipping: {
    deliveryMethod: 'pickup',
    value: 0,
    scheduling: {
      date: '2026-12-08',
      time: '09:00',
      type: 'fixed',
      appointments: paymentsByOperation.map((payments, index) => ({
        id: `operation-${index + 1}`,
        deliveryMethod: 'pickup',
        itemIds: ['item-1'],
        payments,
        scheduling: { date: '2026-12-08', time: '09:00', type: 'fixed' },
      })),
    },
  },
});

const hasOperationPaymentIssue = (order: ReturnType<typeof makeOrder>) => {
  const result = createOrderDomainSchema().safeParse(order);
  return !result.success && result.error.issues.some((issue) =>
    issue.path.join('.') === 'shipping.operation_payments'
  );
};

describe('validação de pagamentos vinculados às operações', () => {
  it('exige operação para pagamento pendente', () => {
    expect(hasOperationPaymentIssue(makeOrder([[], []], 'Pendente'))).toBe(true);
  });

  it('não exige operação para pagamento em verificação', () => {
    expect(hasOperationPaymentIssue(makeOrder([[], []], 'Verificar'))).toBe(false);
  });

  it('aceita o pagamento pendente quando está ligado a uma única operação', () => {
    expect(hasOperationPaymentIssue(makeOrder([[{ id: 'payment-1' }], []]))).toBe(false);
  });

  it('impede ligar o mesmo pagamento a duas operações', () => {
    expect(hasOperationPaymentIssue(makeOrder([[{ id: 'payment-1' }], [{ id: 'payment-1' }]]))).toBe(true);
  });

  it('não exige vincular pagamento já pago', () => {
    expect(hasOperationPaymentIssue(makeOrder([[], []], 'PAGO'))).toBe(false);
  });
});
