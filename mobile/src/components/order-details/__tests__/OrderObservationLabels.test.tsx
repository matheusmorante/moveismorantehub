import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  StyleSheet: { create: (styles: unknown) => styles },
  Text: ({ children, ...props }: any) => React.createElement('span', props, children),
  View: ({ children, ...props }: any) => React.createElement('div', props, children),
}));

vi.mock('lucide-react-native', () => ({
  AlertCircle: () => null,
}));

import {
  buildOrderObservations,
  OrderObservationLabels,
} from '../OrderObservationLabels';

describe('OrderObservationLabels — Avisos importantes de venda e assistência no mobile', () => {
  it('inclui avisos estruturados da assistência no mesmo formato da venda sem duplicar nem vazar opções marcadas como Não', () => {
    const observations = buildOrderObservations({
      order_type: 'assistance',
      observation: 'Levar calço',
      order_data: {
        orderType: 'assistance',
        observation: 'Levar calço',
        customerData: {
          observation: 'Cliente trabalha até 13h',
        },
        shipping: {
          callBeforeDelivery: true,
          bringCardMachine: false,
          callOnArrival: true,
          notices: {
            callBeforeDelivery: true,
            bringCardMachine: false,
            callOnArrival: true,
            instructions:
              'Ligar antes da entrega\nLigar ao chegar\nLevar calço\nPortão branco',
          },
          deliveryAddress: {
            observation: 'Casa dos fundos',
          },
        },
      },
    });

    const texts = observations.map((item) => item.text);
    expect(texts).toEqual([
      'Levar calço',
      'Ligar antes da entrega',
      'Ligar ao chegar',
      'Portão branco',
      'Casa dos fundos',
      'Cliente trabalha até 13h',
    ]);
    expect(texts).not.toContain('Levar máquina de cartão');

    const html = renderToStaticMarkup(
      React.createElement(OrderObservationLabels, { observations, dark: false }),
    );
    expect(html).toContain('Avisos importantes sobre o pedido');
    expect(html).toContain('Ligar antes da entrega');
    expect(html).toContain('Portão branco');
  });

  it('extrai avisos de operação projetada da venda no mobile', () => {
    const observations = buildOrderObservations({
      order_type: 'sale',
      order_data: {
        shipping: {
          operationNotices: {
            callBeforeDelivery: false,
            bringCardMachine: true,
            callOnArrival: true,
            instructions: 'Levar máquina de cartão\nLigar ao chegar\nSubir escada',
          },
        },
      },
    });

    expect(observations.map((item) => item.text)).toEqual([
      'Levar máquina de cartão',
      'Ligar ao chegar',
      'Subir escada',
    ]);
  });
});
