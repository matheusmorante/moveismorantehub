// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductSaveResultModal, type ProductSaveResult } from './ProductSaveResultModal';
import * as productService from '@/pages/utils/productService/productService';
import * as technicalFieldService from '../../../services/technicalFieldService';
import * as characteristicGroupService from '@/pages/utils/characteristicGroupService';

vi.mock('react-toastify', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/pages/utils/productService/productService', () => ({
  saveProduct: vi.fn(),
}));

vi.mock('../../../services/technicalFieldService', () => ({
  fetchTechnicalFieldDefinitions: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/pages/utils/characteristicGroupService', () => ({
  fetchCharacteristicGroups: vi.fn().mockResolvedValue({ groups: [] }),
}));

const buildMultiVariationProduct = (overrides: Record<string, any> = {}) => ({
  id: 'prod-multi-1',
  code: '000010',
  name: 'Cozinha Modulada 6 Peças Vollare New',
  description: 'Cozinha completa com módulos de cozinha.',
  itemType: 'composition',
  isCombo: true,
  productKind: 'normal',
  hasVariations: true,
  unitPrice: 2474,
  active: true,
  status: 'hidden',
  isDraft: false,
  categoryIds: ['cat-cozinhas'],
  width: 240,
  height: 210,
  depth: 52,
  images: ['https://example.com/cozinha.jpg'],
  technicalValues: { Marca: 'Fiorello', 'Modelo/Linha': 'Vollare New' },
  variations: [
    {
      id: 'var-preto',
      sku: '000010-01',
      name: 'Preto',
      active: true,
      status: 'hidden',
      unitPrice: 2474,
      syncUnitPrice: true,
      images: ['https://example.com/preto.jpg'],
      attributes: [{ name: 'Cor', value: 'Preto' }],
    },
    {
      id: 'var-freijo',
      sku: '000010-02',
      name: 'Freijó/Off White',
      active: true,
      status: 'hidden',
      unitPrice: 2474,
      syncUnitPrice: true,
      images: ['https://example.com/freijo.jpg'],
      attributes: [{ name: 'Cor', value: 'Freijó/Off White' }],
    },
  ],
  ...overrides,
});

const buildSaveResult = (product: Record<string, any>): ProductSaveResult => ({
  erpLegible: true,
  ecomLegible: true,
  checksErp: {
    origin: true,
    description: true,
    unitPrice: true,
    categories: true,
    supplier: true,
  },
  checksEcom: {
    marketplaceTitle: true,
    description: true,
    dimensions: true,
    categories: true,
    images: true,
    categoryCharacteristics: true,
  },
  product: product as any,
});

describe('ProductSaveResultModal - controles por variação e responsividade', () => {
  beforeEach(() => {
    vi.mocked(productService.saveProduct).mockReset().mockResolvedValue('prod-multi-1');
    vi.mocked(technicalFieldService.fetchTechnicalFieldDefinitions).mockReset().mockResolvedValue([]);
    vi.mocked(characteristicGroupService.fetchCharacteristicGroups)
      .mockReset()
      .mockResolvedValue({ groups: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it('exibe controles individuais de ERP e Catálogo para composto com 2 variações e alterna cada variação isoladamente', async () => {
    const product = buildMultiVariationProduct();
    const setFormData = vi.fn();

    render(
      <ProductSaveResultModal
        saveResult={buildSaveResult(product)}
        onCloseModal={vi.fn()}
        onCloseForm={vi.fn()}
        setFormData={setFormData}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Preto',
        })
      ).not.toBeDisabled();
    });

    const erpBtnPreto = screen.getByRole('button', {
      name: 'Desativar no ERP - Cozinha Modulada 6 Peças Vollare New Preto',
    });
    const erpBtnFreijo = screen.getByRole('button', {
      name: 'Desativar no ERP - Cozinha Modulada 6 Peças Vollare New Freijó/Off White',
    });
    expect(erpBtnPreto).toBeInTheDocument();
    expect(erpBtnFreijo).toBeInTheDocument();

    fireEvent.click(erpBtnPreto);

    await waitFor(() => {
      expect(productService.saveProduct).toHaveBeenCalledTimes(1);
    });
    const afterDeactivatePreto = vi.mocked(productService.saveProduct).mock.calls[0][0];
    expect(afterDeactivatePreto.active).toBe(true);
    expect(afterDeactivatePreto.variations?.[0].active).toBe(false);
    expect(afterDeactivatePreto.variations?.[1].active).toBe(true);
    expect(screen.getByText('ERP: 1/2 ativas')).toBeInTheDocument();

    const publishBtnFreijo = screen.getByRole('button', {
      name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Freijó/Off White',
    });
    fireEvent.click(publishBtnFreijo);

    await waitFor(() => {
      expect(productService.saveProduct).toHaveBeenCalledTimes(2);
    });
    const afterPublishFreijo = vi.mocked(productService.saveProduct).mock.calls[1][0];
    expect(afterPublishFreijo.status).toBe('published');
    expect(afterPublishFreijo.variations?.[0].status).toBe('hidden');
    expect(afterPublishFreijo.variations?.[1].status).toBe('published');
    expect(screen.getByText('Catálogo: 1/2 publicadas')).toBeInTheDocument();

    expect(
      screen.getByRole('button', {
        name: 'Ocultar do Catálogo - Cozinha Modulada 6 Peças Vollare New Freijó/Off White',
      })
    ).toBeInTheDocument();
  });

  it('valida prontidão no Catálogo de forma independente para cada variação em produto normal', async () => {
    vi.mocked(technicalFieldService.fetchTechnicalFieldDefinitions).mockResolvedValue([
      { name: 'Modelo/Linha', requiredCategoryIds: ['cat-cozinhas'] } as any,
    ]);

    const product = buildMultiVariationProduct({
      itemType: 'product',
      isCombo: false,
      variableTechnicalFields: ['Modelo/Linha'],
      variations: [
        {
          id: 'var-preto',
          sku: '000010-01',
          name: 'Preto',
          active: true,
          status: 'hidden',
          unitPrice: 499,
          syncUnitPrice: false,
          images: ['https://example.com/preto.jpg'],
          technicalValues: { 'Modelo/Linha': 'Vollare New' },
        },
        {
          id: 'var-freijo',
          sku: '000010-02',
          name: 'Freijó/Off White',
          active: true,
          status: 'hidden',
          unitPrice: 499,
          syncUnitPrice: false,
          images: ['https://example.com/freijo.jpg'],
          technicalValues: { 'Modelo/Linha': '' },
        },
      ],
    });

    render(
      <ProductSaveResultModal
        saveResult={buildSaveResult(product)}
        onCloseModal={vi.fn()}
        onCloseForm={vi.fn()}
        setFormData={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Preto',
        })
      ).not.toBeDisabled();
    });

    expect(
      screen.getByRole('button', {
        name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Freijó/Off White',
      })
    ).toBeDisabled();
  });

  it('mantém controles únicos quando há apenas 1 variação e aplica classes responsivas corretas por tamanho', async () => {
    const simpleProduct = buildMultiVariationProduct({
      hasVariations: false,
      isCombo: false,
      itemType: 'product',
      variations: [buildMultiVariationProduct().variations[0]],
    });

    const { rerender } = render(
      <ProductSaveResultModal
        saveResult={buildSaveResult(simpleProduct)}
        onCloseModal={vi.fn()}
        onCloseForm={vi.fn()}
        setFormData={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Desativar no ERP' })).toBeInTheDocument();
    });

    const dialogCard = screen.getByRole('dialog').querySelector('div.relative');
    expect(dialogCard?.className).toContain('h-dvh');
    expect(dialogCard?.className).toContain('rounded-none');
    expect(dialogCard?.className).toContain('md:h-auto');
    expect(dialogCard?.className).toContain('md:rounded-3xl');
    expect(dialogCard?.className).toContain('md:max-w-xl');

    rerender(
      <ProductSaveResultModal
        saveResult={buildSaveResult(buildMultiVariationProduct())}
        onCloseModal={vi.fn()}
        onCloseForm={vi.fn()}
        setFormData={vi.fn()}
      />
    );

    const wideDialogCard = screen.getByRole('dialog').querySelector('div.relative');
    expect(wideDialogCard?.className).toContain('md:max-w-3xl');
    expect(wideDialogCard?.className).toContain('lg:max-w-5xl');
  });
});
