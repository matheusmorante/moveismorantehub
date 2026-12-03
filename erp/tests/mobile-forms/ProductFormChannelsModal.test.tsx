// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dimensions: { width: 375, height: 812 },
  fetchTechnicalFields: vi.fn(),
}));

vi.mock('react-native', () => {
  const view = React.forwardRef(
    ({ children, style, testID }: any, ref: React.Ref<HTMLDivElement>) =>
      React.createElement(
        'div',
        { ref, 'data-testid': testID, 'data-style': JSON.stringify(style) },
        children
      )
  );
  const text = ({ children }: any) => React.createElement('span', null, children);

  return {
    ActivityIndicator: () => null,
    Modal: ({ children, visible }: any) =>
      visible ? React.createElement('div', { 'data-testid': 'rn-modal' }, children) : null,
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    ScrollView: view,
    StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
    Text: text,
    TouchableOpacity: ({
      children,
      disabled,
      accessibilityRole,
      accessibilityLabel,
      accessibilityState,
      onPress,
    }: any) =>
      React.createElement(
        'button',
        {
          type: 'button',
          role: accessibilityRole,
          'aria-label': accessibilityLabel,
          'aria-expanded': accessibilityState?.expanded,
          disabled,
          onClick: onPress,
        },
        children
      ),
    View: view,
    useWindowDimensions: () => mocks.dimensions,
  };
});

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, right: 0, bottom: 16, left: 0 }),
}));

vi.mock('lucide-react-native', () => ({
  ChevronLeft: () => null,
  ChevronRight: () => null,
  Grid3X3: () => null,
  X: () => null,
}));

vi.mock(
  '../../../mobile/src/features/products/services/categories/mobileProductTechnicalService',
  () => ({
    fetchMobileProductTechnicalFields: mocks.fetchTechnicalFields,
  })
);

import { ProductFormHeader } from '../../../mobile/src/features/products/screens/ProductFormHeader';
import { ProductFormReadinessChecklist } from '../../../mobile/src/features/products/screens/ProductFormReadinessChecklist';

describe('ProductFormHeader + ProductFormReadinessChecklist (Canais unificado mobile)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dimensions = { width: 375, height: 812 };
    mocks.fetchTechnicalFields.mockResolvedValue([]);
  });

  afterEach(cleanup);

  it('renderiza apenas o botão Canais no cabeçalho e abre modal com os 2 canais e navegação', () => {
    const onOpenChannelsModal = vi.fn();
    const onSelectTab = vi.fn();
    const onClose = vi.fn();

    render(
      <>
        <ProductFormHeader
          dark={false}
          isExistingProduct={false}
          productCode="000123"
          showChannelsButton
          allChannelsReady={false}
          channelsModalOpen={false}
          onRequestClose={vi.fn()}
          onOpenChannelsModal={onOpenChannelsModal}
        />
        <ProductFormReadinessChecklist
          visible
          formData={{ name: '', categoryIds: [] }}
          isService={false}
          isStockistOnly={false}
          hideCatalogPublicationStatus={false}
          dark={false}
          enabledTabs={[{ id: 'geral' }, { id: 'estoque' }, { id: 'fotos' }]}
          onClose={onClose}
          onSelectTab={onSelectTab}
        />
      </>
    );

    expect(screen.queryByText(/ERP: /i)).toBeNull();
    expect(screen.queryByText(/CATÁLOGO:/i)).toBeNull();

    const btn = screen.getByRole('button', {
      name: 'Canais: abrir requisitos de ERP e Catálogo Digital',
    });
    expect(btn).toHaveTextContent('Canais');
    fireEvent.click(btn);
    expect(onOpenChannelsModal).toHaveBeenCalledTimes(1);

    expect(screen.getByText('ERP Interno')).toBeInTheDocument();
    expect(screen.getByText('Catálogo Digital')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Nome do Produto (Mínimo 2 letras)'));
    expect(onSelectTab).toHaveBeenCalledWith('geral');
  });

  it('mostra requisitos por variação para produto multi-variação e adapta largura em tablet', () => {
    const multiFormData = {
      name: 'Cozinha Modulada 6 Peças Vollare New',
      description: 'Cozinha modular completa.',
      hasVariations: true,
      categoryIds: ['cat-1'],
      mainSupplierId: 'sup-1',
      productKind: 'normal',
      width: 240,
      height: 210,
      depth: 52,
      images: ['https://example.com/cozinha.jpg'],
      variations: [
        { id: 'v1', sku: '001-01', name: 'Preto', unitPrice: 2474, syncUnitPrice: false, images: ['https://example.com/1.jpg'] },
        { id: 'v2', sku: '001-02', name: 'Freijó/Off White', unitPrice: 0, syncUnitPrice: false, images: [] },
      ],
    };

    const { rerender } = render(
      <ProductFormReadinessChecklist
        visible
        formData={multiFormData}
        isService={false}
        isStockistOnly={false}
        hideCatalogPublicationStatus={false}
        dark={false}
        enabledTabs={[{ id: 'geral' }, { id: 'variacoes' }, { id: 'estoque' }, { id: 'technical' }]}
        onClose={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    expect(screen.getByText('ERP: 1/2 prontas')).toBeInTheDocument();
    expect(screen.getByText('Cozinha Modulada 6 Peças Vollare New Preto')).toBeInTheDocument();
    expect(screen.getByText('Cozinha Modulada 6 Peças Vollare New Freijó/Off White')).toBeInTheDocument();

    const phoneSheet = screen.getByTestId('mobile-channels-readiness-sheet').getAttribute('data-style') || '';
    expect(phoneSheet).toContain('"height":"100%"');
    expect(phoneSheet).toContain('"borderRadius":0');

    mocks.dimensions = { width: 1024, height: 768 };
    rerender(
      <ProductFormReadinessChecklist
        visible
        formData={multiFormData}
        isService={false}
        isStockistOnly={false}
        hideCatalogPublicationStatus={false}
        dark={false}
        enabledTabs={[{ id: 'geral' }, { id: 'variacoes' }, { id: 'estoque' }, { id: 'technical' }]}
        onClose={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    const tabletSheet = screen.getByTestId('mobile-channels-readiness-sheet').getAttribute('data-style') || '';
    expect(tabletSheet).toContain('"width":920');
    expect(tabletSheet).toContain('"borderRadius":24');
  });
});
