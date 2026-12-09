// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PaymentsTable from './Index';
import type { Payment } from '../../../types/payments.type';

afterEach(cleanup);

const makePayment = (status: string, id = 'payment-1'): Payment => ({
  id, method: 'Pix', amount: 50, fee: 0, feeType: 'fixed', status,
});

const summary = {
  totalPaymentsFee: 0,
  totalOrderValue: 50,
  totalAmountPaid: 0,
  amountRemaining: 50,
};

describe('seleção da operação na tabela de pagamentos da venda', () => {
  it('permite escolher operação para pagamento pendente', () => {
    const payment = makePayment('Pendente');
    const onOperationChange = vi.fn();

    render(
      <PaymentsTable
        payments={[payment]}
        setPayments={vi.fn()}
        summary={summary}
        errors={{}}
        operationOptions={[
          { id: 'operation-1', label: 'Operação 1 · Entrega' },
          { id: 'operation-2', label: 'Operação 2 · Retirada' },
        ]}
        onOperationChange={onOperationChange}
      />,
    );

    const select = screen.getByRole('combobox', { name: 'Operação do pagamento 1' });
    expect(select).toBeTruthy();
    expect(select.closest('div')?.parentElement?.querySelector('.text-red-500')?.textContent).toBe('*');
    expect(screen.getByRole('option', { name: 'Selecionar operação...' }).hasAttribute('disabled')).toBe(true);
    fireEvent.change(select, { target: { value: 'operation-2' } });
    expect(onOperationChange).toHaveBeenCalledWith(payment, 'operation-2');
  });

  it('não mostra campo de operação quando o pagamento já foi pago', () => {
    render(
      <PaymentsTable
        payments={[makePayment('Pago')]}
        setPayments={vi.fn()}
        summary={summary}
        errors={{}}
        operationOptions={[{ id: 'operation-1', label: 'Operação 1 · Entrega' }]}
      />,
    );

    expect(screen.queryByText('Pago', { selector: 'span' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Operação do pagamento 1' })).toBeNull();
    expect(screen.queryByText('Operação', { selector: 'th' })).toBeNull();
  });

  it('não mostra campo de operação para pagamento em verificação', () => {
    render(
      <PaymentsTable
        payments={[makePayment('Verificar')]}
        setPayments={vi.fn()}
        summary={summary}
        errors={{}}
        operationOptions={[{ id: 'operation-1', label: 'Operação 1 · Entrega' }]}
      />,
    );

    expect(screen.queryByRole('combobox', { name: 'Operação do pagamento 1' })).toBeNull();
    expect(screen.queryByText('Não se aplica')).toBeNull();
    expect(screen.queryByText('Operação', { selector: 'th' })).toBeNull();
  });
});
