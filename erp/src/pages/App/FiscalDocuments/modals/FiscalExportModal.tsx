import React from 'react';
import { Controller } from 'react-hook-form';
import type { FiscalExportFormValues } from '../types/fiscalExport.types';
import { FiscalExportFilterCheckboxes } from './fiscal-export/FiscalExportFilterCheckboxes';
import { FiscalExportPreviewAndHistory } from './fiscal-export/FiscalExportPreviewAndHistory';
import { useFiscalExportController } from './fiscal-export/useFiscalExportController';

interface FiscalExportModalProps {
  isOpen: boolean;
  accountantView: boolean;
  onClose: () => void;
}

export const FiscalExportModal: React.FC<FiscalExportModalProps> = ({
  isOpen,
  accountantView,
  onClose,
}) => {
  const titleId = React.useId();
  const exportController = useFiscalExportController({ isOpen, onClose });

  if (!isOpen) return null;

  const {
    control,
    errors,
    handleSubmit,
    currentValues,
    accountingPurpose,
    environmentStatuses,
    visiblePreview,
    isPreviewing,
    message,
    isExporting,
    history,
    historyError,
    isLoadingHistory,
    changePeriod,
    handlePurposeChange,
    handleEnvironmentChange,
    handleExport,
  } = exportController;

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div>
            <h2 id={titleId} className="text-sm font-bold text-slate-900 dark:text-white">
              Exportar documentos fiscais
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Configure os documentos e o período antes de gerar o ZIP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Fechar exportação"
            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit(handleExport)} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-2">
              <label htmlFor="fiscal-export-purpose" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Finalidade da exportação
              </label>
              <Controller
                name="purpose"
                control={control}
                render={({ field }) => (
                  <select
                    id="fiscal-export-purpose"
                    value={field.value}
                    onChange={(event) => handlePurposeChange(event.target.value as FiscalExportFormValues['purpose'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="accounting">Contabilidade · padrão</option>
                    <option value="custom">Exportação personalizada</option>
                  </select>
                )}
              />
              <div className="rounded-lg bg-blue-50 px-3 py-2 text-[11px] leading-relaxed text-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                Contabilidade inclui apenas notas autorizadas em Produção e os XMLs de eventos fiscais registrados, quando existentes.
              </div>
            </section>

            <section className="space-y-2">
              <label htmlFor="fiscal-export-period" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Período de emissão
              </label>
              <Controller
                name="period"
                control={control}
                render={({ field }) => (
                  <select
                    id="fiscal-export-period"
                    value={field.value}
                    onChange={(event) => changePeriod(event.target.value as FiscalExportFormValues['period'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="this_month">Mês atual</option>
                    <option value="last_month">Mês anterior</option>
                    <option value="custom">Personalizado</option>
                  </select>
                )}
              />
              {currentValues.period === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-slate-600 dark:text-slate-300">
                    De
                    <Controller
                      name="periodStart"
                      control={control}
                      render={({ field }) => (
                        <input
                          type="date"
                          value={field.value}
                          onChange={field.onChange}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      )}
                    />
                  </label>
                  <label className="text-[11px] text-slate-600 dark:text-slate-300">
                    Até
                    <Controller
                      name="periodEnd"
                      control={control}
                      render={({ field }) => (
                        <input
                          type="date"
                          value={field.value}
                          onChange={field.onChange}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      )}
                    />
                  </label>
                </div>
              )}
              {(errors.periodStart || errors.periodEnd) && (
                <p role="alert" className="text-[11px] text-red-600">
                  {errors.periodStart?.message || errors.periodEnd?.message}
                </p>
              )}
            </section>
          </div>

          <section className="mt-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Ambiente</h3>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {accountingPurpose || accountantView || currentValues.environment === '1'
                  ? 'Produção'
                  : 'Homologação'}
              </span>
            </div>
            {currentValues.purpose === 'custom' && !accountantView && (
              <Controller
                name="environment"
                control={control}
                render={({ field }) => (
                  <select
                    aria-label="Ambiente da exportação"
                    value={field.value}
                    onChange={(event) => handleEnvironmentChange(event.target.value as '1' | '2')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="1">Produção</option>
                    <option value="2">Homologação</option>
                  </select>
                )}
              />
            )}
          </section>

          <FiscalExportFilterCheckboxes
            control={control}
            errors={errors}
            accountingPurpose={accountingPurpose}
            environmentStatuses={environmentStatuses}
          />

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isExporting ? (
                <i className="bi bi-arrow-repeat animate-spin" aria-hidden="true" />
              ) : (
                <i className="bi bi-file-earmark-zip" aria-hidden="true" />
              )}
              {isExporting ? 'Gerando ZIP…' : 'Exportar ZIP'}
            </button>
          </div>
          {Object.values(errors).length > 0 && (
            <p role="alert" className="mt-2 text-[11px] text-red-600">
              Corrija os filtros indicados antes de continuar.
            </p>
          )}

          <FiscalExportPreviewAndHistory
            visiblePreview={visiblePreview}
            isPreviewing={isPreviewing}
            message={message}
            isExporting={isExporting}
            history={history}
            historyError={historyError}
            isLoadingHistory={isLoadingHistory}
          />
        </form>
      </section>
    </div>
  );
};
