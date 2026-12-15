import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import KpiRow from './KpiRow';

describe('KpiRow', () => {
  it('mostra quatro indicadores sem lucro, margem ou CMV e mantém os valores em uma linha', () => {
    const markup = renderToStaticMarkup(
      <KpiRow
        stats={{
          totalSales: 1234,
          saleCount: 4,
          avgTicket: 308.5,
          paidTrafficSalesValue: 234,
        }}
        prevStats={{
          totalSales: 1000,
          saleCount: 3,
          avgTicket: 333.33,
          paidTrafficSalesValue: 100,
        }}
      />,
    );

    const normalizedMarkup = markup.replace(/\u00a0/g, ' ');
    expect(normalizedMarkup).toContain('R$ 1.234,00');
    expect(normalizedMarkup).toContain('R$ 234,00');
    expect(markup).toContain('>4</h3>');
    expect(normalizedMarkup).toContain('R$ 308,50');
    expect(markup).toContain('whitespace-nowrap');
    expect(markup.match(/id="kpi-/g)).toHaveLength(4);
    expect(markup).not.toContain('kpi-lucro');
    expect(markup).not.toContain('kpi-margem');
    expect(markup).not.toContain('kpi-cmv');
    expect(normalizedMarkup).not.toContain('Lucro Bruto');
    expect(normalizedMarkup).not.toContain('Margem Bruta');
    expect(normalizedMarkup).not.toContain('>CMV<');
    expect(markup).not.toContain('kpi-faturamento-diario');
  });

  it('oculta o cartão Faturamento Diário quando o período tem apenas 1 dia', () => {
    const markup = renderToStaticMarkup(
      <KpiRow
        stats={{
          totalSales: 1000,
          saleCount: 2,
          avgTicket: 500,
          paidTrafficSalesValue: 0,
        }}
        prevStats={{
          totalSales: 800,
          saleCount: 2,
          avgTicket: 400,
          paidTrafficSalesValue: 0,
        }}
        periodDays={1}
        prevPeriodDays={1}
      />,
    );

    expect(markup.match(/id="kpi-/g)).toHaveLength(4);
    expect(markup).not.toContain('kpi-faturamento-diario');
    expect(markup).not.toContain('Faturamento Diário');
  });

  it('exibe Faturamento Diário com média e tendência na escala semanal e períodos maiores', () => {
    const markup = renderToStaticMarkup(
      <KpiRow
        stats={{
          totalSales: 7000,
          saleCount: 14,
          avgTicket: 500,
          paidTrafficSalesValue: 1400,
        }}
        prevStats={{
          totalSales: 3500,
          saleCount: 7,
          avgTicket: 500,
          paidTrafficSalesValue: 700,
        }}
        periodDays={7}
        prevPeriodDays={7}
      />,
    );

    const normalizedMarkup = markup.replace(/\u00a0/g, ' ');
    expect(markup.match(/id="kpi-/g)).toHaveLength(5);
    expect(markup).toContain('id="kpi-faturamento-diario"');
    expect(normalizedMarkup).toContain('Faturamento Diário');
    expect(normalizedMarkup).toContain('R$ 1.000,00');
    expect(normalizedMarkup).toContain('Média de 7 dias');
    expect(normalizedMarkup).toContain('100.0%');
    expect(markup).toContain('xl:grid-cols-5');
  });

  it('compara médias diárias considerando o número de dias de cada janela', () => {
    const markup = renderToStaticMarkup(
      <KpiRow
        stats={{
          totalSales: 31000,
          saleCount: 31,
          avgTicket: 1000,
          paidTrafficSalesValue: 0,
        }}
        prevStats={{
          totalSales: 30000,
          saleCount: 30,
          avgTicket: 1000,
          paidTrafficSalesValue: 0,
        }}
        periodDays={31}
        prevPeriodDays={30}
      />,
    );

    const normalizedMarkup = markup.replace(/\u00a0/g, ' ');
    expect(normalizedMarkup).toContain('Média de 31 dias');
    // 31000 / 31 === 1000 e 30000 / 30 === 1000 => variação 0.0%
    expect(normalizedMarkup).toContain('0.0%');
  });
});
