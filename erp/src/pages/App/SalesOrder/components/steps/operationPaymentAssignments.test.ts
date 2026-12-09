import { describe, expect, it } from 'vitest';
import type { Payment } from '../../../../types/payments.type';
import {
  assignPaymentToOperation,
  assignUnassignedPendingPaymentsToFirstOperation,
  canAssignPaymentToOperation,
  getPaymentOperationAssignments,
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
});
