import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { adjacentFinancialMonths, currentFinancialMonth, financialMonthChoices, financialMonthKey } from '../../../../../shared-utils/financialMonths';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';
import {
  FinancialCategory,
  FinancialTransaction,
  MonthlySummary,
  TransactionFilterOptions,
  fetchFinancialCategories,
  fetchMonthlySummary,
  fetchTransactionsForMonth,
  fetchFinancialTransactionMonths,
} from '../../../services/mobileFinanceService';

interface UseFinanceHubDataProps {
  userProfile?: any;
}

export function useFinanceHubData({ userProfile }: UseFinanceHubDataProps) {
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentFinancialMonth);
  const [selectedYear, selectedMonth] = selectedMonthKey.split('-').map(Number);
  const selectedMonthRef = useRef(selectedMonthKey);
  selectedMonthRef.current = selectedMonthKey;
  const currentMonthRef = useRef(currentFinancialMonth());
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [monthsLoading, setMonthsLoading] = useState(true);
  const [monthsError, setMonthsError] = useState(false);
  const monthsRequestId = useRef(0);
  const dataRequestId = useRef(0);

  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [summary, setSummary] = useState<MonthlySummary>({ income: 0, expense: 0, balance: 0 });
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [advancedFilters, setAdvancedFilters] = useState<TransactionFilterOptions>({});
  const [showFilterModal, setShowFilterModal] = useState(false);

  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<FinancialTransaction | null>(null);
  const [actionsTransaction, setActionsTransaction] = useState<FinancialTransaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<FinancialTransaction | null>(null);

  const userName = userProfile?.full_name || userProfile?.name || 'Operador';
  const profileRoles = [
    ...(Array.isArray(userProfile?.roles) ? userProfile.roles : []),
    userProfile?.role,
  ]
    .filter(Boolean)
    .map((role) => String(role).trim().toLowerCase());
  const isAdmin = profileRoles.some((role) => ['admin', 'administrator', 'master'].includes(role));

  const loadMonths = useCallback(async () => {
    const id = ++monthsRequestId.current;
    const current = currentFinancialMonth();
    setMonthsLoading(true);
    setMonthsError(false);
    try {
      const months = await withTimeout(fetchFinancialTransactionMonths(current), 15_000, null, 'financeiro:meses');
      if (id !== monthsRequestId.current) return;
      if (!months) throw new Error('Prazo de consulta excedido.');
      const choices = financialMonthChoices(months, current);
      setAvailableMonths(choices);
      if (!choices.includes(selectedMonthRef.current) ||
          (currentMonthRef.current !== current && selectedMonthRef.current === currentMonthRef.current)) {
        setSelectedMonthKey(current);
      }
      currentMonthRef.current = current;
    } catch {
      if (id === monthsRequestId.current) setMonthsError(true);
    } finally {
      if (id === monthsRequestId.current) setMonthsLoading(false);
    }
  }, []);

  const lastMonthsLoadAtRef = useRef(0);

  useEffect(() => {
    lastMonthsLoadAtRef.current = Date.now();
    void loadMonths();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (Date.now() - lastMonthsLoadAtRef.current < 2 * 60_000) return;
      lastMonthsLoadAtRef.current = Date.now();
      void loadMonths();
    });
    return () => {
      subscription.remove();
      monthsRequestId.current += 1;
    };
  }, [loadMonths]);

  const loadData = useCallback(
    async (showLoading = true) => {
      const id = ++dataRequestId.current;
      if (showLoading) setLoadingData(true);
      else void loadMonths();
      try {
        const categoriesPromise = fetchFinancialCategories();
        const [cats, sum, list] = await Promise.all([
          categoriesPromise,
          fetchMonthlySummary(selectedYear, selectedMonth),
          fetchTransactionsForMonth(selectedYear, selectedMonth, {
            type: typeFilter,
            ...advancedFilters,
            paymentMethod: undefined,
            accountId: undefined,
          }, categoriesPromise),
        ]);
        if (id !== dataRequestId.current) return;
        setCategories(cats);
        setSummary(sum);
        setTransactions(list);
      } catch (e) {
        console.warn('Erro ao carregar dados do módulo financeiro:', e);
      } finally {
        if (id === dataRequestId.current) {
          setLoadingData(false);
          setRefreshing(false);
        }
      }
    },
    [selectedYear, selectedMonth, typeFilter, advancedFilters, loadMonths]
  );

  useEffect(() => {
    void loadData(true);
    return () => { dataRequestId.current += 1; };
  }, [loadData]);

  const handleMonthChange = (year: number, month: number) => {
    setSelectedMonthKey(financialMonthKey(year, month));
  };

  const handleRefresh = () => {
    setRefreshing(true);
    void loadData(false);
  };

  return {
    selectedYear,
    selectedMonth,
    ...adjacentFinancialMonths(availableMonths, selectedMonthKey),
    monthsLoading,
    monthsError,
    loadMonths,
    categories,
    summary,
    transactions,
    loadingData,
    refreshing,
    typeFilter,
    advancedFilters,
    showFilterModal,
    showNewModal,
    selectedTransaction,
    actionsTransaction,
    editingTransaction,
    userName,
    isAdmin,
    setTypeFilter,
    setAdvancedFilters,
    setShowFilterModal,
    setShowNewModal,
    setSelectedTransaction,
    setActionsTransaction,
    setEditingTransaction,
    handleMonthChange,
    handleRefresh,
    loadData,
  };
}
