// @vitest-environment happy-dom
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Payment } from '../../../types/payments.type';
import { calcPaymentTotalValue } from '../../../utils/sales/calculations';
import Body from './Body';

afterEach(cleanup);

function PaymentsHarness({ initial, mobile = true }: { initial?: Partial<Payment>; mobile?: boolean }) {
  const [payments, setPayments] = useState<Payment[]>([
    { method: 'Pix', amount: 100, fee: 0, feeType: 'fixed', status: 'Pendente', ...initial },
  ]);
  const payment = payments[0];
  return (
    <>
      {React.createElement(mobile ? 'div' : 'table', {},
        <Body
          payments={payments}
          setPayments={setPayments}
          summary={{
            totalPaymentsFee: calcPaymentTotalValue(payment) - payment.amount,
            totalOrderValue: calcPaymentTotalValue(payment),
            totalAmountPaid: 0,
            amountRemaining: calcPaymentTotalValue(payment),
          }}
          errors={{}}
          isMobile={mobile}
        />
      )}
      <output data-testid="payment">{JSON.stringify(payment)}</output>
      <output data-testid="total">{calcPaymentTotalValue(payment).toFixed(2)}</output>
    </>
  );
}

const paymentState = () => JSON.parse(screen.getByTestId('payment').textContent || '{}');

async function selectMethod(currentName: RegExp, nextName: RegExp) {
  fireEvent.click(screen.getByRole('button', { name: currentName }));
  fireEvent.click(await screen.findByRole('button', { name: nextName }));
}

describe('cartão Senff nos pagamentos da venda', () => {
  it.each([
    [1, 2.3], [2, 4], [3, 5.1], [4, 6.3], [5, 7.5],
    [6, 8.7], [7, 9.5], [8, 10.7], [9, 11.9], [10, 13.1],
  ])('preenche a taxa de %sx com %s%% e calcula o total', async (installments, rate) => {
    render(<PaymentsHarness />);
    await selectMethod(/^Pix$/, new RegExp(`^Senff - Cartão de Crédito ${installments}x`));

    expect(paymentState()).toMatchObject({
      method: `Senff - Cartão de Crédito ${installments}x`,
      installments,
      fee: rate,
      feeType: 'percentage',
    });
    expect(screen.getByTestId('total').textContent).toBe((100 * (1 + rate / 100)).toFixed(2));
    expect(screen.getByRole('button', {
      name: new RegExp(`^Senff - Cartão de Crédito ${installments}x`),
    }).textContent).toContain(
      ((100 * (1 + rate / 100)) / installments).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  });

  it('atualiza a taxa ao trocar parcelas e limpa a taxa automática ao sair do Senff', async () => {
    render(<PaymentsHarness />);
    await selectMethod(/^Pix$/, /^Senff - Cartão de Crédito 3x/);
    await selectMethod(/^Senff - Cartão de Crédito 3x/, /^Senff - Cartão de Crédito 10x/);
    expect(paymentState()).toMatchObject({ installments: 10, fee: 13.1, feeType: 'percentage' });

    await selectMethod(/^Senff - Cartão de Crédito 10x/, /^Pix$/);
    expect(paymentState()).toMatchObject({ method: 'Pix', installments: 1, fee: 0, feeType: 'fixed' });
  });

  it('mostra no desktop a parcela calculada com a taxa', async () => {
    render(<PaymentsHarness mobile={false} />);
    await selectMethod(/^Pix$/, /^Senff - Cartão de Crédito 3x/);
    expect(paymentState()).toMatchObject({ installments: 3, fee: 5.1, feeType: 'percentage' });
    expect(screen.getByRole('button', { name: /^Senff - Cartão de Crédito 3x/ }).textContent)
      .toContain('35,03');
  });

  it('mantém a taxa alterada manualmente quando sai do Senff', async () => {
    render(<PaymentsHarness />);
    await selectMethod(/^Pix$/, /^Senff - Cartão de Crédito 3x/);
    const feeInput = screen.getByText('Taxa %').parentElement?.querySelector('input');
    expect(feeInput).toBeTruthy();
    fireEvent.change(feeInput!, { target: { value: '6,22' } });
    fireEvent.blur(feeInput!);
    expect(paymentState()).toMatchObject({ fee: 6.22, feeType: 'percentage' });

    await selectMethod(/^Senff - Cartão de Crédito 3x/, /^Pix$/);
    expect(paymentState()).toMatchObject({ method: 'Pix', fee: 6.22, feeType: 'percentage' });
  });

  it('preserva taxa existente ao carregar uma venda e ao trocar métodos comuns', async () => {
    render(<PaymentsHarness initial={{ method: 'Cartão de Crédito 2x', fee: 8, feeType: 'percentage' }} />);
    expect(paymentState()).toMatchObject({ fee: 8, feeType: 'percentage' });
    await selectMethod(/^Cartão de Crédito 2x/, /^Cartão de Crédito 3x/);
    expect(paymentState()).toMatchObject({ installments: 3, fee: 8, feeType: 'percentage' });
  });
});
