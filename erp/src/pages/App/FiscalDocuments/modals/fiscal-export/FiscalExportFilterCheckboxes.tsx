import React from 'react';
import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import type { FiscalExportFormValues, FiscalExportStatus } from '../../types/fiscalExport.types';
import {
  FISCAL_EXPORT_DOCUMENT_TYPE_OPTIONS,
  FISCAL_EXPORT_MODEL_OPTIONS,
  fiscalExportStatusLabel,
} from './fiscalExportHelpers';
import { FiscalExportCheckboxGroup } from './FiscalExportPreviewAndHistory';

interface FiscalExportFilterCheckboxesProps {
  control: Control<FiscalExportFormValues>;
  errors: FieldErrors<FiscalExportFormValues>;
  accountingPurpose: boolean;
  environmentStatuses: FiscalExportStatus[];
}

/** Seções de filtros múltiplos (modelos, tipos, situações) e inclusão de eventos/relatório. */
export const FiscalExportFilterCheckboxes: React.FC<FiscalExportFilterCheckboxesProps> = ({
  control,
  errors,
  accountingPurpose,
  environmentStatuses,
}) => (
  <>
    <section className="mt-4 space-y-2">
      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Modelos fiscais</h3>
      <Controller
        name="models"
        control={control}
        render={({ field }) => (
          <FiscalExportCheckboxGroup
            name="models"
            options={FISCAL_EXPORT_MODEL_OPTIONS}
            value={field.value}
            onChange={field.onChange}
            disabled={false}
          />
        )}
      />
      {errors.models && <p role="alert" className="text-[11px] text-red-600">{errors.models.message}</p>}
    </section>

    <section className="mt-4 space-y-2">
      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Tipos de documento</h3>
      <Controller
        name="documentTypes"
        control={control}
        render={({ field }) => (
          <FiscalExportCheckboxGroup
            name="documentTypes"
            options={
              accountingPurpose
                ? FISCAL_EXPORT_DOCUMENT_TYPE_OPTIONS.filter((option) => option.value !== 'inbound')
                : FISCAL_EXPORT_DOCUMENT_TYPE_OPTIONS
            }
            value={field.value}
            onChange={field.onChange}
            disabled={false}
          />
        )}
      />
      <p className="text-[10px] text-slate-500 dark:text-slate-400">
        Os filtros de modelo e tipo são combinados. Estornos fiscais e devoluções permanecem documentos próprios vinculados à nota original. Entradas importadas só podem ser incluídas em uma exportação personalizada.
      </p>
      {errors.documentTypes && (
        <p role="alert" className="text-[11px] text-red-600">{errors.documentTypes.message}</p>
      )}
    </section>

    <section className="mt-4 space-y-2">
      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Situação fiscal</h3>
      <Controller
        name="statuses"
        control={control}
        render={({ field }) => (
          <FiscalExportCheckboxGroup
            name="statuses"
            options={environmentStatuses.map((status) => ({
              value: status,
              label: fiscalExportStatusLabel(status),
            }))}
            value={field.value}
            onChange={field.onChange}
            disabled={accountingPurpose}
          />
        )}
      />
      {errors.statuses && (
        <p role="alert" className="text-[11px] text-red-600">{errors.statuses.message}</p>
      )}
    </section>

    <section className="mt-4 grid gap-2 sm:grid-cols-2">
      <Controller
        name="includeEvents"
        control={control}
        render={({ field }) => (
          <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
            <input
              type="checkbox"
              checked={field.value}
              onChange={field.onChange}
              disabled={accountingPurpose}
              className="mt-0.5 accent-blue-600"
            />
            <span>
              {accountingPurpose
                ? 'Incluir XMLs dos eventos de cancelamento e protocolos'
                : 'Incluir XMLs dos eventos fiscais registrados e protocolos'}{' '}
              {accountingPurpose && <strong>(obrigatório na contabilidade)</strong>}
            </span>
          </label>
        )}
      />
      <Controller
        name="includeReport"
        control={control}
        render={({ field }) => (
          <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
            <input
              type="checkbox"
              checked={field.value}
              onChange={field.onChange}
              className="mt-0.5 accent-blue-600"
            />
            <span>Incluir relatório de conferência Excel (.xlsx)</span>
          </label>
        )}
      />
    </section>
  </>
);
