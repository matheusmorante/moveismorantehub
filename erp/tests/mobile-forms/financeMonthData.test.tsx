import React from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ months: vi.fn(), categories: vi.fn(), summary: vi.fn(), transactions: vi.fn() }));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: vi.fn() }) } }));
vi.mock('../../../mobile/src/services/mobileFinanceService', () => ({
  fetchFinancialTransactionMonths: mocks.months,
  fetchFinancialCategories: mocks.categories,
  fetchMonthlySummary: mocks.summary,
  fetchTransactionsForMonth: mocks.transactions,
}));

import { useFinanceHubData } from '../../../mobile/src/features/finance/hooks/useFinanceHubData';
import { financialMonthKey } from '../../../shared-utils/financialMonths';

beforeEach(() => {
  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  mocks.months.mockResolvedValue([`${financialMonthKey(previous.getFullYear(), previous.getMonth() + 1)}-01`]);
  mocks.categories.mockResolvedValue([]);
  mocks.summary.mockResolvedValue({ income: 0, expense: 0, balance: 0 });
  mocks.transactions.mockResolvedValue([]);
});
afterEach(cleanup);

describe('dados mensais do financeiro no aplicativo', () => {
  it('inicia no mês atual e solicita o mês escolhido', async () => {
    const now = new Date();
    const previous = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const { result } = renderHook(() => useFinanceHubData({}));
    await waitFor(() => expect(result.current.previous).toBe(financialMonthKey(previous.getFullYear(), previous.getMonth() + 1)));
    expect(result.current.selectedYear).toBe(now.getFullYear());
    expect(result.current.selectedMonth).toBe(now.getMonth() + 1);
    expect(result.current.next).toBeNull();
    act(() => result.current.handleMonthChange(previous.getFullYear(), previous.getMonth() + 1));
    await waitFor(() => expect(mocks.transactions).toHaveBeenLastCalledWith(previous.getFullYear(), previous.getMonth() + 1, expect.anything(), expect.anything()));
    expect(result.current.next).toBe(financialMonthKey(now.getFullYear(), now.getMonth() + 1));
  });
});
