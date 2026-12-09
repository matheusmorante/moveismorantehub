// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeliveryOrderCard } from './DeliveryOrderCard';

vi.mock('@/pages/utils/settingsService', () => ({ getSettings: () => ({}) }));
vi.mock('./CardItemsList', () => ({ CardItemsList: () => null }));
vi.mock('./CardLinkedOrderOverlay', () => ({ CardLinkedOrderOverlay: () => null }));

afterEach(cleanup);

const makeOrder = (status: string, operationIndex?: number) => ({
  id: 'sale-draft',
  orderType: 'sale',
  status,
  deliveryStatus: status === 'draft' ? 'in_transit' : undefined,
  date: '2026-12-08',
  customerData: { fullName: 'Cliente' },
  items: [],
  shipping: {
    deliveryMethod: 'delivery',
    scheduling: {
      date: '2026-12-08',
      time: '09:00',
      type: 'fixed',
      alternatives: [],
      appointments: [],
    },
  },
  ...(operationIndex ? { scheduleAppointment: { index: operationIndex, total: 2 } } : {}),
}) as any;

describe('status de venda nos cartões da agenda', () => {
  it('mostra Rascunho uma vez no cabeçalho e esconde status das operações', () => {
    render(
      <>
        <DeliveryOrderCard order={makeOrder('draft', 1)} index={0} onOrderClick={vi.fn()} />
        <DeliveryOrderCard order={makeOrder('draft', 2)} index={1} onOrderClick={vi.fn()} />
      </>,
    );

    expect(screen.getAllByRole('status', { name: 'Status da venda: Rascunho' })).toHaveLength(1);
    expect(screen.getAllByText('Rascunho')).toHaveLength(1);
    expect(screen.queryByText('Agendado')).toBeNull();
    expect(screen.queryByText('Atendido')).toBeNull();
    expect(screen.queryByRole('status', { name: /Etapa atual:/ })).toBeNull();
  });

  it('continua mostrando o status em venda cadastrada', () => {
    render(<DeliveryOrderCard order={makeOrder('scheduled')} index={0} onOrderClick={vi.fn()} />);

    expect(screen.getByText('Agendado')).toBeTruthy();
    expect(screen.queryByText('Rascunho')).toBeNull();
  });
});
