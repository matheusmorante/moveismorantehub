import React from 'react';
import { ERPListPagination } from '@/components/shared/ERPListPagination';
import { FinancialCategory, FinancialTransaction } from '../../../types/finance.type';

const PAGE_SIZE = 15;

const runTransactionAction = (
  event: React.MouseEvent<HTMLButtonElement>,
  action: () => void,
) => {
  event.currentTarget.closest('details')?.removeAttribute('open');
  action();
};

interface TransactionsTableProps {
  transactions: FinancialTransaction[];
  categoriesById: Map<string, FinancialCategory>;
  getCategoryParentName: (categoryId?: string | null) => string | undefined;
  isAdmin: boolean;
  formatCurrency: (value: number) => string;
  formatToBRDate: (dateString: string) => string;
  onSelectTransaction: (transaction: FinancialTransaction) => void;
  onEditTransaction: (transaction: FinancialTransaction) => void;
  onReverseTransaction: (transaction: FinancialTransaction) => void;
  onDeleteTransaction: (transaction: FinancialTransaction) => void;
  page: number;
  onPageChange: (page: number) => void;
  totalCount: number;
  loading: boolean;
  loadError: string | null;
}

export function TransactionsTable({
  transactions,
  categoriesById,
  getCategoryParentName,
  isAdmin,
  formatCurrency,
  formatToBRDate,
  onSelectTransaction,
  onEditTransaction,
  onReverseTransaction,
  onDeleteTransaction,
  page,
  onPageChange,
  totalCount,
  loading,
  loadError,
}: TransactionsTableProps) {
  return (
    <>
        <table className="block w-full text-left md:table md:table-auto">
          <thead className="hidden md:table-header-group">
            <tr className="bg-slate-50/50 dark:bg-slate-950/20">
              <th className="whitespace-nowrap border-b border-slate-50 px-1.5 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Cód.
              </th>
              <th className="whitespace-nowrap border-b border-slate-50 px-1.5 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Data
              </th>
              <th className="border-b border-slate-50 px-1.5 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Descrição
              </th>
              <th className="whitespace-nowrap border-b border-slate-50 px-1.5 py-5 text-center text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Tipo
              </th>
              <th className="whitespace-nowrap border-b border-slate-50 px-1.5 py-5 text-right text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Valor
              </th>
              <th className="whitespace-nowrap border-b border-slate-50 px-1.5 py-5 text-right text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 xl:px-3">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="block space-y-3 p-3 md:table-row-group md:space-y-0 md:divide-y md:divide-slate-50 md:p-0 dark:md:divide-slate-800">
            {transactions.map((transaction) => {
              const isIncome = transaction.type === 'income';
              return (
                <tr
                  key={transaction.id}
                  className={`relative grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border p-4 transition-colors md:table-row md:border-0 md:p-0 ${isIncome
                    ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100/80 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50'
                    : 'border-rose-200 bg-rose-50 hover:bg-rose-100/80 dark:border-rose-900/60 dark:bg-rose-950/30 dark:hover:bg-rose-950/50'}`}
                >
                  <td className="col-start-1 row-start-1 block min-w-0 break-all text-xs font-mono font-bold text-slate-400 md:table-cell md:whitespace-nowrap md:break-normal md:px-1.5 md:py-4 md:text-[10px] xl:px-3 xl:py-5 xl:text-xs">
                    <span className="sr-only md:hidden">Código: </span>
                    {transaction.transaction_number == null
                      ? '—'
                      : String(transaction.transaction_number).padStart(5, '0')}
                  </td>
                  <td className="col-start-2 row-start-1 block pr-10 text-right text-xs font-medium text-slate-500 md:table-cell md:whitespace-nowrap md:px-1.5 md:py-4 md:pr-0 md:text-left md:text-[11px] xl:px-3 xl:py-5 xl:text-xs">
                    <span className="sr-only md:hidden">Data: </span>
                    {formatToBRDate(transaction.date)}
                  </td>
                  <td className="col-span-2 row-start-2 block min-w-0 md:table-cell md:px-1.5 md:py-4 xl:px-3 xl:py-5">
                    <span className="block break-words font-bold text-slate-700 dark:text-slate-200 [overflow-wrap:anywhere]">
                      {transaction.description}
                    </span>
                    {transaction.category_id && (
                      <span className="mt-1 inline-block break-words text-[10px] font-black uppercase tracking-widest text-slate-400 [overflow-wrap:anywhere]">
                        {getCategoryParentName(transaction.category_id)
                          ? `${getCategoryParentName(transaction.category_id)} · `
                          : ''}
                        {transaction.category_name || categoriesById.get(transaction.category_id)?.name ||
                          'Outros'}
                      </span>
                    )}
                  </td>
                  <td className="col-start-1 row-start-3 block md:table-cell md:whitespace-nowrap md:px-1.5 md:py-4 md:text-center xl:px-3 xl:py-5">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-[9px] font-black uppercase tracking-widest md:px-1.5 xl:px-3 ${isIncome ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/20' : 'bg-rose-100 text-rose-600 dark:bg-rose-900/20'}`}
                    >
                      {isIncome ? 'Entrada' : 'Saída'}
                    </span>
                  </td>
                  <td className="col-start-2 row-start-3 block min-w-0 break-words text-right text-xs font-bold text-slate-500 [overflow-wrap:anywhere] md:hidden">
                    <span className="sr-only md:hidden">Método: </span>{transaction.payment_method || 'Não informado'}
                  </td>
                  <td
                    className={`col-span-2 row-start-4 block break-words text-right font-black [overflow-wrap:anywhere] md:table-cell md:whitespace-nowrap md:break-normal md:px-1.5 md:py-4 md:text-xs xl:px-3 xl:py-5 xl:text-sm 2xl:text-base ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                  >
                    <span className="sr-only md:hidden">Valor: </span>
                    {isIncome ? '+ ' : '- '}
                    {formatCurrency(transaction.amount)}
                  </td>
                  <td className="col-span-2 row-start-5 block min-w-0 md:table-cell md:whitespace-nowrap md:px-1.5 md:py-4 xl:px-3 xl:py-5">
                    <div className="flex items-center justify-end">
                      <details className="absolute right-2 top-2 z-20 md:relative md:right-auto md:top-auto md:z-auto md:ml-auto">
                        <summary
                          aria-label={`Ações da movimentação ${transaction.id?.slice(0, 8)}`}
                          className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:hover:bg-slate-800 dark:hover:text-white [&::-webkit-details-marker]:hidden"
                        >
                          <i className="bi bi-three-dots-vertical" aria-hidden="true" />
                        </summary>
                        <div className="absolute right-0 top-full z-50 mt-1 flex min-w-40 flex-col rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                          <button type="button" onClick={(event) => runTransactionAction(event, () => onSelectTransaction(transaction))} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-blue-600 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800">
                            <i className="bi bi-eye" aria-hidden="true" />Detalhes
                          </button>
                          <button type="button" onClick={(event) => runTransactionAction(event, () => onEditTransaction(transaction))} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
                            <i className="bi bi-pencil" aria-hidden="true" />Editar
                          </button>
                          {isAdmin && transaction.status !== 'REVERSED' && (
                            <button type="button" onClick={(event) => runTransactionAction(event, () => onReverseTransaction(transaction))} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-900/20">
                              <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />Estornar
                            </button>
                          )}
                          <button type="button" onClick={(event) => runTransactionAction(event, () => onDeleteTransaction(transaction))} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20">
                            <i className="bi bi-trash3" aria-hidden="true" />Excluir
                          </button>
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      <ERPListPagination ariaLabel="Paginação de movimentações financeiras" page={page} pageSize={PAGE_SIZE} fixedPageSize={PAGE_SIZE}
        totalItems={totalCount} onPageChange={onPageChange}
        itemLabel="movimentações" loading={loading} className="px-4 py-3" />

      {loading && (
        <div className="p-20 flex flex-col items-center justify-center flex-1">
          <div className="w-12 h-12 border-4 border-blue-600/30 border-t-blue-600 rounded-full animate-spin mb-4" />
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Carregando Histórico...
          </p>
        </div>
      )}

      {totalCount === 0 && !loading && !loadError && (
        <div className="p-20 flex flex-col items-center justify-center text-center flex-1">
          <div className="w-20 h-20 bg-slate-50 dark:bg-slate-900 rounded-[2rem] flex items-center justify-center text-slate-200 dark:text-slate-800 mb-6 border border-slate-100 dark:border-slate-800">
            <i className="bi bi-clock-history text-4xl"></i>
          </div>
          <h4 className="text-xl font-black text-slate-400">
            Nenhuma movimentação encontrada com esses filtros.
          </h4>
        </div>
      )}
    </>
  );
}
