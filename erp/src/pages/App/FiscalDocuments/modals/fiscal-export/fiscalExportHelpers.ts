import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns';
import type {
  FiscalExportDocumentType,
  FiscalExportFilters,
  FiscalExportFormValues,
  FiscalExportModel,
  FiscalExportStatus,
} from '../../types/fiscalExport.types';

export const FISCAL_EXPORT_MODEL_OPTIONS: Array<{ value: FiscalExportModel; label: string }> = [
  { value: '55', label: 'NF-e · modelo 55' },
  { value: '65', label: 'NFC-e · modelo 65' },
];

export const FISCAL_EXPORT_DOCUMENT_TYPE_OPTIONS: Array<{
  value: FiscalExportDocumentType;
  label: string;
}> = [
  { value: 'outbound', label: 'Saída original' },
  { value: 'estorno', label: 'Estorno fiscal' },
  { value: 'return', label: 'Devolução fiscal' },
  { value: 'inbound', label: 'Nota fiscal de entrada importada' },
];

export function currentMonthBounds() {
  const today = new Date();
  return {
    start: format(startOfMonth(today), 'yyyy-MM-dd'),
    end: format(endOfMonth(today), 'yyyy-MM-dd'),
  };
}

export function previousMonthBounds() {
  const previous = subMonths(new Date(), 1);
  return {
    start: format(startOfMonth(previous), 'yyyy-MM-dd'),
    end: format(endOfMonth(previous), 'yyyy-MM-dd'),
  };
}

export function createDefaultFiscalExportValues(): FiscalExportFormValues {
  const { start, end } = currentMonthBounds();
  return {
    purpose: 'accounting',
    period: 'this_month',
    periodStart: start,
    periodEnd: end,
    environment: '1',
    models: ['55', '65'],
    documentTypes: ['outbound', 'estorno', 'return'],
    statuses: ['autorizada'],
    includeEvents: true,
    includeReport: true,
  };
}

export function buildFiscalExportFilters(values: FiscalExportFormValues): FiscalExportFilters {
  return {
    purpose: values.purpose,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    environment: Number(values.environment) as 1 | 2,
    models: values.models,
    documentTypes: values.documentTypes,
    statuses: values.statuses,
    includeEvents: values.includeEvents,
    includeReport: values.includeReport,
  };
}

export function fiscalExportStatusLabel(status: FiscalExportStatus): string {
  switch (status) {
    case 'autorizada':
      return 'Autorizadas';
    case 'homologada':
      return 'Homologadas';
    case 'cancelada':
      return 'Canceladas';
    case 'denegada':
      return 'Denegadas';
    case 'rejeitada':
      return 'Rejeitadas · auditoria';
  }
}

export function fiscalExportDocumentTypeLabel(type: FiscalExportDocumentType): string {
  switch (type) {
    case 'outbound':
      return 'Saídas originais';
    case 'estorno':
      return 'Estornos fiscais';
    case 'return':
      return 'Devoluções fiscais';
    case 'inbound':
      return 'Entradas importadas';
  }
}
