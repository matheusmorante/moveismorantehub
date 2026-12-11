// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getTransactionPage: vi.fn(),
  getTransactionMonths: vi.fn(),
  getCategories: vi.fn(),
  createTransaction: vi.fn(),
}));

vi.mock('@/pages/services/financeService', () => ({
  financeService: {
    getTransactionPage: mocks.getTransactionPage,
    getTransactionMonths: mocks.getTransactionMonths,
    getCategories: mocks.getCategories,
    createTransaction: mocks.createTransaction,
  },
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, profile: { full_name: 'Operador' }, user: { email: 'operador@example.com' } }),
}));

import Transactions from '../index';
import { currentFinancialMonth, financialMonthKey, financialMonthLabel, financialMonthRange } from '../../../../../../../shared-utils/financialMonths';

describe('Transactions list', () => {
  afterEach(cleanup);
  beforeEach(() => {
    mocks.getTransactionPage.mockReset();
    mocks.getTransactionMonths.mockReset().mockResolvedValue([]);
    mocks.getCategories.mockReset().mockResolvedValue([]);
    mocks.createTransaction.mockReset();
  });

  it('filtra a página pelo mês e navega apenas entre meses com movimentações', async () => {
    const now = new Date();
    const current = currentFinancialMonth(now);
    const earlierDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const futureDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const earlier = financialMonthKey(earlierDate.getFullYear(), earlierDate.getMonth() + 1);
    const previous = financialMonthKey(previousDate.getFullYear(), previousDate.getMonth() + 1);
    const future = financialMonthKey(futureDate.getFullYear(), futureDate.getMonth() + 1);
    mocks.getTransactionMonths.mockResolvedValue([`${earlier}-01`, `${previous}-01`, `${future}-01`]);
    mocks.getTransactionPage.mockResolvedValue({ rows: [], total_count: 31, income_total: 0, expense_total: 0 });
    render(<Transactions />);

    await screen.findByRole('button', { name: financialMonthLabel(previous) });
    expect(screen.getByLabelText(financialMonthLabel(current)).getAttribute('aria-current')).toBe('date');
    expect((screen.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: financialMonthLabel(future) })).toBeNull();
    expect(mocks.getTransactionPage).toHaveBeenCalledWith(expect.objectContaining(financialMonthRange(current)), 1);

    fireEvent.click(screen.getByRole('button', { name: 'Página 2' }));
    await waitFor(() => expect(mocks.getTransactionPage).toHaveBeenLastCalledWith(expect.objectContaining(financialMonthRange(current)), 2));
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(mocks.getTransactionPage).toHaveBeenLastCalledWith(expect.objectContaining(financialMonthRange(previous)), 1));
    expect(screen.getByRole('button', { name: financialMonthLabel(earlier) })).toBeTruthy();
    expect(screen.getByRole('button', { name: financialMonthLabel(current) })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: financialMonthLabel(earlier) }));
    await waitFor(() => expect(mocks.getTransactionPage).toHaveBeenLastCalledWith(expect.objectContaining(financialMonthRange(earlier)), 1));
    expect((screen.getByRole('button', { name: 'Mês anterior' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(mocks.getTransactionPage).toHaveBeenLastCalledWith(expect.objectContaining(financialMonthRange(previous)), 1));
  });

  it('permite tentar novamente quando a lista de meses falha', async () => {
    mocks.getTransactionMonths.mockRejectedValueOnce(new Error('sem conexão')).mockResolvedValueOnce([]);
    mocks.getTransactionPage.mockResolvedValue({ rows: [], total_count: 0, income_total: 0, expense_total: 0 });
    render(<Transactions />);
    expect(await screen.findByText(/Não foi possível carregar os meses/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(screen.queryByText(/Não foi possível carregar os meses/)).toBeNull());
    expect(mocks.getTransactionMonths).toHaveBeenCalledTimes(2);
  });

  it('shows a retryable error instead of reporting an empty transaction history', async () => {
    mocks.getTransactionPage
      .mockRejectedValueOnce(new Error('falha de conexão'))
      .mockResolvedValueOnce({ rows: [], total_count: 0, income_total: 0, expense_total: 0 });
    render(<Transactions />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Não foi possível carregar as movimentações.'
    );
    expect(screen.queryByText('Nenhuma movimentação no período.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Nenhuma movimentação encontrada com esses filtros.')).not.toBeNull();
    expect(mocks.getTransactionPage).toHaveBeenCalledTimes(2);
  });
});
