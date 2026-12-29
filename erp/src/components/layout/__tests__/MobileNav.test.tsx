// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MobileNav from '../MobileNav';
import { useAuth } from '../../../context/AuthContext';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../SidebarAccountActions', () => ({
  default: () => <div data-testid="sidebar-account-actions" />,
}));

describe('MobileNav Component', () => {
  const setActiveMenu = vi.fn();
  const onClose = vi.fn();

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

  it('não renderiza tópicos em vendas, financeiro e marketing quando não há múltiplos tópicos', () => {
    const { rerender } = render(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="salesOrder" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('Orçamentos')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ambientes 2D/3D' }).getAttribute('href')).toBe('/ambientes');
    expect(screen.getByText('NF de saída')).toBeTruthy();
    expect(screen.queryByText('OPERAÇÃO')).toBeNull();
    expect(screen.queryByText('FISCAL')).toBeNull();

    rerender(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="finance" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('Movimentações')).toBeTruthy();
    expect(screen.queryByText('OPERAÇÃO')).toBeNull();

    rerender(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="marketing" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('Elementos do site')).toBeTruthy();
    expect(screen.queryByText('CRIAÇÃO')).toBeNull();
  });

  it('mostra tópicos em produtos para admin e oculta o tópico único para estoquista', () => {
    const { rerender } = render(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="products" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('CATÁLOGO')).toBeTruthy();
    expect(screen.getByText('INTEGRAÇÃO')).toBeTruthy();

    (useAuth as any).mockReturnValue({
      profile: {
        id: 'user-stockist',
        role: 'stockist',
      },
      isAdmin: false,
    });

    rerender(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="products" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('Cadastros')).toBeTruthy();
    expect(screen.queryByText('CATÁLOGO')).toBeNull();
    expect(screen.queryByText('INTEGRAÇÃO')).toBeNull();
  });

  it('remove NF de saída do menu estoque mantendo NF de entrada na seção fiscal', () => {
    render(
      <MemoryRouter>
        <MobileNav isOpen activeMenu="stock" setActiveMenu={setActiveMenu} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText('FISCAL')).toBeTruthy();
    expect(screen.getByText('NF de entrada')).toBeTruthy();
    expect(screen.queryByText('NF de saída')).toBeNull();
  });
});
