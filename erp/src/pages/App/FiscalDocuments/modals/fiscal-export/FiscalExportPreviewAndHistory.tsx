import React from 'react';
import { formatCurrency } from '@/pages/utils/shared/formatters';
import { getFiscalExportHistoryLabel } from '../../services/fiscalExportPackageService';
import type {
  FiscalExportHistoryItem,
  FiscalExportPreview,
} from '../../types/fiscalExport.types';
import {
  fiscalExportDocumentTypeLabel,
  fiscalExportStatusLabel,
} from './fiscalExportHelpers';

interface FiscalExportCheckboxGroupProps<T extends string> {
  name: 'models' | 'documentTypes' | 'statuses';
  options: Array<{ value: T; label: string }>;
  value: T[];
  onChange: (next: T[]) => void;
  disabled: boolean;
}

/** Grupo de checkboxes tipado para filtros múltiplos da exportação fiscal. */
export function FiscalExportCheckboxGroup<T extends string>({
  name,
  options,
  value,
  onChange,
  disabled,
}: FiscalExportCheckboxGroupProps<T>) {
  return (
    <fieldset disabled={disabled} className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => (
        <label
          key={`${name}-${option.value}`}
          className="flex items-start gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700"
        >
          <input
            type="checkbox"
            checked={value.includes(option.value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...value, option.value]
                  : value.filter((entry) => entry !== option.value)
              )
            }
            className="mt-0.5 accent-blue-600"
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

interface FiscalExportPreviewAndHistoryProps {
  visiblePreview: FiscalExportPreview | null;
  isPreviewing: boolean;
  message: string | null;
  isExporting: boolean;
  history: FiscalExportHistoryItem[];
  historyError: string | null;
  isLoadingHistory: boolean;
}

/** Exibe prévia agregada de documentos/valores, progresso do ZIP e histórico recente. */
export const FiscalExportPreviewAndHistory: React.FC<FiscalExportPreviewAndHistoryProps> = ({
  visiblePreview,
  isPreviewing,
  message,
  isExporting,
  history,
  historyError,
  isLoadingHistory,
}) => (
  <>
    <section
      aria-live="polite"
      className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/50"
    >
      <div className="grid gap-2 text-xs sm:grid-cols-4">
        <div>
          <span className="text-slate-500">Documentos</span>
          <strong className="block text-slate-900 dark:text-white">
            {visiblePreview?.totalCount ?? '—'}
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Entradas importadas</span>
          <strong className="block text-slate-900 dark:text-white">
            {visiblePreview?.inboundCount ?? '—'}
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Valor total</span>
          <strong className="block text-slate-900 dark:text-white">
            {visiblePreview ? formatCurrency(visiblePreview.totalValue) : '—'}
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Eventos fiscais registrados</span>
          <strong className="block text-slate-900 dark:text-white">
            {visiblePreview?.eventCount ?? '—'}
          </strong>
        </div>
      </div>
      {isPreviewing && <p className="mt-2 text-xs text-slate-500">Consultando documentos fiscais…</p>}
      {visiblePreview && visiblePreview.groups.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[380px] text-left text-[11px]">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 pr-2">Tipo</th>
                <th className="py-1 pr-2">Situação</th>
                <th className="py-1 pr-2">Qtd.</th>
                <th className="py-1">Total</th>
              </tr>
            </thead>
            <tbody>
              {visiblePreview.groups.map((group) => (
                <tr
                  key={`${group.documentType}-${group.status}`}
                  className="border-t border-slate-200 dark:border-slate-800"
                >
                  <td className="py-1.5 pr-2">
                    {fiscalExportDocumentTypeLabel(group.documentType)}
                  </td>
                  <td className="py-1.5 pr-2">{fiscalExportStatusLabel(group.status)}</td>
                  <td className="py-1.5 pr-2">{group.count}</td>
                  <td className="py-1.5">{formatCurrency(group.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        visiblePreview && (
          <p className="mt-2 text-xs text-slate-500">Nenhum documento corresponde aos filtros.</p>
        )
      )}
    </section>

    {message && (
      <p
        role="status"
        aria-live="polite"
        className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        {message}
      </p>
    )}
    {isExporting && (
      <div className="mt-3 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
        <div className="h-full w-1/3 animate-pulse rounded bg-blue-600" />
      </div>
    )}

    <section className="mt-5 border-t border-slate-200 pt-3 dark:border-slate-800">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Exportações recentes
        </h3>
        {isLoadingHistory && <span className="text-[10px] text-slate-500">Carregando…</span>}
      </div>
      {historyError ? (
        <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">{historyError}</p>
      ) : null}
      {!isLoadingHistory && !historyError && history.length === 0 && (
        <p className="mt-2 text-[11px] text-slate-500">Nenhuma exportação registrada ainda.</p>
      )}
      {history.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-200 text-[11px] dark:divide-slate-800">
          {history.slice(0, 8).map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-slate-600 dark:text-slate-300"
            >
              <span>{getFiscalExportHistoryLabel(item)}</span>
              <span>{formatCurrency(Number(item.total_value))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  </>
);
