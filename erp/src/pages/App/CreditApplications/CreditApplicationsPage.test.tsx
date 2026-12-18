// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreditApplicationsPage from './index';
import { deleteCreditApplication, listCreditApplications, readCreditApplication } from './creditApplicationService';
import { emptyCreditApplication } from './creditApplicationModel';

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'operador', role: 'administrator' } }) }));
vi.mock('@/pages/utils/auth/permissionService', () => ({ canPerform: () => true }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('./creditApplicationService', () => ({
  CREDIT_PAGE_SIZE: 15,
  listCreditApplications: vi.fn(), readCreditApplication: vi.fn(), deleteCreditApplication: vi.fn(), saveCreditApplication: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(listCreditApplications).mockResolvedValue({ rows: [{ id: 'ficha-1', full_name: 'Pessoa Exemplo', phone_1: '11999990000', phone_2: '', created_at: '2026-12-10T12:00:00Z' }], total: 1 });
  vi.mocked(readCreditApplication).mockResolvedValue({ ...emptyCreditApplication, id: 'ficha-1', full_name: 'Pessoa Exemplo', created_at: '2026-12-10T12:00:00Z', has_bank_account: null });
  vi.mocked(deleteCreditApplication).mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('lista de fichas de crediário', () => {
  it('consulta por nome ou telefone, abre detalhes e confirma a exclusão', async () => {
    render(<CreditApplicationsPage />);
    expect(await screen.findByText('Pessoa Exemplo')).toBeTruthy();
    expect(screen.getByText('11999990000')).toBeTruthy();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    fireEvent.click(screen.getByLabelText('Opções das fichas de crediário'));
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link do formulário' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/ficha-crediario`));
    fireEvent.change(screen.getByLabelText('Buscar pelo nome ou telefone'), { target: { value: '1199999' } });
    await waitFor(() => expect(listCreditApplications).toHaveBeenCalledWith('1199999', 1, expect.any(AbortSignal)));
    fireEvent.click(screen.getByText('Pessoa Exemplo'));
    await waitFor(() => expect(readCreditApplication).toHaveBeenCalledWith('ficha-1'));
    expect(await screen.findByDisplayValue('Pessoa Exemplo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar formulário' }));
    fireEvent.click(screen.getByLabelText('Ações da ficha de Pessoa Exemplo'));
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(await screen.findByRole('button', { name: 'Salvar ficha' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar formulário' }));
    fireEvent.click(screen.getByLabelText('Ações da ficha de Pessoa Exemplo'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' }).at(-1)!);
    expect(screen.getByText('Excluir ficha?')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' }).at(-1)!);
    await waitFor(() => expect(deleteCreditApplication).toHaveBeenCalledWith('ficha-1'));
  });
});
