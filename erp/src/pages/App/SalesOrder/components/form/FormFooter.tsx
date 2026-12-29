import React from 'react';
import Order from '@/pages/types/order.type';
import type { DraftAutoSaveStatus } from '../../hooks/drafts/useOrderAutoSave';

interface FormFooterProps {
  currentOrder: Order;
  totalOrderValue: number;
  isSaving: boolean;
  draftAutoSaveStatus: DraftAutoSaveStatus;
  showDraftAutoSave: boolean;
  onCompleteOrder: (e?: React.MouseEvent) => void;
  onPrev?: () => void;
  onNext?: () => void;
  nextDisabled?: boolean;
  currentStep: number;
  buttonLabel?: string;
  colorScheme?: 'blue' | 'emerald' | 'indigo';
  showTestMode?: boolean;
  isTestMode?: boolean;
  onTestModeChange?: (enabled: boolean) => void;
}

const FormFooter = ({
  currentOrder,
  totalOrderValue,
  isSaving,
  draftAutoSaveStatus,
  showDraftAutoSave,
  onCompleteOrder,
  onPrev,
  onNext,
  nextDisabled = false,
  currentStep,
  buttonLabel,
  colorScheme = 'emerald',
  showTestMode = false,
  isTestMode = false,
  onTestModeChange,
}: FormFooterProps) => {
  const isBudget = currentOrder.orderType === 'budget';
  const isLastStep = isBudget ? currentStep === 4 : currentStep === 5;
  const hasTestModeControl = Boolean(
    showTestMode && currentOrder.orderType === 'sale' && onTestModeChange
  );
  const hasMetaChips = hasTestModeControl || showDraftAutoSave;

  return (
    <div className="border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 md:py-4 md:px-6 transition-all duration-300 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] dark:shadow-none shrink-0 z-50">
      <div className="max-w-[1400px] mx-auto flex flex-col gap-2.5 md:gap-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 md:gap-4 w-full min-w-0">
          {/* Totals Section */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2 md:gap-4 w-full md:w-auto min-w-0">
            <div className="bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2 md:px-5 md:py-2 rounded-xl md:rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm w-full md:w-auto md:min-w-fit flex flex-row md:flex-col items-baseline md:items-start justify-between md:justify-start gap-2 md:gap-0 transition-all">
              <span className="text-slate-400 dark:text-slate-500 text-[10px] md:text-[9px] font-black uppercase tracking-wider md:tracking-widest md:mb-0.5 whitespace-nowrap">
                Total do Pedido
              </span>
              <span className="text-blue-600 dark:text-blue-400 font-black text-base sm:text-lg md:text-xl italic tracking-tighter whitespace-nowrap leading-none tabular-nums">
                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                  totalOrderValue || 0
                )}
              </span>
            </div>

            {hasMetaChips && (
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto min-w-0">
                {hasTestModeControl && (
                  <div
                    className={`flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1.5 md:px-3 md:py-2 transition-colors max-w-full ${
                      isTestMode
                        ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40'
                        : 'border-slate-200 bg-white/70 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    <span
                      className={`text-[11px] md:text-[10px] font-bold leading-none ${
                        isTestMode
                          ? 'text-amber-800 dark:text-amber-200'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Modo teste
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Modo teste"
                      aria-checked={isTestMode}
                      onClick={() => onTestModeChange?.(!isTestMode)}
                      className={`inline-flex min-h-7 min-w-12 items-center justify-center rounded-full px-2.5 py-1 text-[10px] md:text-[9px] font-black tracking-wider transition-colors ${
                        isTestMode
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isTestMode ? 'ON' : 'OFF'}
                    </button>
                    {isTestMode && (
                      <span className="text-[10px] md:text-[9px] font-semibold leading-tight text-amber-800 dark:text-amber-200 md:max-w-40">
                        Este pedido será criado como pedido de teste.
                      </span>
                    )}
                  </div>
                )}

                {showDraftAutoSave && (
                  <div
                    role="status"
                    aria-live="polite"
                    aria-busy={draftAutoSaveStatus === 'saving'}
                    className={`flex items-center gap-2 md:gap-2.5 rounded-xl border px-2.5 py-1.5 md:px-3.5 md:py-2 transition-colors flex-1 sm:flex-none min-w-0 max-w-full ${
                      draftAutoSaveStatus === 'saving'
                        ? 'border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30'
                        : draftAutoSaveStatus === 'saved'
                          ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                          : draftAutoSaveStatus === 'error'
                            ? 'border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30'
                            : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60'
                    }`}
                  >
                    <i
                      aria-hidden="true"
                      className={`bi shrink-0 text-sm ${
                        draftAutoSaveStatus === 'saving'
                          ? 'bi-arrow-repeat animate-spin text-amber-600 dark:text-amber-400'
                          : draftAutoSaveStatus === 'saved'
                            ? 'bi-check-circle-fill text-emerald-600 dark:text-emerald-400'
                            : draftAutoSaveStatus === 'error'
                              ? 'bi-exclamation-circle-fill text-rose-600 dark:text-rose-400'
                              : draftAutoSaveStatus === 'pending'
                                ? 'bi-clock-history text-blue-600 dark:text-blue-400'
                                : 'bi-cloud-check text-slate-500 dark:text-slate-400'
                      }`}
                    />
                    <span className="text-[11px] md:text-[10px] font-bold leading-tight tracking-wide text-slate-600 dark:text-slate-300">
                      {draftAutoSaveStatus === 'saving'
                        ? 'Salvando alteração...'
                        : draftAutoSaveStatus === 'saved'
                          ? 'Alteração processada e salva'
                          : draftAutoSaveStatus === 'error'
                            ? 'Não foi possível confirmar o salvamento'
                            : draftAutoSaveStatus === 'pending'
                              ? 'Alteração pendente'
                              : 'Salvamento automático ativo'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Navigation Actions */}
          <div className="flex items-stretch gap-2 sm:gap-3 w-full md:w-auto min-w-0">
            {currentStep > 1 && onPrev && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onPrev();
                }}
                className="shrink-0 sm:flex-1 md:flex-none min-h-11 flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 md:px-6 py-2.5 md:py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl font-black uppercase tracking-normal sm:tracking-wider md:tracking-widest text-[11px] md:text-[10px] leading-none whitespace-nowrap transition-all active:scale-95"
              >
                <i className="bi bi-arrow-left text-sm leading-none shrink-0" />
                Anterior
              </button>
            )}

            {!isLastStep ? (
              <button
                type="button"
                disabled={nextDisabled}
                title={nextDisabled ? 'Selecione um cliente para acessar Logística.' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onNext?.();
                }}
                className="flex-1 md:flex-none min-w-0 min-h-11 flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-6 md:px-10 py-2.5 md:py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black uppercase tracking-normal sm:tracking-wider md:tracking-widest text-[11px] md:text-[10px] leading-tight text-center sm:whitespace-nowrap shadow-lg shadow-blue-500/20 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-blue-600 disabled:active:scale-100"
              >
                Próxima Etapa
                <i className="bi bi-arrow-right text-sm leading-none shrink-0" />
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  onCompleteOrder(e as any);
                }}
                disabled={isSaving}
                className={`flex-1 md:flex-none min-w-0 min-h-11 flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-6 md:px-10 py-2.5 md:py-3 rounded-xl font-black uppercase tracking-normal sm:tracking-wider md:tracking-widest text-[11px] md:text-[10px] leading-tight text-center sm:whitespace-nowrap shadow-xl transition-all active:scale-95 ${
                  isSaving
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed shadow-none'
                    : colorScheme === 'blue'
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200 dark:shadow-blue-900/40 shadow-lg'
                      : colorScheme === 'indigo'
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 dark:shadow-indigo-900/40 shadow-lg'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200 dark:shadow-emerald-900/40 shadow-lg'
                }`}
              >
                {isSaving ? (
                  <>
                    <i className="bi bi-arrow-repeat animate-spin text-base md:text-lg leading-none shrink-0" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <i className="bi bi-check2-circle text-base md:text-lg leading-none shrink-0" />
                    {buttonLabel || 'Concluir Pedido'}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Secondary Actions (WhatsApp, Print, etc) REMOVED as per user request. Actions handled in the list view. */}
      </div>
    </div>
  );
};

export default FormFooter;
