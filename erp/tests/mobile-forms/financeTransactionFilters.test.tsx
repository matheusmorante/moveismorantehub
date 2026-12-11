import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const services = vi.hoisted(() => ({ months: vi.fn(), categories: vi.fn(), summary: vi.fn(), transactions: vi.fn() }));

vi.mock('react-native', () => ({
  View: 'div', Text: ({ children }: any) => <span>{children}</span>, ScrollView: ({ children }: any) => <div>{children}</div>,
  Modal: ({ visible, children }: any) => visible ? <div>{children}</div> : null,
  TouchableOpacity: ({ children, onPress }: any) => <button onClick={onPress}>{children}</button>,
  StyleSheet: { create: (styles: unknown) => styles }, Alert: { alert: vi.fn() },
  AppState: { addEventListener: () => ({ remove: vi.fn() }) },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
vi.mock('lucide-react-native', () => ({ X: () => null }));
vi.mock('../../../mobile/src/components/shared/FormTextInput', () => ({
  FormTextInput: ({ value, onChangeText, placeholder }: any) => <input value={value} placeholder={placeholder} onChange={(event) => onChangeText(event.target.value)} />,
}));
vi.mock('../../../mobile/src/services/mobileFinanceService', () => ({
  fetchFinancialTransactionMonths: services.months,
  fetchFinancialCategories: services.categories,
  fetchMonthlySummary: services.summary,
  fetchTransactionsForMonth: services.transactions,
}));

import { TransactionFilterModal } from '../../../mobile/src/features/finance/components/modals/TransactionFilterModal';
import { useFinanceHubData } from '../../../mobile/src/features/finance/hooks/useFinanceHubData';

beforeEach(() => {
  services.months.mockResolvedValue([]);
  services.categories.mockResolvedValue([]);
  services.summary.mockResolvedValue({ income: 0, expense: 0, balance: 0 });
  services.transactions.mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('filtros de movimentações no aplicativo', () => {
  it('mantém categoria e busca e limpa os filtros removidos que estavam ativos', async () => {
    const onApplyFilters = vi.fn();
    render(<TransactionFilterModal visible onClose={vi.fn()} categories={[{ id: 'cat', name: 'Materiais', type: 'expense' }]} currentFilters={{ categoryId: 'cat', searchQuery: 'mesa', paymentMethod: 'PIX', accountId: 'Caixa Geral', createdBy: 'operador' }} onApplyFilters={onApplyFilters} />);
    expect(screen.getByText('Categoria')).toBeTruthy();
    expect(screen.getByDisplayValue('mesa')).toBeTruthy();
    expect(screen.queryByText('Forma de Pagamento')).toBeNull();
    expect(screen.queryByText('Conta / Caixa')).toBeNull();
    fireEvent.click(screen.getByText('Aplicar Filtros'));
    await waitFor(() => expect(onApplyFilters).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'cat', searchQuery: 'mesa', createdBy: 'operador', paymentMethod: undefined, accountId: undefined })));
  });

  it('não envia filtros antigos de pagamento ou conta ao consultar a lista', async () => {
    const { result } = renderHook(() => useFinanceHubData({}));
    await waitFor(() => expect(services.transactions).toHaveBeenCalled());
    act(() => result.current.setAdvancedFilters({ categoryId: 'cat', searchQuery: 'mesa', paymentMethod: 'PIX', accountId: 'Caixa Geral' }));
    await waitFor(() => expect(services.transactions).toHaveBeenLastCalledWith(
      expect.any(Number), expect.any(Number),
      expect.objectContaining({ categoryId: 'cat', searchQuery: 'mesa', paymentMethod: undefined, accountId: undefined }),
      expect.anything(),
    ));
  });
});
