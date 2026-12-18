import { describe, expect, it } from 'vitest';
import type { Payment } from '../../../../types/payments.type';
import {
  assignPaymentToOperation,
  assignUnassignedPendingPaymentsToFirstOperation,
  canAssignPaymentToOperation,
  getPaymentOperationAssignments,
  resolvePaymentsForOperation,
} from './operationPaymentAssignments';

const pending: Payment = {
  id: 'payment-1', method: 'Pix', amount: 50, fee: 0, feeType: 'fixed', status: 'Pendente',
};

describe('vínculo de pagamentos às operações', () => {
  it('move o pagamento para uma operação e remove o vínculo anterior', () => {
    const operations = [
      { id: 'operation-1', payments: [pending] },
      { id: 'operation-2', payments: [] },
    ];

    const updated = assignPaymentToOperation(operations, pending, 'operation-2');

    expect(updated[0].payments).toEqual([]);
    expect(updated[1].payments).toEqual([pending]);
    expect(getPaymentOperationAssignments(updated)).toEqual({ 'payment-1': 'operation-2' });
  });

  it('marca vínculo duplicado como pendente de correção', () => {
    const operations = [
      { id: 'operation-1', payments: [pending] },
      { id: 'operation-2', payments: [pending] },
    ];

    expect(getPaymentOperationAssignments(operations)).toEqual({});
  });

  it('remove o vínculo quando a pessoa limpa a operação selecionada', () => {
    const operations = [{ id: 'operation-1', payments: [pending] }];

    expect(assignPaymentToOperation(operations, pending, '')[0].payments).toEqual([]);
  });

  it('permite escolher somente pagamentos pendentes', () => {
    expect(canAssignPaymentToOperation(pending)).toBe(true);
    expect(canAssignPaymentToOperation({ ...pending, status: 'Verificar' })).toBe(false);
    expect(canAssignPaymentToOperation({ ...pending, status: 'Pago' })).toBe(false);
  });

  it('vincula pagamentos pendentes antigos sem operação à Operação 1', () => {
    const updated = assignUnassignedPendingPaymentsToFirstOperation(
      [{ id: 'operation-1', payments: [] }, { id: 'operation-2', payments: [] }],
      [pending, { ...pending, id: 'paid-payment', status: 'Pago' }],
      'legacy-order-1',
    );

    expect(updated[0].payments).toEqual([pending]);
    expect(updated[1].payments).toEqual([]);
  });

  it('resolve todos os pagamentos do pedido na operação única mesmo com appointment.payments vazio', () => {
    const paid: Payment = {
      id: 'paid-1', method: 'Cartão de Crédito 10x', amount: 778, fee: 0, feeType: 'fixed', status: 'Pago',
    };

    const resolved = resolvePaymentsForOperation({
      orderPayments: [paid],
      appointments: [{ id: 'principal', payments: [] }],
      appointmentId: 'principal',
      operationIndex: 0,
      operationCount: 1,
    });

    expect(resolved.assignedPendingPayments).toEqual([]);
    expect(resolved.documentPayments).toEqual([paid]);
  });

  it('não reatribui pendente de outra operação quando a lista já veio fatiada para uma única operação', () => {
    const paid: Payment = {
      id: 'paid-1', method: 'Pix', amount: 500, fee: 0, feeType: 'fixed', status: 'Pago',
    };

    const resolved = resolvePaymentsForOperation({
      orderPayments: [paid, pending],
      appointments: [{ id: 'operation-1', payments: [] }],
      appointmentId: 'operation-1',
      operationIndex: 0,
      operationCount: 2,
    });

    expect(resolved.assignedPendingPayments).toEqual([]);
    expect(resolved.documentPayments).toEqual([paid]);
  });
});
