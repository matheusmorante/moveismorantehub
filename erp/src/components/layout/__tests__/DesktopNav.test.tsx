// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DesktopNav from '../DesktopNav';
import { useAuth } from '../../../context/AuthContext';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../../shared/NotificationBell', () => ({
  default: () => <button type="button" aria-label="Notificações" />,
}));

describe('DesktopNav Component', () => {
  const setActiveMenu = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as any).mockReturnValue({
      profile: {
        id: 'user-admin',
        role: 'administrator',
      },
      isAdmin: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza o link principal do Dashboard', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ambientes 2D/3D' }).getAttribute('href')).toBe('/ambientes');
  });

  it('abre o menu de vendas ao interagir e exibe todos os itens inclusive NF de saída diretamente sem tópico', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu="salesOrder" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Vendas').length).toBeGreaterThan(0);
    expect(screen.getByText('Fichas de crediário')).toBeTruthy();
    expect(screen.getByText('Orçamentos')).toBeTruthy();
    expect(screen.getByText('Assistências')).toBeTruthy();
    expect(screen.getByText('Devoluções')).toBeTruthy();
    expect(screen.getByText('NF de saída')).toBeTruthy();
    expect(screen.queryByText('Operação')).toBeNull();
    expect(screen.queryByText('Fiscal')).toBeNull();
  });

  it('ativa o menu de vendas na rota de NF de saída', () => {
    render(
      <MemoryRouter initialEntries={['/fiscal-documents']}>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(setActiveMenu).toHaveBeenCalledWith('salesOrder');
  });

  it('destaca somente fichas de crediário na sua rota', () => {
    render(
      <MemoryRouter initialEntries={['/credit-applications']}>
        <DesktopNav activeMenu="salesOrder" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );
    expect(screen.getByText('Fichas de crediário').closest('a')?.getAttribute('aria-current')).toBe('page');
    const saleLink = screen.getAllByText('Vendas').map((element) => element.closest('a')).find(Boolean);
    expect(saleLink?.getAttribute('aria-current')).toBeNull();
    expect(setActiveMenu).toHaveBeenCalledWith('salesOrder');
  });

  it('mostra os itens de marketing e financeiro diretamente quando há no máximo um tópico', () => {
    const { rerender } = render(
      <MemoryRouter>
        <DesktopNav activeMenu="marketing" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Elementos do site')).toBeTruthy();
    expect(screen.getByText('Modelos de imagem')).toBeTruthy();
    expect(screen.queryByText('Criação')).toBeNull();

    rerender(
      <MemoryRouter>
        <DesktopNav activeMenu="finance" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Movimentações')).toBeTruthy();
    expect(screen.getByText('Configurações')).toBeTruthy();
    expect(screen.queryByText('Operação')).toBeNull();
  });

  it('exibe os itens de produtos diretamente em uma única camada sem tópicos', () => {
    const { rerender } = render(
      <MemoryRouter>
        <DesktopNav activeMenu="products" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Cadastros')).toBeTruthy();
    expect(screen.getByText('Campanhas')).toBeTruthy();
    expect(screen.getByText('Características')).toBeTruthy();
    expect(screen.getByText('Ambientes e categorias')).toBeTruthy();
    expect(screen.getByText('Conciliação de fornecedores')).toBeTruthy();
    expect(screen.getByText('Sincronizar Catálogo')).toBeTruthy();
    expect(screen.queryByText('Catálogo')).toBeNull();
    expect(screen.queryByText('Integração')).toBeNull();

    (useAuth as any).mockReturnValue({
      profile: {
        id: 'user-stockist',
        role: 'stockist',
      },
      isAdmin: false,
    });

    rerender(
      <MemoryRouter>
        <DesktopNav activeMenu="products" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Cadastros')).toBeTruthy();
    expect(screen.queryByText('Catálogo')).toBeNull();
    expect(screen.queryByText('Integração')).toBeNull();
  });

  it('exibe os itens de estoque diretamente em uma única camada sem tópicos nem NF de saída', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu="stock" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Movimentações')).toBeTruthy();
    expect(screen.getByText('Inventário')).toBeTruthy();
    expect(screen.getByText('Recebimentos')).toBeTruthy();
    expect(screen.getByText('NF de entrada')).toBeTruthy();
    expect(screen.getByText('Pedidos de compra')).toBeTruthy();
    expect(screen.getByText('Fornecedores')).toBeTruthy();
    expect(screen.getByText('Identificação')).toBeTruthy();
    expect(screen.getByText('Preços')).toBeTruthy();
    expect(screen.queryByText('NF de saída')).toBeNull();
    expect(screen.queryByText('Operação')).toBeNull();
    expect(screen.queryByText('Fiscal')).toBeNull();
    expect(screen.queryByText('Compras')).toBeNull();
    expect(screen.queryByText('Etiquetas')).toBeNull();
    expect(screen.queryByText('Ajuda')).toBeNull();

    const nav = screen.getByRole('navigation');
    expect(nav.className).toContain('overflow-y-auto');
    expect(nav.className).toContain('scrollbar-none');
    expect(nav.querySelector('.border-l')).toBeNull();
  });

  it('chama setActiveMenu ao clicar no botão do menu', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    const vendasBtn = screen.getByRole('button', { name: /Vendas/i });
    fireEvent.click(vendasBtn);

    expect(setActiveMenu).toHaveBeenCalledWith('salesOrder');
  });

  it('mostra os links de logística diretamente, sem agrupar operação ou download', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu="logistics" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    expect(screen.getByText('Agenda')).toBeTruthy();
    expect(screen.getByText('Lista de montagem')).toBeTruthy();
    expect(screen.queryByText('Operação')).toBeNull();
    expect(screen.queryByText('Mobile')).toBeNull();
  });

  it('mantém o download e a Academia Morante acessíveis acima das ações no menu recolhido', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} collapsed />
      </MemoryRouter>
    );

    const download = screen.getByRole('link', { name: 'Baixar App Android' });
    const academy = screen.getByRole('link', { name: 'Academia Morante' });
    const bell = screen.getByRole('button', { name: 'Notificações' });
    expect(download.getAttribute('href')).toContain('drive.google.com');
    expect(academy.getAttribute('href')).toBe('/academia');
    expect(academy.querySelector('i')?.className).toContain('bi-mortarboard-fill');
    expect(download.compareDocumentPosition(academy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(academy.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('destaca o atalho da Academia Morante quando a rota /academia está ativa', () => {
    render(
      <MemoryRouter initialEntries={['/academia']}>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    const academy = screen.getByRole('link', { name: 'Academia Morante' });
    expect(academy.getAttribute('aria-current')).toBe('page');
  });

  it('mantém o controle no topo e a marca antes das ações inferiores', () => {
    const { rerender } = render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} collapsed />
      </MemoryRouter>
    );

    const expandButton = screen.getByRole('button', { name: 'Expandir menu de navegação' });
    const header = expandButton.parentElement;

    expect(header?.className).toContain('justify-between');
    expect(header?.className).not.toContain('flex-col');
    expect(expandButton.getAttribute('aria-expanded')).toBe('false');
    expect(expandButton.querySelector('i')?.className).toContain('bi-chevron-right');

    const logoLink = screen.getByRole('link', { name: 'Móveis Morante, início' });
    const downloadLink = screen.getByRole('link', { name: 'Baixar App Android' });
    expect(expandButton.compareDocumentPosition(logoLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(logoLink.compareDocumentPosition(downloadLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    rerender(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    const collapseButton = screen.getByRole('button', { name: 'Recolher menu de navegação' });
    expect(collapseButton.parentElement?.className).not.toContain('flex-col');
    expect(collapseButton.parentElement?.className).toContain('justify-between');
    expect(collapseButton.getAttribute('aria-expanded')).toBe('true');
    expect(collapseButton.querySelector('i')?.className).toContain('bi-chevron-left');
  });

  it('não monta o sino desktop em largura mobile', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} isMobile />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Notificações' })).toBeNull();
  });
});
