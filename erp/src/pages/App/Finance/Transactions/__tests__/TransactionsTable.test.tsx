// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransactionsTable } from '../TransactionsTable';
import type { FinancialTransaction } from '../../../../types/finance.type';

const transaction: FinancialTransaction = {
  id: '12345678-abcd', transaction_number: 1, type: 'expense', amount: 120, date: '2026-12-10',
  description: 'Compra de material', payment_method: 'PIX', category_id: 'cat', category_name: 'Materiais', status: 'ACTIVE',
};

const props = () => ({
  transactions: [transaction], categoriesById: new Map(), getCategoryParentName: () => 'Despesas', isAdmin: true,
  formatCurrency: (value: number) => `R$ ${value}`, formatToBRDate: () => '10/12/2026',
  onSelectTransaction: vi.fn(), onEditTransaction: vi.fn(), onReverseTransaction: vi.fn(), onDeleteTransaction: vi.fn(),
  page: 1, onPageChange: vi.fn(), totalCount: 1, loading: false, loadError: null,
});

afterEach(cleanup);

describe('lista responsiva de movimentações', () => {
  it('mostra os dados uma vez e mantém as ações de cada movimentação', () => {
    const callbacks = props();
    const { container } = render(<TransactionsTable {...callbacks} />);
    expect(screen.getAllByText('Compra de material')).toHaveLength(1);
    expect(screen.getByText('00001')).toBeTruthy();
    expect(screen.getByText('Despesas · Materiais')).toBeTruthy();
    expect(screen.getByText(/10\/12\/2026/)).toBeTruthy();
    expect(screen.getByText('PIX')).toBeTruthy();
    expect(container.querySelector('.overflow-x-auto')).toBeNull();

    const clickMenuAction = (label: string) => {
      fireEvent.click(screen.getByRole('button', { name: /Ações da movimentação/ }));
      fireEvent.click(screen.getByRole('button', { name: label }));
    };

    expect(screen.queryByRole('button', { name: 'Detalhes' })).toBeNull();
    clickMenuAction('Detalhes');
    clickMenuAction('Editar');
    clickMenuAction('Estornar');
    clickMenuAction('Excluir');
    expect(callbacks.onSelectTransaction).toHaveBeenCalledWith(transaction);
    expect(callbacks.onEditTransaction).toHaveBeenCalledWith(transaction);
    expect(callbacks.onReverseTransaction).toHaveBeenCalledWith(transaction);
    expect(callbacks.onDeleteTransaction).toHaveBeenCalledWith(transaction);
  });

  it('mantém a restrição de estorno para não administradores e itens estornados', () => {
    const callbacks = props();
    const { rerender } = render(<TransactionsTable {...callbacks} isAdmin={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Ações da movimentação/ }));
    expect(screen.queryByRole('button', { name: 'Estornar' })).toBeNull();
    rerender(<TransactionsTable {...callbacks} transactions={[{ ...transaction, status: 'REVERSED' }]} />);
    expect(screen.queryByRole('button', { name: 'Estornar' })).toBeNull();
  });
});
