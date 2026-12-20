// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AcademiaMorantePage from '../Index';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'test-user-academy' } }),
}));

describe('AcademiaMorantePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza o cabeçalho, progresso geral e todos os temas principais', () => {
    render(
      <MemoryRouter initialEntries={['/academia']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Academia Morante' })).toBeTruthy();
    expect(screen.getByText('Central de treinamento interno')).toBeTruthy();
    expect(screen.getByText('Progresso geral')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Integração e cultura da empresa/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Vendas/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Atendimento ao cliente/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Estoque e inventário/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Entregas/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Montagens/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Financeiro e fiscal/i })).toBeTruthy();
  });

  it('filtra temas e tópicos sem distinção de acentos', async () => {
    render(
      <MemoryRouter initialEntries={['/academia']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    const searchInput = screen.getByRole('searchbox');
    fireEvent.change(searchInput, { target: { value: 'crediario' } });

    await waitFor(() => {
      expect(screen.getByText('Crediário: módulo Fichas de crediário')).toBeTruthy();
    });
  });

  it('abre um tema com sumário lateral, permite concluir tópico e persiste o progresso', () => {
    render(
      <MemoryRouter initialEntries={['/academia']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Atendimento ao cliente/i }));

    expect(screen.getByLabelText('Sumário de Atendimento ao cliente')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Primeiro contato, saudação e gentileza' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar concluído' }));
    expect(screen.getByRole('button', { name: 'Concluído' })).toBeTruthy();

    const saved = window.localStorage.getItem('morante-academy-progress-v1:test-user-academy');
    expect(saved).toContain('atd-primeiro-contato');
  });

  it('exibe o exemplo resolvido de leitura pelo índice de slides sem exercícios ou respostas obrigatórias', () => {
    render(
      <MemoryRouter initialEntries={['/academia?tema=vendas&topico=ven-passo-a-passo']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Índice dos slides'));
    fireEvent.click(screen.getByRole('button', { name: /Um balcão para pia com entrega a 3,8 km/i }));

    expect(screen.getByLabelText('Exemplo resolvido')).toBeTruthy();
    expect(screen.getByText('Resultado')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('não exibe exemplo resolvido em tópicos sem exemplo vinculado', () => {
    render(
      <MemoryRouter initialEntries={['/academia?tema=atendimento-cliente&topico=atd-dando-olhadinha']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    expect(screen.queryByLabelText('Exemplo resolvido')).toBeNull();
  });

  it('renderiza fluxogramas visuais nos slides de processo', () => {
    render(
      <MemoryRouter initialEntries={['/academia?tema=vendas&topico=ven-passo-a-passo']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Fluxo completo da venda (5 etapas)')).toBeTruthy();
    expect(screen.getByText('Pedido finalizado?')).toBeTruthy();
    expect(screen.getByText('Status: Agendado')).toBeTruthy();
  });

  it('abre o modal de atualizações de regras e permite marcar todas como lidas', () => {
    render(
      <MemoryRouter initialEntries={['/academia']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Atualizações de regras/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(
      screen.getByText('Regras de maquininha (Stone vs Rede), Pix e juros do Senff'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }));
    expect(screen.getByText('Todas as atualizações foram lidas.')).toBeTruthy();
  });
});
