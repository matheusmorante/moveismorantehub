import { describe, expect, it } from 'vitest';
import { adjacentFinancialMonths, financialMonthChoices, financialMonthRange } from '../../../../../../../shared-utils/financialMonths';

describe('meses das movimentações', () => {
  it('mantém o mês atual vazio e pula meses vazios ou futuros', () => {
    const months = financialMonthChoices(['2025-11-01', '2026-02-01', '2026-02-20', '2026-05-01'], '2026-04');
    expect(months).toEqual(['2025-11', '2026-02', '2026-04']);
    expect(adjacentFinancialMonths(months, '2026-04')).toEqual({ previous: '2026-02', next: null });
    expect(adjacentFinancialMonths(months, '2026-02')).toEqual({ previous: '2025-11', next: '2026-04' });
    expect(adjacentFinancialMonths(months, '2025-11')).toEqual({ previous: null, next: '2026-02' });
  });

  it('calcula o último dia inclusive em fevereiro e na virada do ano', () => {
    expect(financialMonthRange('2024-02')).toEqual({ startDate: '2024-02-01', endDate: '2024-02-29' });
    expect(financialMonthRange('2026-12')).toEqual({ startDate: '2026-12-01', endDate: '2026-12-31' });
  });
});
