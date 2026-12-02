// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expandOrderAppointments } from '../../../../../../shared-utils/orders/orderAppointmentOccurrences';
import { presentOperationCardItems } from '../../../../../../shared-utils/orders/operationCardItems';
import { CardItemsList } from '../ScheduleCardView/components/CardItemsList';

afterEach(cleanup);

describe('Itens do card da Agenda', () => {
  it('mostra quantidades e manuseios da operação e uma legenda com as cores usadas', () => {
    const [operation] = expandOrderAppointments({
      id: 'order',
      shipping: { scheduling: { appointments: [{
        id: 'operation',
        itemIds: ['armario', 'balcao', 'pia'],
        itemQuantities: { armario: 2 },
        itemHandlings: { armario: { handlingType: 'Na caixa > Montagem no local da entrega' } },
      }] } },
      items: [
        { id: 'armario', description: 'ARMÁRIO AÉREO 100% MDF ANGELIN', quantity: 5, variationLabel: '100% MDF · Angelin', handlingType: 'Sem montagem' },
        { id: 'balcao', description: 'Balcão', quantity: 1, handlingType: 'Na caixa > Montagem no depósito > Entregue montado' },
        { id: 'pia', description: 'Pia', quantity: 1, handlingType: 'Na caixa > Montagem por conta do cliente' },
        { id: 'mesa', description: 'Mesa de outra operação', quantity: 1 },
      ],
    });

    render(<CardItemsList content={presentOperationCardItems(operation.items)} />);

    const panel = within(screen.getByRole('region', { name: 'Itens do pedido' }));
    const itemList = within(panel.getByRole('list', { name: '' }));
    expect(itemList.getAllByRole('listitem')).toHaveLength(3);
    expect(itemList.getByText('Armário Aéreo')).toBeTruthy();
    expect(itemList.getByText('2×')).toBeTruthy();
    expect(itemList.getByText('100% MDF · Angelin')).toBeTruthy();
    expect(itemList.queryByText('Mesa de outra operação')).toBeNull();
    expect(panel.getByText('4 unidades')).toBeTruthy();
    expect(within(panel.getByRole('list', { name: 'Legenda de montagem' })).getAllByRole('listitem')
      .map((entry) => entry.textContent)).toEqual(['Montagem no depósito', 'Montagem fora', 'Sem montagem']);
  });

  it('respeita a configuração de manuseio e deixa os itens de devolução na cor neutra', () => {
    const items = [{ name: 'Balcão', handling_type: 'Serviço no destino' }];
    const handlingOptions = [{ label: 'Serviço no destino', isAssemblyOutside: true, includeInAssemblySchedule: true }];
    expect(presentOperationCardItems(items, { handlingOptions }).legend).toEqual(['outside']);
    expect(presentOperationCardItems(items, { handlingOptions, isReturn: true }).legend).toEqual(['none']);
  });
});
