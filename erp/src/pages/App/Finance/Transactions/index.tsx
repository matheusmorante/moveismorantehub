import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import { financeService } from '@/pages/services/financeService';
import { FinancialTransaction, FinancialCategory } from '../../../types/finance.type';
import { useZodForm } from '@/hooks/useZodForm';
import { financialToday } from '../../../../../../shared-utils/financialFormSchemas';
import { z } from 'zod';
import { useFinancialOperation } from '../useFinancialOperation';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { useAuth } from '@/context/AuthContext';
import { TransactionDetailsModal } from './TransactionDetailsModal';
import { TransactionSummaryCards } from './TransactionSummaryCards';
import { TransactionsTable } from './TransactionsTable';
import { TransactionFormModal } from './TransactionFormModal';
import { TransactionMonthSelector } from './TransactionMonthSelector';
import { adjacentFinancialMonths, currentFinancialMonth, financialMonthChoices, financialMonthRange } from '../../../../../../shared-utils/financialMonths';
import {
  createInitialTransactionFormData,
  directTransactionFormSchema,
  formatCurrency,
  formatToBRDate,
  isProLabore,
  requiresCollaborator,
  requiresVehicle,
  type TransactionFormData,
} from './transactionFormModel';

export default function Transactions() {
  const { isAdmin, profile, user } = useAuth();
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [incomeTotal, setIncomeTotal] = useState(0);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestId = useRef(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedMonth, setSelectedMonth] = useState(currentFinancialMonth);
  const selectedMonthRef = useRef(selectedMonth);
  selectedMonthRef.current = selectedMonth;
  const currentMonthRef = useRef(currentFinancialMonth());
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [monthsLoading, setMonthsLoading] = useState(true);
  const [monthsError, setMonthsError] = useState(false);
  const monthsRequestId = useRef(0);

  // Cadastro, edição e detalhe de movimentação
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<FinancialTransaction | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<FinancialTransaction | null>(null);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const categoriesRef = useRef<FinancialCategory[]>(categories);
  categoriesRef.current = categories;
  const [collaborators, setCollaborators] = useState<{ id: string; name: string }[]>([]);
  const [collaboratorsLoading, setCollaboratorsLoading] = useState(false);
  const operation = useFinancialOperation();
  const saving = operation.busy;
  const closeModal = () => { if (!operation.isBusy()) setIsModalOpen(false); };
  const [formData, setFormData] = useState<TransactionFormData>(createInitialTransactionFormData);
  const form = useZodForm(directTransactionFormSchema, formData);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const selectedCategory = categories.find((category) => category.id === formData.category_id);
  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );
  const getCategoryParentName = (categoryId?: string | null) => {
    const parentId = categoryId ? categoriesById.get(categoryId)?.parent_id : null;
    return parentId ? categoriesById.get(parentId)?.name : undefined;
  };
  const needsCollaborator = formData.type === 'expense' && requiresCollaborator(selectedCategory?.name);
  const needsVehicle = formData.type === 'expense' && requiresVehicle(selectedCategory?.name);

  useEffect(() => {
    if (!isModalOpen || !needsCollaborator || collaborators.length > 0) return;
    let current = true;
    setCollaboratorsLoading(true);
    void financeService.getCollaborators().then(setCollaborators).catch(() => setCollaborators([])).finally(() => {
      if (current) setCollaboratorsLoading(false);
    });
    return () => { current = false; };
  }, [isModalOpen, needsCollaborator, collaborators.length]);

  useEffect(() => {
    let current = true;
    void financeService.getCategories().then((data) => {
      if (current) setCategories(data);
    }).catch(() => {
      if (current) setLoadError('Não foi possível carregar as categorias. Tente novamente.');
    });
    return () => { current = false; };
  }, []);

  const fetchMonths = useCallback(async () => {
    const id = ++monthsRequestId.current;
    const current = currentFinancialMonth();
    setMonthsLoading(true);
    setMonthsError(false);
    try {
      const months = await withTimeout(financeService.getTransactionMonths(current), 15_000, null, 'financeiro:meses');
      if (id !== monthsRequestId.current) return;
      if (!months) throw new Error('Prazo de consulta excedido.');
      const choices = financialMonthChoices(months, current);
      setAvailableMonths(choices);
      if (!choices.includes(selectedMonthRef.current) ||
          (currentMonthRef.current !== current && selectedMonthRef.current === currentMonthRef.current)) {
        setSelectedMonth(current);
        setPage(1);
      }
      currentMonthRef.current = current;
    } catch {
      if (id === monthsRequestId.current) setMonthsError(true);
    } finally {
      if (id === monthsRequestId.current) setMonthsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMonths();
    const refresh = () => { void fetchMonths(); };
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      monthsRequestId.current += 1;
    };
  }, [fetchMonths]);

  const { previous, next } = adjacentFinancialMonths(availableMonths, selectedMonth);
  const changeMonth = (month: string) => { setSelectedMonth(month); setPage(1); };

  const fetchTransactions = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await withTimeout(financeService.getTransactionPage({
        ...financialMonthRange(selectedMonth),
        type: typeFilter,
        categoryId: categoryFilter,
        search: debouncedSearch,
      }, page), 15_000, null, 'financeiro:movimentacoes');
      if (currentRequestId !== requestId.current) return;
      if (!result) throw new Error('Prazo de consulta excedido.');
      const categoryNames = new Map(categoriesRef.current.map((category) => [category.id, category.name]));
      setTransactions(result.rows.map((transaction) => ({
        ...transaction,
        category_name: transaction.category_name || categoryNames.get(transaction.category_id || '') || null,
      })));
      setTotalCount(result.total_count);
      setIncomeTotal(result.income_total);
      setExpenseTotal(result.expense_total);
    } catch {
      if (currentRequestId === requestId.current) {
        setLoadError('Não foi possível carregar as movimentações. Tente novamente.');
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [categoryFilter, debouncedSearch, page, typeFilter, selectedMonth]);

  useEffect(() => {
    void fetchTransactions();
    return () => {
      requestId.current += 1;
    };
  }, [fetchTransactions]);

  const handleSaveTransaction = async (data: z.output<typeof directTransactionFormSchema>) => {
    if (!operation.current()) return;
    const category = categories.find((item) => item.id === data.category_id);
    const editableFields = {
      type: data.type,
      amount: data.amount,
      date: data.date,
      description: data.description,
      payment_method: data.payment_method,
      category_id: data.category_id,
      category_name: category?.name || data.category_name,
      result_nature: category?.result_nature,
      purpose: data.type === 'expense' ? data.purpose : null,
      vehicle_id: needsVehicle ? data.vehicle_id || null : null,
      collaborator_id: needsCollaborator ? data.collaborator_id || null : null,
      collaborator_name: needsCollaborator ? data.collaborator_name || null : null,
    };
    await operation.wait(editingTransaction
      ? financeService.updateTransaction(editingTransaction.id, editableFields)
      : financeService.createTransactionId({
        ...data,
        ...editableFields,
        account_id: data.account_id || 'Caixa Geral',
        origin: 'MANUAL',
        created_by: profile?.full_name || user?.email || 'Operador',
        status: 'ACTIVE',
      }));
    if (!operation.current()) return;
    toast.success(editingTransaction ? 'Movimentação atualizada!' : 'Movimentação registrada!');
    setIsModalOpen(false);
    setEditingTransaction(null);
    setFormData(createInitialTransactionFormData());
    void fetchTransactions();
    void fetchMonths();
  };

  const availableCategories = categories.filter((category) =>
    category.type === formData.type && (
      formData.type !== 'expense' || (formData.purpose === 'PERSONAL_PARTNER'
        ? isProLabore(category.name)
        : !isProLabore(category.name))
    )
  );

  const openNewTransaction = () => {
    setEditingTransaction(null);
    setFormData(createInitialTransactionFormData());
    setIsModalOpen(true);
  };

  const openEditTransaction = (transaction: FinancialTransaction) => {
    setEditingTransaction(transaction);
    setFormData({
      type: transaction.type,
      amount: Number(transaction.amount) || 0,
      date: transaction.date || financialToday(),
      description: transaction.description || '',
      payment_method: transaction.payment_method || '',
      category_id: transaction.category_id || '',
      category_name: transaction.category_name || categories.find((category) => category.id === transaction.category_id)?.name || '',
      purpose: transaction.purpose === 'PERSONAL_PARTNER' ? 'PERSONAL_PARTNER' : 'BUSINESS',
      vehicle_id: transaction.vehicle_id || '',
      collaborator_id: transaction.collaborator_id || '',
      collaborator_name: transaction.collaborator_name || '',
      account_id: transaction.account_id || 'Caixa Geral',
      origin: transaction.origin || 'MANUAL',
      notes: transaction.notes || '',
    });
    setSelectedTransaction(null);
    setIsModalOpen(true);
  };

  const runTransactionAction = async (action: 'delete' | 'reverse', transaction: FinancialTransaction) => {
    const accepted = window.confirm(action === 'delete'
      ? `Excluir definitivamente a movimentação “${transaction.description}”?`
      : `Estornar a movimentação “${transaction.description}”?`);
    if (!accepted) return;
    await operation.run(async () => {
      await operation.wait(action === 'delete'
        ? financeService.deleteTransaction(transaction.id)
        : financeService.reverseTransaction(transaction.id));
      if (!operation.current()) return;
      toast.success(action === 'delete' ? 'Movimentação excluída.' : 'Movimentação estornada.');
      setSelectedTransaction(null);
      await fetchTransactions();
      void fetchMonths();
    });
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      {!isModalOpen && operation.error && <p role="alert" className="p-4 text-red-700">{operation.error}</p>}
      <div className="min-w-0 px-4 pb-4 pt-2 md:px-10 md:pb-10 md:pt-4">
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 md:mb-10 xl:flex xl:gap-4">
          <div className="flex min-w-0 items-center gap-4 xl:mr-auto xl:gap-6">
            <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xl shadow-blue-200 dark:shadow-none sm:flex xl:h-16 xl:w-16">
              <i className="bi bi-clock-history text-2xl xl:text-3xl"></i>
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight text-slate-800 transition-colors dark:text-slate-100 sm:text-2xl xl:text-4xl">
                Movimentações
              </h1>
            </div>
          </div>

          <div className="col-span-2 row-start-2 w-full xl:w-96 xl:shrink-0">
            <TransactionMonthSelector selected={selectedMonth} previous={previous} next={next} loading={monthsLoading} error={monthsError} onChange={changeMonth} onRetry={() => void fetchMonths()} />
          </div>
          <button
            onClick={openNewTransaction}
            disabled={operation.blocked}
            className="col-start-2 row-start-1 flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-3 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-200 transition-all hover:bg-blue-700 active:scale-95 dark:shadow-none sm:px-4"
          >
            <i className="bi bi-plus-lg text-sm" />
            Novo Lançamento
          </button>
        </div>

        <TransactionSummaryCards
          incomeTotal={incomeTotal}
          expenseTotal={expenseTotal}
          formatCurrency={formatCurrency}
        />

        <div className="min-w-0 overflow-clip rounded-[2.5rem] border border-slate-100 bg-white shadow-2xl shadow-slate-200/50 transition-all dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
          <div className="p-6 border-b border-slate-50 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <i className="bi bi-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input
                type="text"
                placeholder="Buscar no histórico..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full pl-12 pr-4 py-3 bg-slate-50 dark:bg-slate-950 border-none rounded-2xl text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all dark:text-slate-200"
              />
            </div>
            <div className="flex gap-2 border border-slate-100 dark:border-slate-800 p-1 rounded-xl bg-slate-50 dark:bg-slate-950">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'income', label: 'Entradas' },
                { id: 'expense', label: 'Saídas' },
              ].map((filter) => (
                <button
                  key={filter.id}
                  onClick={() => { setTypeFilter(filter.id as 'all' | 'income' | 'expense'); setPage(1); }}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                    typeFilter === filter.id
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          <div className="px-6 pb-4">
            <select
              aria-label="Filtrar movimentações por categoria"
              value={categoryFilter}
              onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}
              className="w-full max-w-sm rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">Todas as categorias</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.parent_id ? `\u3000${category.name}` : category.name}
                </option>
              ))}
            </select>
          </div>

          {loadError && (
            <div
              role="alert"
              className="mx-6 my-4 flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void fetchTransactions()}
                disabled={loading}
                className="font-bold underline disabled:opacity-50"
              >
                Tentar novamente
              </button>
            </div>
          )}

          <TransactionsTable
            transactions={transactions}
            categoriesById={categoriesById}
            getCategoryParentName={getCategoryParentName}
            isAdmin={isAdmin}
            formatCurrency={formatCurrency}
            formatToBRDate={formatToBRDate}
            onSelectTransaction={setSelectedTransaction}
            onEditTransaction={openEditTransaction}
            onReverseTransaction={(transaction) => void runTransactionAction('reverse', transaction)}
            onDeleteTransaction={(transaction) => void runTransactionAction('delete', transaction)}
            page={page}
            onPageChange={setPage}
            totalCount={totalCount}
            loading={loading}
            loadError={loadError}
          />
        </div>
      </div>

      <TransactionFormModal
        isOpen={isModalOpen}
        editingTransaction={editingTransaction}
        formData={formData}
        setFormData={setFormData}
        categories={categories}
        availableCategories={availableCategories}
        collaborators={collaborators}
        collaboratorsLoading={collaboratorsLoading}
        needsVehicle={needsVehicle}
        needsCollaborator={needsCollaborator}
        saving={saving}
        operationBlocked={operation.blocked}
        operationError={operation.error}
        onClose={closeModal}
        onSubmit={() => void operation.run(() => form.validateAndRun(formData, handleSaveTransaction, (errors) => {
          if (operation.current()) toast.error(operation.invalid(errors));
        }))}
      />

      {selectedTransaction && (
        <TransactionDetailsModal
          transaction={selectedTransaction}
          categoryName={selectedTransaction.category_name || categoriesById.get(selectedTransaction.category_id || '')?.name || 'Sem categoria'}
          categoryParentName={getCategoryParentName(selectedTransaction.category_id) || '—'}
          isAdmin={isAdmin}
          formatCurrency={formatCurrency}
          formatToBRDate={formatToBRDate}
          onClose={() => setSelectedTransaction(null)}
          onEdit={() => openEditTransaction(selectedTransaction)}
          onReverse={() => void runTransactionAction('reverse', selectedTransaction)}
        />
      )}
    </div>
  );
}
