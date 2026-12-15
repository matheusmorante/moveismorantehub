import { matchesSearchText } from '@/pages/utils/textUtils';
import type { DateFilterConfig } from '../../../../App/Stock/InboundInvoices/components/InboundInvoicesHeader';
import type { InboundInvoice } from '../../types/inboundNfeTypes';
import {
  getCurrentYearMonthStr,
  getCurrentYearStr,
  getMonthDateBounds,
  getPreviousYearMonthStr,
  getPreviousYearStr,
  getYearDateBounds,
} from '../inboundInvoicesFilters';

const DATE_BOUNDS_RESOLVERS: Record<
  string,
  (config: DateFilterConfig) => { startDate: string | null; endDate: string | null }
> = {
  current_month: () => {
    const b = getMonthDateBounds(getCurrentYearMonthStr());
    return { startDate: b?.start ?? null, endDate: b?.end ?? null };
  },
  previous_month: () => {
    const b = getMonthDateBounds(getPreviousYearMonthStr());
    return { startDate: b?.start ?? null, endDate: b?.end ?? null };
  },
  current_year: () => {
    const b = getYearDateBounds(getCurrentYearStr());
    return { startDate: b?.start ?? null, endDate: b?.end ?? null };
  },
  previous_year: () => {
    const b = getYearDateBounds(getPreviousYearStr());
    return { startDate: b?.start ?? null, endDate: b?.end ?? null };
  },
  custom_month: (config) => {
    const b = getMonthDateBounds(config.customMonth || getCurrentYearMonthStr());
    return { startDate: b?.start ?? null, endDate: b?.end ?? null };
  },
  custom_range: (config) => {
    const startBounds = getMonthDateBounds(config.startMonth || getPreviousYearMonthStr());
    const endBounds = getMonthDateBounds(config.endMonth || getCurrentYearMonthStr());
    return { startDate: startBounds?.start ?? null, endDate: endBounds?.end ?? null };
  },
};

/** Resolve os limites de data inicial e final conforme o modo de filtro informado. */
export function resolveInboundInvoicesDateBounds(
  dateFilter?: DateFilterConfig
): { startDate: string | null; endDate: string | null } {
  if (!dateFilter) return { startDate: null, endDate: null };
  const resolver = DATE_BOUNDS_RESOLVERS[dateFilter.mode];
  return resolver ? resolver(dateFilter) : { startDate: null, endDate: null };
}

/** Filtra notas fiscais locais por janela de datas e termo de busca textual/numérica. */
export function filterLocalInboundInvoices(
  invoices: InboundInvoice[],
  {
    searchTerm,
    startDate,
    endDate,
    ignoreDateBounds = false,
  }: {
    searchTerm: string;
    startDate: string | null;
    endDate: string | null;
    ignoreDateBounds?: boolean;
  }
): InboundInvoice[] {
  let result = invoices;
  if (!ignoreDateBounds) {
    if (startDate) {
      result = result.filter((inv) => !inv.issuedAt || inv.issuedAt >= startDate);
    }
    if (endDate) {
      result = result.filter((inv) => !inv.issuedAt || inv.issuedAt <= endDate);
    }
  }
  if (searchTerm) {
    const cleanNum = searchTerm.replace(/\D/g, '');
    result = result.filter(
      (inv) =>
        matchesSearchText(inv.emitterName, searchTerm) ||
        Boolean(cleanNum && (inv.nfeKey || '').includes(cleanNum)) ||
        matchesSearchText(inv.nfeNumber, searchTerm)
    );
  }
  return result;
}
