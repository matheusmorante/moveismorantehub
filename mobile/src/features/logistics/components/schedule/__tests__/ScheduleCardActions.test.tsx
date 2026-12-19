import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Animated: {
    Value: vi.fn(function () {
      return { interpolate: vi.fn(() => ({})) };
    }),
  },
  View: ({ accessibilityLabel, children }: any) => React.createElement('div', { 'aria-label': accessibilityLabel }, children),
  Text: ({ children }: any) => React.createElement('span', null, children),
  TouchableOpacity: ({ testID: _testID, onPress, children, ...props }: any) =>
    React.createElement('button', { ...props, onClick: onPress }, children),
  StyleSheet: { create: (styles: unknown) => styles },
}));

vi.mock('react-native-svg', () => ({
  default: 'svg',
  Svg: 'svg',
  Path: 'path',
  Circle: 'circle',
  Rect: 'rect',
}));

vi.mock('lucide-react-native', () => ({
  ChevronDown: () => null,
  ChevronUp: () => null,
  MapPin: () => null,
  Clock: () => null,
  Play: () => null,
  Eye: () => null,
  Truck: () => null,
}));

vi.mock('../../../../components/shared/MobileDrill', () => ({
  MobileDrill: () => null,
}));

import { ScheduleCard } from '../ScheduleCard';
import { DeliveryRouteItem } from '../../../hooks/useDeliveryRoute';

describe('ScheduleCard - cartões compactos do cronograma', () => {
  const deliveryItem: DeliveryRouteItem = {
    id: 'del-1',
    orderId: 'ord-1',
    customerName: 'Cliente Teste',
    status: 'pending',
    periodLabel: '08:00 - 12:00',
    activityType: 'delivery',
    activityLabel: 'ENTREGA',
    activityColor: '#16a34a',
    activityBackgroundColor: '#dcfce7',
    itemsCount: 3,
    order: {
      id: 'ord-1',
      order_data: {
        customerData: { fullName: 'Cliente Teste' },
        shipping: { deliveryMethod: 'delivery' },
      },
    },
  };

  const assemblyItem: DeliveryRouteItem = {
    ...deliveryItem,
    id: 'ass-1',
    activityType: 'assistance',
    activityLabel: 'ASSISTÊNCIA',
    activityColor: '#d97706',
    activityBackgroundColor: '#fef3c7',
  };

  it('mostra o fluxo como etapa e situação, sem botão nem etiqueta ENTREGA', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard
        item={deliveryItem}
        onViewOrder={vi.fn()}
      />
    );

    expect(html).not.toContain('Preparação');
    expect(html).toContain('Agendada');
    expect(html).not.toContain('ENTREGA');
    expect(html).not.toContain('Iniciar fluxo operacional');
  });

  it('exibe Rascunho e oculta etapa ativa para venda em rascunho no cronograma', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard
        item={{
          ...deliveryItem,
          status: 'in_progress',
          order: { ...deliveryItem.order, status: 'draft' },
        }}
        onViewOrder={vi.fn()}
      />
    );

    expect(html).toContain('Rascunho');
    expect(html).not.toContain('Agendada');
    expect(html).not.toContain('Deslocamento');
  });

  it('mostra o endereço completo da operação no cartão', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard item={{ ...deliveryItem, fullAddress: 'Rua da Operação, 20, Curitiba', order: {
        ...deliveryItem.order,
        order_data: { customerData: { fullAddress: { street: 'Rua do Cliente' } }, shipping: {
          useCustomerAddress: false, deliveryAddress: { street: 'Rua da Operação', number: '20', city: 'Curitiba' },
        } },
      } }} onViewOrder={vi.fn()} />
    );
    expect(html).toContain('Rua da Operação, 20, Curitiba');
    expect(html).not.toContain('Rua do Cliente');
  });

  it('mantém o tipo de assistência sem botão de ação', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard
        item={assemblyItem}
        onViewOrder={vi.fn()}
      />
    );

    expect(html).toContain('ASSISTÊNCIA');
    expect(html).not.toContain('Abrir atividade');
  });

  it('mostra a etapa atual de uma entrega em deslocamento sem repetir um botão', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard
        item={{ ...deliveryItem, status: 'in_progress' }}
        onViewOrder={vi.fn()}
      />
    );

    expect(html).toContain('Deslocamento');
    expect(html).not.toContain('Iniciar fluxo operacional');
  });

  it('mostra os itens da operação com quantidade, variação e legenda de montagem', () => {
    const html = renderToStaticMarkup(
      <ScheduleCard
        item={{ ...deliveryItem, order: {
          ...deliveryItem.order,
          scheduleAppointment: { index: 1, total: 2 },
          order_data: {
            ...deliveryItem.order.order_data,
            handlingType: 'Montagem fora',
            items: [
              { id: 'armario', description: 'Armário', quantity: 2, material: 'MDF', color: 'Angelin', handlingType: 'Montagem no depósito' },
              { id: 'balcao', description: 'Balcão', quantity: 1, handlingType: 'Montagem no local' },
              { id: 'pia', description: 'Pia', quantity: 1 },
            ],
          },
        } }}
      />
    );

    expect(html).toContain('Itens do pedido');
    expect(html).toContain('4 unidades');
    expect(html).toContain('aria-label="2× Armário. MDF · Angelin. Montagem no depósito"');
    expect(html).toContain('aria-label="1× Balcão. Montagem fora"');
    expect(html).toContain('aria-label="1× Pia. Sem montagem"');
    for (const label of ['Montagem no depósito', 'Montagem fora', 'Sem montagem']) {
      expect(html).toContain(`<span>${label}</span>`);
    }
  });
});
