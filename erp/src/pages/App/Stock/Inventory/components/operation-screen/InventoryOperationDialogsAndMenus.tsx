import React from 'react';
import ConfirmModal from '@/components/shared/ConfirmModal';

interface InventoryStageActionsMenuProps {
  activeStage: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onRequestCancelStage: () => void;
  onRequestCancelInventory: () => void;
}

/** Menu de ações da etapa ativa (cancelar etapa do fornecedor ou cancelar todo o inventário). */
export const InventoryStageActionsMenu: React.FC<InventoryStageActionsMenuProps> = ({
  activeStage,
  isOpen,
  onToggle,
  onClose,
  onRequestCancelStage,
  onRequestCancelInventory,
}) => (
  <div className="relative">
    {isOpen && (
      <button
        type="button"
        aria-label="Fechar menu de etapa"
        className="fixed inset-0 z-40 cursor-default"
        onClick={onClose}
      />
    )}
    <button
      type="button"
      aria-label={`Ações da etapa ${activeStage}`}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      onClick={onToggle}
      className="relative z-50 flex h-11 w-11 items-center justify-center text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
    >
      <i className="bi bi-three-dots-vertical" aria-hidden="true" />
    </button>
    {isOpen && (
      <div
        role="menu"
        className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-800"
      >
        <button
          type="button"
          role="menuitem"
          onClick={onRequestCancelStage}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <i className="bi bi-x-circle" aria-hidden="true" />
          Cancelar etapa
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={onRequestCancelInventory}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <i className="bi bi-trash3" aria-hidden="true" />
          Cancelar inventário
        </button>
      </div>
    )}
  </div>
);

interface InventoryOperationConfirmDialogsProps {
  activeStage: string | null;
  isCancelStageConfirmOpen: boolean;
  isCancellingStage: boolean;
  onCloseCancelStage: () => void;
  onConfirmCancelStage: () => void;
  isCancelInventoryConfirmOpen: boolean;
  isCancellingInventory: boolean;
  cancelInventoryError: string;
  onCloseCancelInventory: () => void;
  onConfirmCancelInventory: () => void;
}

/** Modais de confirmação para cancelamento de etapa individual ou descarte do inventário. */
export const InventoryOperationConfirmDialogs: React.FC<InventoryOperationConfirmDialogsProps> = ({
  activeStage,
  isCancelStageConfirmOpen,
  isCancellingStage,
  onCloseCancelStage,
  onConfirmCancelStage,
  isCancelInventoryConfirmOpen,
  isCancellingInventory,
  cancelInventoryError,
  onCloseCancelInventory,
  onConfirmCancelInventory,
}) => (
  <>
    <ConfirmModal
      isOpen={isCancelStageConfirmOpen}
      onClose={onCloseCancelStage}
      onConfirm={onConfirmCancelStage}
      title="Cancelar etapa do fornecedor?"
      message={`A contagem de ${activeStage || 'este fornecedor'} será apagada e a etapa voltará para não iniciada. As outras etapas não serão alteradas.`}
      confirmLabel={isCancellingStage ? 'Salvando...' : 'Cancelar etapa'}
      type="danger"
    />

    {isCancelInventoryConfirmOpen && (
      <div
        className="fixed inset-0 z-[100000] flex items-center justify-center p-4"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cancel-inventory-title"
      >
        <button
          type="button"
          aria-label="Continuar contando"
          className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          disabled={isCancellingInventory}
          onClick={onCloseCancelInventory}
        />
        <div className="relative w-full max-w-md space-y-5 rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
            <i className="bi bi-exclamation-triangle-fill text-2xl" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="cancel-inventory-title"
              className="text-xl font-black text-slate-900 dark:text-slate-100"
            >
              Cancelar inventário?
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Toda a contagem será descartada e você voltará à lista de tipos de inventário.
            </p>
          </div>
          {cancelInventoryError && (
            <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {cancelInventoryError}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={isCancellingInventory}
              onClick={onCloseCancelInventory}
              className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Continuar contando
            </button>
            <button
              type="button"
              disabled={isCancellingInventory}
              onClick={onConfirmCancelInventory}
              className="flex-1 rounded-xl bg-rose-600 px-4 py-3 text-sm font-black text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {isCancellingInventory ? 'Cancelando…' : 'Cancelar inventário'}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
