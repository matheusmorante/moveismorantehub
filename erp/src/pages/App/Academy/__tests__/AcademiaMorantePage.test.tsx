// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

    const topic = within(screen.getByRole('article', { name: 'Primeiro contato, saudação e gentileza' }));
    fireEvent.click(topic.getByRole('button', { name: 'Marcar concluído' }));
    expect(topic.getByRole('button', { name: 'Concluído' })).toBeTruthy();

    const saved = window.localStorage.getItem('morante-academy-progress-v1:test-user-academy');
    expect(saved).toContain('atd-primeiro-contato');
  });

  it('exibe o exemplo resolvido na leitura contínua e permite ir até ele pelo índice', () => {
    render(
      <MemoryRouter initialEntries={['/academia?tema=vendas&topico=ven-passo-a-passo']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    const topic = within(screen.getByRole('article', { name: 'As cinco etapas de uma venda' }));
    expect(topic.getByLabelText('Exemplo resolvido')).toBeTruthy();
    fireEvent.click(topic.getByText('Neste tópico'));
    fireEvent.click(topic.getByRole('button', { name: /Um balcão para pia com entrega a 3,8 km/i }));
    expect(topic.getByText('Resultado')).toBeTruthy();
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

  it('renderiza fluxogramas nas seções de processo', () => {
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

  it('exibe as regras da etapa comercial e da conclusão do Multicrediário no tópico de crediário', () => {
    render(
      <MemoryRouter initialEntries={['/academia?tema=vendas&topico=ven-crediario']}>
        <AcademiaMorantePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Como preencher a etapa comercial no Multicrediário' })).toBeTruthy();
    expect(screen.getByText('Nome referência (atendente que está vendendo)')).toBeTruthy();
    expect(screen.getByText('Número / Telefone referência (atendente que está vendendo)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Como ler o resultado da análise e o limite mensal' })).toBeTruthy();
    expect(screen.getByText(/Cadastro Aprovado com Sucesso/i)).toBeTruthy();
    expect(screen.getByText(/2\.176,55.*teto mensal/i)).toBeTruthy();
  });
});
