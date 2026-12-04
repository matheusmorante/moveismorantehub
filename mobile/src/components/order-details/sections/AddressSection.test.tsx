import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  View: ({ children }: any) => React.createElement('div', null, children),
  Text: ({ children }: any) => React.createElement('span', null, children),
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock('lucide-react-native', () => ({
  AlertCircle: () => null, Calendar: () => null, Clock: () => null,
  MapPin: () => null, Navigation: () => null, Store: () => null,
}));
vi.mock('./SectionCard', () => ({
  SectionCard: ({ children }: any) => React.createElement('div', null, children),
  SectionHeader: ({ title }: any) => React.createElement('h3', null, title),
}));

import { AddressSection } from './AddressSection';

describe('endereço nos detalhes da operação', () => {
  const customer = { fullAddress: { street: 'Rua do Cliente', number: '10', city: 'Colombo', observation: 'Cliente' } };

  it('mostra o destino e a observação da operação', () => {
    const html = renderToStaticMarkup(<AddressSection customer={customer} order={{}} schedule={{}}
      shipping={{ useCustomerAddress: false, deliveryAddress: {
        street: 'Rua da Operação', number: '20', city: 'Curitiba', observation: 'Portão azul',
      } }} />);
    expect(html).toContain('Rua da Operação, 20 - Curitiba');
    expect(html).toContain('Portão azul');
    expect(html).not.toContain('Rua do Cliente');
  });

  it('usa o endereço do cliente quando ele foi escolhido', () => {
    const html = renderToStaticMarkup(<AddressSection customer={customer} order={{}} schedule={{}}
      shipping={{ useCustomerAddress: true, deliveryAddress: { street: 'Rua Antiga' } }} />);
    expect(html).toContain('Rua do Cliente, 10 - Colombo');
    expect(html).not.toContain('Rua Antiga');
  });

  it('informa a ausência do destino alternativo sem substituir pelo endereço do cliente', () => {
    const html = renderToStaticMarkup(<AddressSection customer={customer} order={{}} schedule={{}}
      shipping={{ useCustomerAddress: false }} />);
    expect(html).toContain('Endereço não informado');
    expect(html).not.toContain('Rua do Cliente');
  });
});
