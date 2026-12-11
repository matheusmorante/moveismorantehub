import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { Plus } from 'lucide-react-native';
import { MonthCarouselSelector } from './MonthCarouselSelector';
import { MonthSummaryCard } from './MonthSummaryCard';
import { TransactionFilterBar } from './TransactionFilterBar';
import { TransactionListGrouped } from './TransactionListGrouped';
import {
  FinancialCategory,
  FinancialTransaction,
  MonthlySummary,
  TransactionFilterOptions,
} from '../../../../services/mobileFinanceService';

interface Props {
  selectedYear: number;
  selectedMonth: number;
  previousMonth: string | null;
  nextMonth: string | null;
  monthsLoading: boolean;
  monthsError: boolean;
  onRetryMonths: () => void;
  summary: MonthlySummary;
  transactions: FinancialTransaction[];
  loadingData: boolean;
  refreshing: boolean;
  typeFilter: 'all' | 'income' | 'expense';
  advancedFilters: TransactionFilterOptions;
  isDarkMode?: boolean;
  onMonthChange: (year: number, month: number) => void;
  onRefresh: () => void;
  onSelectTypeFilter: (type: 'all' | 'income' | 'expense') => void;
  onOpenFilterModal: () => void;
  onSelectTransaction: (tx: FinancialTransaction) => void;
  onOpenTransactionMenu: (tx: FinancialTransaction) => void;
  onOpenNewModal: () => void;
}

export const TransactionsTabContent: React.FC<Props> = ({
  selectedYear,
  selectedMonth,
  previousMonth,
  nextMonth,
  monthsLoading,
  monthsError,
  onRetryMonths,
  summary,
  transactions,
  loadingData,
  refreshing,
  typeFilter,
  advancedFilters,
  isDarkMode,
  onMonthChange,
  onRefresh,
  onSelectTypeFilter,
  onOpenFilterModal,
  onSelectTransaction,
  onOpenTransactionMenu,
  onOpenNewModal,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.title, isDarkMode && styles.titleDark]}>Movimentações</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.newButton} onPress={onOpenNewModal} activeOpacity={0.85}>
          <Plus size={16} color="#ffffff" />
          <Text style={styles.newButtonText}>Novo Lançamento</Text>
        </TouchableOpacity>
      </View>
      {/* Seletor de Mês Horizontal */}
      <MonthCarouselSelector
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        previousMonth={previousMonth}
        nextMonth={nextMonth}
        loading={monthsLoading}
        error={monthsError}
        onRetry={onRetryMonths}
        onMonthChange={onMonthChange}
        isDarkMode={isDarkMode}
      />

      <ScrollView
        style={styles.scrollArea}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Resumo do Mês */}
        <MonthSummaryCard
          income={summary.income}
          expense={summary.expense}
          balance={summary.balance}
          isDarkMode={isDarkMode}
        />

        {/* Barra de Filtros */}
        <TransactionFilterBar
          activeTypeFilter={typeFilter}
          onSelectTypeFilter={onSelectTypeFilter}
          onOpenAdvancedFilters={onOpenFilterModal}
          hasActiveAdvancedFilters={Boolean(
            advancedFilters.categoryId || advancedFilters.searchQuery
          )}
          isDarkMode={isDarkMode}
        />

        {/* Lista de Transações Agrupadas por Data */}
        {loadingData ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color="#3b82f6" size="large" />
          </View>
        ) : (
          <TransactionListGrouped
            transactions={transactions}
            onSelectTransaction={onSelectTransaction}
            onOpenTransactionMenu={onOpenTransactionMenu}
            isDarkMode={isDarkMode}
          />
        )}
      </ScrollView>

    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  loadingBox: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 8,
  },
  title: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  titleDark: { color: '#f8fafc' },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
    gap: 6,
  },
  newButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
