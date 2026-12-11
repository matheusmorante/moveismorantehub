import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  View: 'div',
  Text: ({ children }: any) => <span>{children}</span>,
  TouchableOpacity: ({ children, accessibilityLabel, disabled, onPress }: any) => (
    <button aria-label={accessibilityLabel} disabled={disabled} onClick={onPress}>{children}</button>
  ),
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock('lucide-react-native', () => ({ ChevronLeft: () => null, ChevronRight: () => null }));

import { MonthCarouselSelector } from '../../../mobile/src/features/finance/components/transactions/MonthCarouselSelector';

afterEach(cleanup);

describe('seletor de mês no aplicativo', () => {
  it('seleciona o mês anterior disponível e não avança além do atual', () => {
    const onMonthChange = vi.fn();
    render(<MonthCarouselSelector selectedYear={2026} selectedMonth={12} previousMonth="2026-09" nextMonth={null} loading={false} error={false} onRetry={vi.fn()} onMonthChange={onMonthChange} />);
    expect(screen.getByText('Dezembro 2026')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Setembro 2026' }));
    expect(onMonthChange).toHaveBeenCalledWith(2026, 9);
  });

  it('oferece nova tentativa quando não consegue carregar os meses', () => {
    const onRetry = vi.fn();
    render(<MonthCarouselSelector selectedYear={2026} selectedMonth={12} previousMonth="2026-09" nextMonth={null} loading={false} error onRetry={onRetry} onMonthChange={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Mês anterior' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText(/Toque para tentar novamente/));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
