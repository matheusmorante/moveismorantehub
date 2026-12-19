import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  View: ({ children }: any) => React.createElement('div', null, children),
  Text: ({ children }: any) => React.createElement('span', null, children),
  TouchableOpacity: ({ children, onPress, accessibilityLabel, disabled }: any) =>
    React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel, disabled }, children),
  StyleSheet: { create: (styles: any) => styles },
}));
vi.mock('lucide-react-native', () => ({
  CreditCard: () => null,
  PlusCircle: () => null,
  CheckCircle2: () => null,
  CircleDollarSign: () => null,
}));
vi.mock('../../../../../components/shared/CurrencyInput', () => ({
  CurrencyInput: ({ disabled }: any) => React.createElement('input', { disabled, readOnly: true }),
}));

import { DeliveryPaymentSection } from '../DeliveryPaymentSection';

describe('pagamentos da entrega', () => {
  it('exibe a taxa e o total do Senff registrados na venda', () => {
    const html = renderToStaticMarkup(
      <DeliveryPaymentSection
        payments={[{
          method: 'Senff - Cartão de Crédito 10x',
          amount: 100,
          fee: 13.1,
          feeType: 'percentage',
          status: 'Pendente',
        }]}
        onChange={vi.fn()}
        isDarkMode={false}
      />
    ).replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ');

    expect(html).toContain('Senff - Cartão de Crédito 10x');
    expect(html).toContain('13,10%');
    expect(html).toContain('13,10');
    expect(html).toContain('113,10');
  });

  it('preserva o valor e a forma Senff durante a entrega e orienta a edição no ERP', () => {
    const html = renderToStaticMarkup(
      <DeliveryPaymentSection
        payments={[{
          method: 'Senff - Cartão de Crédito 10x',
          amount: 100,
          fee: 13.1,
          feeType: 'percentage',
          installments: 10,
          status: 'Pendente',
        }]}
        onChange={vi.fn()}
        isDarkMode={false}
      />
    );
    expect(html).toMatch(/aria-label="Forma de pagamento Senff - Cartão de Crédito 10x" disabled=""/);
    expect(html).toContain('<input disabled=""');
    expect(html).toContain('ajuste o pedido no ERP');
  });
});
