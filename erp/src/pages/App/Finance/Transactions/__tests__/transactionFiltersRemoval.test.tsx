// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getTransactionPage: vi.fn(), getTransactionMonths: vi.fn(), getCategories: vi.fn() }));
vi.mock('@/pages/services/financeService', () => ({ financeService: mocks }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: true, profile: {}, user: {} }) }));

import Transactions from '../index';

beforeEach(() => {
  mocks.getTransactionMonths.mockResolvedValue([]);
  mocks.getCategories.mockResolvedValue([{ id: 'cat', name: 'Materiais', type: 'expense' }]);
  mocks.getTransactionPage.mockResolvedValue({ rows: [], total_count: 0, income_total: 0, expense_total: 0 });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('filtros da lista de movimentações', () => {
  it('mantém categoria e não oferece nem envia os dois filtros removidos', async () => {
    render(<Transactions />);
    const category = await screen.findByRole('combobox', { name: 'Filtrar movimentações por categoria' });
    expect(screen.queryByRole('combobox', { name: 'Filtrar movimentações por forma de pagamento' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Filtrar movimentações por conta ou caixa' })).toBeNull();
    await screen.findByRole('option', { name: 'Materiais' });
    fireEvent.change(category, { target: { value: 'cat' } });
    await waitFor(() => expect(mocks.getTransactionPage).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: 'cat' }), 1));
    const filters = mocks.getTransactionPage.mock.calls.at(-1)?.[0];
    expect(filters).not.toHaveProperty('paymentMethod');
    expect(filters).not.toHaveProperty('accountId');
  });
});
