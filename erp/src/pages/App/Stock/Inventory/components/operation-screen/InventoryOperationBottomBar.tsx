import React from 'react';

interface InventoryOperationBottomBarProps {
  showSupplierSpecificEmptyFooter: boolean;
  showBackButton: boolean;
  showReviewButton: boolean;
  hasIncompleteItems: boolean;
  onBackStage: () => void;
  onRequestCancelInventory: () => void;
  onReview: () => void;
}

/** Barra inferior de navegação e ações da tela operacional de inventário. */
export const InventoryOperationBottomBar: React.FC<InventoryOperationBottomBarProps> = ({
  showSupplierSpecificEmptyFooter,
  showBackButton,
  showReviewButton,
  hasIncompleteItems,
  onBackStage,
  onRequestCancelInventory,
  onReview,
}) => (
  <div
    className={`bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 px-4 py-2 shrink-0 ${
      showSupplierSpecificEmptyFooter ? 'hidden sm:block' : ''
    }`}
  >
    <div className="max-w-5xl mx-auto flex items-center justify-between">
      <div className="flex items-center gap-3">
        {showBackButton && (
          <button
            onClick={onBackStage}
            className="text-sm font-bold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-2"
          >
            <i className="bi bi-arrow-left"></i>
            Voltar
          </button>
        )}
        <button
          type="button"
          onClick={onRequestCancelInventory}
          className="hidden sm:flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <i className="bi bi-x-circle" aria-hidden="true" />
          Cancelar inventário
        </button>
      </div>
      {showReviewButton && (
        <button
          type="button"
          onClick={onReview}
          disabled={hasIncompleteItems}
          title={
            hasIncompleteItems
              ? 'Selecione um produto para cada item antes de revisar o inventário.'
              : undefined
          }
          className="bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-8 py-2 rounded-xl font-black shadow-sm transition-colors flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Revisar e Concluir
          <i className="bi bi-arrow-right"></i>
        </button>
      )}
    </div>
  </div>
);
