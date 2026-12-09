// @vitest-environment happy-dom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const serviceMocks = vi.hoisted(() => ({
  fetchSelectedCategoryNodesByIds: vi.fn(),
  searchCategoryAutocompleteNodes: vi.fn(),
}));

vi.mock('@/services/products/categorySearchService', () => serviceMocks);
vi.mock('@/components/shared/DropdownPortal', () => ({
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="dropdown-portal">{children}</div> : null,
}));

import CategoryAutocomplete from '../CategoryAutocomplete';

describe('CategoryAutocomplete', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    serviceMocks.fetchSelectedCategoryNodesByIds.mockReset();
    serviceMocks.searchCategoryAutocompleteNodes.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('exige 3 caracteres e aguarda debounce de 300ms antes de buscar', async () => {
    serviceMocks.fetchSelectedCategoryNodesByIds.mockResolvedValue([]);
    serviceMocks.searchCategoryAutocompleteNodes.mockResolvedValue([
      { id: 'cat-1', name: 'Sala de Estar', isEnvironment: true, parents: [] },
    ]);

    const onSelect = vi.fn();
    render(
      <CategoryAutocomplete
        onSelect={onSelect}
        onRemove={vi.fn()}
        selectedIds={[]}
        filter="all"
      />
    );

    const input = screen.getByPlaceholderText('Digite pelo menos 3 caracteres para buscar...');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Sa' } });

    expect(screen.getByText('Digite pelo menos 3 caracteres para buscar.')).toBeTruthy();
    expect(serviceMocks.searchCategoryAutocompleteNodes).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'Sala' } });
    expect(serviceMocks.searchCategoryAutocompleteNodes).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(serviceMocks.searchCategoryAutocompleteNodes).toHaveBeenCalledWith('Sala', 'all');
    expect(screen.getByText('Sala de Estar')).toBeTruthy();

    fireEvent.click(screen.getByText('Sala de Estar'));
    expect(onSelect).toHaveBeenCalledWith({
      id: 'cat-1',
      name: 'Sala de Estar',
      isEnvironment: true,
      parents: [],
    });
  });

  it('renderiza chips de selecionados e exibe fallback amigável quando a busca falha', async () => {
    serviceMocks.fetchSelectedCategoryNodesByIds.mockResolvedValue([
      { id: 'cat-9', name: 'Cozinha', isEnvironment: false },
    ]);
    serviceMocks.searchCategoryAutocompleteNodes.mockRejectedValue(new Error('network error'));

    await act(async () => {
      render(
        <CategoryAutocomplete
          onSelect={vi.fn()}
          onRemove={vi.fn()}
          selectedIds={['cat-9']}
        />
      );
      await Promise.resolve();
    });

    expect(screen.getByText('Cozinha')).toBeTruthy();

    const input = screen.getByPlaceholderText('Digite pelo menos 3 caracteres para buscar...');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Mesas' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(screen.getByText('Não foi possível buscar categorias. Tente novamente.')).toBeTruthy();
  });
});
