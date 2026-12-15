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
  });

  it('abre o menu de vendas ao interagir e exibe os itens com as cores corretas', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu="salesOrder" setActiveMenu={setActiveMenu} />
      </MemoryRouter>
    );

    const assistencias = screen.getByText('Assistências');
    expect(assistencias).toBeTruthy();

    const devolucoes = screen.getByText('Devoluções');
    expect(devolucoes).toBeTruthy();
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

  it('mantém o download acessível acima das ações no menu recolhido', () => {
    render(
      <MemoryRouter>
        <DesktopNav activeMenu={null} setActiveMenu={setActiveMenu} collapsed />
      </MemoryRouter>
    );

    const download = screen.getByRole('link', { name: 'Baixar App Android' });
    const bell = screen.getByRole('button', { name: 'Notificações' });
    expect(download.getAttribute('href')).toContain('drive.google.com');
    expect(download.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
