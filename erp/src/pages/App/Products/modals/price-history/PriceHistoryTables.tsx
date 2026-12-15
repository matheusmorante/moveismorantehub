import React from 'react';
import CurrencyInput from '@/components/inputs/CurrencyInput';
import type Product from '@/pages/types/product.type';
import { formatCurrency, formatDateTime } from '@/pages/utils/shared/formatters';
import type { InventoryMoveEntry, PriceHistoryEntry } from '../../priceHistory';

interface PriceHistoryTablesProps {
  activeTab: 'prices' | 'batches';
  product?: Product | null;
  priceHistory: PriceHistoryEntry[];
  batchHistory: InventoryMoveEntry[];
  editingId: string | null;
  editQty: number;
  editCost: number;
  isSaving: boolean;
  uncertain: boolean;
  loading: boolean;
  hasQueryError: boolean;
  onChangeEditQty: (value: number) => void;
  onChangeEditCost: (value: number) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onStartEdit: (entry: InventoryMoveEntry) => void;
}

/** Tabelas de histórico de alteração de preços e de lotes de entrada (com edição inline). */
export const PriceHistoryTables: React.FC<PriceHistoryTablesProps> = ({
  activeTab,
  product,
  priceHistory,
  batchHistory,
  editingId,
  editQty,
  editCost,
  isSaving,
  uncertain,
  loading,
  hasQueryError,
  onChangeEditQty,
  onChangeEditCost,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
}) => (
  <table className="w-full text-left">
    <thead className="sticky top-0 bg-slate-50/80 dark:bg-slate-800/80 backdrop-blur-md z-10 border-b border-slate-100 dark:border-slate-700">
      <tr>
        <th
          scope="col"
          className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400"
        >
          Data e Hora
        </th>
        {activeTab === 'prices' ? (
          <>
            {!product && (
              <th
                scope="col"
                className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400"
              >
                Produto
              </th>
            )}
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right"
            >
              Novo Preço
            </th>
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right"
            >
              Novo Custo
            </th>
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 text-center"
            >
              Alteração
            </th>
          </>
        ) : (
          <>
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right"
            >
              Quantidade
            </th>
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right"
            >
              Custo do Lote
            </th>
            <th
              scope="col"
              className="px-8 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400"
            >
              Etiqueta/Obs
            </th>
          </>
        )}
      </tr>
    </thead>
    <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
      {activeTab === 'prices'
        ? priceHistory.map((entry) => (
            <tr
              key={entry.id}
              className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
            >
              <td className="px-8 py-5 whitespace-nowrap">
                <span className="text-xs text-slate-600 dark:text-slate-400 font-bold">
                  {formatDateTime(entry.changed_at)}
                </span>
              </td>
              {!product && (
                <td className="px-8 py-5">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-200 uppercase tracking-tight">
                    {entry.product_description}
                  </span>
                </td>
              )}
              <td className="px-8 py-5 text-right">
                <div className="flex flex-col items-end">
                  <span className="text-xs font-black text-blue-600 dark:text-blue-400">
                    {formatCurrency(entry.new_unit_price)}
                  </span>
                  {entry.old_unit_price !== entry.new_unit_price && (
                    <span className="text-[9px] text-slate-400 line-through">
                      {formatCurrency(entry.old_unit_price)}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-8 py-5 text-right">
                <div className="flex flex-col items-end">
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(entry.new_cost_price)}
                  </span>
                  {entry.old_cost_price !== entry.new_cost_price && (
                    <span className="text-[9px] text-slate-400 line-through">
                      {formatCurrency(entry.old_cost_price)}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-8 py-5 text-center">
                <span
                  className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest ${
                    entry.change_type === 'unit_price'
                      ? 'bg-blue-100 text-blue-600'
                      : entry.change_type === 'cost_price'
                        ? 'bg-emerald-100 text-emerald-600'
                        : 'bg-indigo-100 text-indigo-600'
                  }`}
                >
                  {entry.change_type === 'unit_price'
                    ? 'Venda'
                    : entry.change_type === 'cost_price'
                      ? 'Custo'
                      : 'Ambos'}
                </span>
              </td>
            </tr>
          ))
        : batchHistory.map((entry) => (
            <tr
              key={entry.id}
              className={`hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors ${
                editingId === entry.id ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''
              }`}
            >
              <td className="px-8 py-5 whitespace-nowrap">
                <span className="text-xs text-slate-600 dark:text-slate-400 font-bold">
                  {formatDateTime(entry.date)}
                </span>
              </td>
              <td className="px-8 py-5 text-right">
                {editingId === entry.id ? (
                  <input
                    type="number"
                    disabled={isSaving || uncertain}
                    aria-label="Editar quantidade"
                    value={editQty}
                    onChange={(e) => onChangeEditQty(Number(e.target.value))}
                    className="w-20 bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 rounded px-2 py-1 text-right text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                ) : (
                  <div className="flex flex-col items-end">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                      {entry.quantity} un
                    </span>
                    <span
                      className={`text-[9px] font-bold ${
                        entry.balance && entry.balance > 0 ? 'text-emerald-500' : 'text-slate-400'
                      }`}
                    >
                      {entry.balance} dispon.
                    </span>
                  </div>
                )}
              </td>
              <td className="px-8 py-5 text-right">
                {editingId === entry.id ? (
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-[10px] font-black text-slate-400">R$</span>
                    <CurrencyInput
                      id="batch-edit-cost"
                      label="Editar custo"
                      disabled={isSaving || uncertain}
                      value={editCost}
                      onChangeValue={onChangeEditCost}
                      showBadge={false}
                      className="w-24 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 rounded px-2 py-1 text-right text-xs font-bold text-emerald-600 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm">
                    {formatCurrency(entry.unit_cost || 0)}
                  </span>
                )}
              </td>
              <td className="px-8 py-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      {entry.label}
                    </span>
                    {entry.observation && (
                      <p className="text-[10px] text-slate-400 italic">{entry.observation}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {editingId === entry.id ? (
                      <>
                        <button
                          type="button"
                          onClick={onSaveEdit}
                          disabled={isSaving || uncertain}
                          className="p-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-100 dark:shadow-none cursor-pointer"
                          title="Confirmar"
                        >
                          {isSaving ? (
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <i className="bi bi-check-lg" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={onCancelEdit}
                          className="p-2 bg-slate-100 dark:bg-slate-700 text-slate-500 rounded-lg hover:bg-slate-200 cursor-pointer"
                          title="Cancelar"
                        >
                          <i className="bi bi-x-lg" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isSaving || uncertain || loading || hasQueryError}
                        onClick={() => onStartEdit(entry)}
                        className="p-2 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all cursor-pointer"
                        title="Editar Lote"
                      >
                        <i className="bi bi-pencil-square" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </td>
            </tr>
          ))}
    </tbody>
  </table>
);
