import type { InboundInvoice } from '../../types/inboundNfeTypes';
import type { DateFilterConfig } from '../../../../App/Stock/InboundInvoices/components/InboundInvoicesHeader';
import { matchesSearchText } from '@/pages/utils/textUtils';
import {
  getCurrentYearMonthStr,
  getCurrentYearStr,
  getMonthDateBounds,
  getPreviousYearMonthStr,
  getPreviousYearStr,
  getYearDateBounds,
} from '../inboundDateUtils';

const SINGLE_PERIOD_BOUNDS: Record<
  Exclude<DateFilterConfig['mode'], 'custom_month' | 'custom_range'>,
  (cfg: DateFilterConfig) => { start: string; end: string } | null
> = {
  current_month: () => getMonthDateBounds(getCurrentYearMonthStr()),
  previous_month: () => getMonthDateBounds(getPreviousYearMonthStr()),
  current_year: () => getYearDateBounds(getCurrentYearStr()),
  previous_year: () => getYearDateBounds(getPreviousYearStr()),
};

export const resolveInboundDateFilterBounds = (
  dateFilter?: DateFilterConfig
): { startDate: string | null; endDate: string | null } => {
  if (!dateFilter) return { startDate: null, endDate: null };

  if (dateFilter.mode === 'custom_range') {
    const startBounds = getMonthDateBounds(dateFilter.startMonth || getPreviousYearMonthStr());
    const endBounds = getMonthDateBounds(dateFilter.endMonth || getCurrentYearMonthStr());
    return {
      startDate: startBounds?.start || null,
      endDate: endBounds?.end || null,
    };
  }

  const bounds =
    dateFilter.mode === 'custom_month'
      ? getMonthDateBounds(dateFilter.customMonth || getCurrentYearMonthStr())
      : SINGLE_PERIOD_BOUNDS[dateFilter.mode]?.(dateFilter) || null;

  return {
    startDate: bounds?.start || null,
    endDate: bounds?.end || null,
  };
};

interface FilterLocalInboundInvoicesParams {
  startDate: string | null;
  endDate: string | null;
  searchTerm: string;
  ignoreDateFilter?: boolean;
}

export const filterLocalInboundInvoices = (
  invoices: InboundInvoice[],
  { startDate, endDate, searchTerm, ignoreDateFilter = false }: FilterLocalInboundInvoicesParams
): InboundInvoice[] => {
  let result = invoices;

  if (!ignoreDateFilter) {
    if (startDate) {
      result = result.filter((inv) => !inv.issuedAt || inv.issuedAt >= startDate);
    }
    if (endDate) {
      result = result.filter((inv) => !inv.issuedAt || inv.issuedAt <= endDate);
    }
  }

  if (searchTerm) {
    const cleanNumLocal = searchTerm.replace(/\D/g, '');
    result = result.filter(
      (inv) =>
        matchesSearchText(inv.emitterName, searchTerm) ||
        Boolean(cleanNumLocal && (inv.nfeKey || '').includes(cleanNumLocal)) ||
        matchesSearchText(inv.nfeNumber, searchTerm)
    );
  }

  return result;
};
