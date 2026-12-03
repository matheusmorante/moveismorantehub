// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductFormReadinessIndicators } from './ProductFormReadinessIndicators';

vi.mock('../../../services/technicalFieldService', () => ({
  fetchTechnicalFieldDefinitions: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/pages/utils/characteristicGroupService', () => ({
  fetchCharacteristicGroups: vi.fn().mockResolvedValue({ groups: [] }),
}));

const ecomStatus = {
  isLegible: false,
  checks: {
    marketplaceTitle: false,
    unitPrice: false,
    images: false,
    categories: false,
    dimensions: false,
  },
};

afterEach(cleanup);

describe('ProductFormReadinessIndicators - botão Canais e modal unificado', () => {
  it('exibe apenas o botão Canais, abre modal com ERP e Catálogo e navega ao item clicado', () => {
    const navigateToRequirementField = vi.fn();
    render(
      <ProductFormReadinessIndicators
        formData={{ name: '', categoryIds: [], status: 'hidden' }}
        ecomStatus={ecomStatus}
        isService={false}
        navigateToRequirementField={navigateToRequirementField}
      />
    );

    expect(screen.queryByText(/ERP:/i)).toBeNull();
    expect(screen.queryByText(/Catálogo:/i)).toBeNull();

    const channelsButton = screen.getByRole('button', {
      name: 'Canais: abrir requisitos do ERP e Catálogo Digital',
    });
    expect(channelsButton).toHaveTextContent('Canais');

    fireEvent.click(channelsButton);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('ERP Interno')).toBeInTheDocument();
    expect(screen.getByText('Catálogo Digital')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Nome do Produto (Mínimo 2 letras)'));
    expect(navigateToRequirementField).toHaveBeenCalledWith('name');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('exibe requisitos individuais por variação para produto com 2+ variações e classes responsivas', async () => {
    render(
      <ProductFormReadinessIndicators
        formData={{
          name: 'Cozinha Modulada 6 Peças Vollare New',
          description: 'Cozinha completa.',
          itemType: 'composition',
          isCombo: true,
          hasVariations: true,
          categoryIds: ['cat-cozinha'],
          mainSupplierId: 'sup-1',
          productKind: 'normal',
          width: 240,
          height: 210,
          depth: 52,
          images: ['https://example.com/cozinha.jpg'],
          variations: [
            {
              id: 'var-1',
              sku: '001-01',
              name: 'Preto',
              unitPrice: 2474,
              syncUnitPrice: false,
              images: ['https://example.com/preto.jpg'],
            },
            {
              id: 'var-2',
              sku: '001-02',
              name: 'Freijó/Off White',
              unitPrice: 0,
              syncUnitPrice: false,
              images: [],
            },
          ] as any,
        }}
        ecomStatus={ecomStatus}
        isService={false}
        navigateToRequirementField={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Canais/i }));

    await waitFor(() => {
      expect(screen.getByText('ERP: 1/2 prontas')).toBeInTheDocument();
    });

    expect(screen.getByText('Cozinha Modulada 6 Peças Vollare New Preto')).toBeInTheDocument();
    expect(
      screen.getByText('Cozinha Modulada 6 Peças Vollare New Freijó/Off White')
    ).toBeInTheDocument();

    const dialogCard = screen.getByRole('dialog').querySelector('div.relative');
    expect(dialogCard?.className).toContain('h-dvh');
    expect(dialogCard?.className).toContain('rounded-none');
    expect(dialogCard?.className).toContain('md:rounded-3xl');
    expect(dialogCard?.className).toContain('md:max-w-3xl');
    expect(dialogCard?.className).toContain('lg:max-w-5xl');
  });

  it('oculta o requisito de dimensões para serviços e o bloco ERP para produtos Salvados', () => {
    const { rerender } = render(
      <ProductFormReadinessIndicators
        formData={{ itemType: 'service' }}
        ecomStatus={ecomStatus}
        isService
        navigateToRequirementField={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Canais/i }));
    expect(screen.queryByText('Ao menos uma dimensão ativa; todas as ativas > 0')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    rerender(
      <ProductFormReadinessIndicators
        formData={{ productKind: 'salvado', status: 'published' }}
        ecomStatus={ecomStatus}
        isService={false}
        navigateToRequirementField={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Canais/i }));
    expect(screen.queryByText('ERP Interno')).toBeNull();
    expect(screen.getByText('Catálogo Digital')).toBeInTheDocument();
  });
});
