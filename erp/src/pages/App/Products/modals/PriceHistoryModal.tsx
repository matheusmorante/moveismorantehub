import React from 'react';
import type Product from '@/pages/types/product.type';
import { PriceHistoryTables } from './price-history/PriceHistoryTables';
import { usePriceHistoryModalState } from './price-history/usePriceHistoryModalState';

interface PriceHistoryModalProps {
  readonly product?: Product | null;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/** Modal de auditoria de histórico de preços de venda e lotes de entrada por produto. */
export const PriceHistoryModal: React.FC<PriceHistoryModalProps> = (props) =>
  props.isOpen ? (
    <PriceHistoryEditor
      {...props}
      key={props.product ? props.product.id || 'unidentified' : 'all'}
    />
  ) : null;

const PriceHistoryEditor: React.FC<PriceHistoryModalProps> = ({ product, onClose }) => {
  const state = usePriceHistoryModalState({ product, onClose });
  const currentListCount =
    (state.activeTab === 'prices' ? state.priceHistory : state.batchHistory).length;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
      onClick={state.close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="price-history-modal-title"
        className="bg-white dark:bg-slate-900 w-full max-w-4xl h-[85vh] rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-slide-up border border-slate-100 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-8 pt-8 pb-4 border-b border-slate-100 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-900/5 transition-all">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="bg-blue-600 p-2.5 rounded-2xl shadow-lg shadow-blue-200 dark:shadow-none">
                <i className="bi bi-clock-history text-white text-xl" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="price-history-modal-title"
                  className="text-xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
                >
                  Históricos
                </h2>
                <p className="text-[10px] uppercase font-black text-blue-600 dark:text-blue-400 tracking-widest mt-0.5">
                  {product ? `Produto: ${product.description}` : 'Auditoria Geral'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={state.close}
              aria-label="Fechar modal"
              className="w-10 h-10 flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 rounded-xl transition-all border border-slate-100 dark:border-slate-700 cursor-pointer"
            >
              <i className="bi bi-x-lg text-lg" aria-hidden="true" />
            </button>
          </div>

          <div
            className="flex gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl w-fit"
            role="tablist"
            aria-label="Abas de histórico"
          >
            <button
              type="button"
              role="tab"
              aria-selected={state.activeTab === 'prices'}
              disabled={state.isSaving}
              onClick={() => state.selectTab('prices')}
              className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                state.activeTab === 'prices'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              <i className="bi bi-tags-fill mr-2" aria-hidden="true" />
              Preços de Venda
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={state.activeTab === 'batches'}
              disabled={state.isSaving}
              onClick={() => state.selectTab('batches')}
              className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                state.activeTab === 'batches'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              <i className="bi bi-box-fill mr-2" aria-hidden="true" />
              Entradas (Lotes/Custo)
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900">
          {state.error && (
            <p role="alert" className="m-4 text-sm text-red-700">
              {state.error}
            </p>
          )}
          {state.isSaving && (
            <p role="status" className="m-4 text-sm animate-pulse">
              Validando e atualizando o lote…
            </p>
          )}
          {state.queryError && (
            <div role="alert" className="m-4 text-sm text-red-700">
              {state.queryError}
              <button
                type="button"
                disabled={state.isSaving}
                onClick={() => {
                  void state.fetchData();
                }}
                className="ml-2 underline"
              >
                Carregar novamente
              </button>
            </div>
          )}
          {state.loading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                Carregando histórico...
              </p>
            </div>
          ) : currentListCount === 0 && !state.queryError ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4 opacity-30">
              <i
                className={`bi ${state.activeTab === 'prices' ? 'bi-journal-x' : 'bi-box-seam'} text-5xl text-slate-400`}
                aria-hidden="true"
              />
              <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">
                Nenhum registro encontrado
              </p>
            </div>
          ) : (
            <PriceHistoryTables
              activeTab={state.activeTab}
              product={product}
              priceHistory={state.priceHistory}
              batchHistory={state.batchHistory}
              editingId={state.editingId}
              editQty={state.editQty}
              editCost={state.editCost}
              isSaving={state.isSaving}
              uncertain={state.uncertain}
              loading={state.loading}
              hasQueryError={Boolean(state.queryError)}
              onChangeEditQty={state.setEditQty}
              onChangeEditCost={state.setEditCost}
              onSaveEdit={() => {
                void state.handleSave();
              }}
              onCancelEdit={state.cancelEditingBatch}
              onStartEdit={state.startEditingBatch}
            />
          )}
        </div>

        <div className="px-8 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0 flex justify-between items-center">
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
            Total: {currentListCount} registros
          </p>
          <p className="text-[10px] text-slate-300 dark:text-slate-600 font-bold uppercase tracking-tight">
            Rastreabilidade Morante Hub v2.0
          </p>
        </div>
      </div>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
            @keyframes slide-up { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
            .animate-fade-in { animation: fade-in 0.2s ease-out forwards; }
            .animate-slide-up { animation: slide-up 0.3s cubic-bezier(0, 0, 0.2, 1) forwards; }
          `,
        }}
      />
    </div>
  );
};

export default PriceHistoryModal;
