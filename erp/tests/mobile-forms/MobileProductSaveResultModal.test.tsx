// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, renderHook, act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  alert: vi.fn(),
  dimensions: { width: 375, height: 812 },
  fetchTechnicalFields: vi.fn(),
  toggleActive: vi.fn(),
  toggleCatalog: vi.fn(),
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
  const text = ({ children, accessibilityRole }: any) =>
    React.createElement('span', { role: accessibilityRole }, children);

  return {
    ActivityIndicator: () => React.createElement('span', { 'data-testid': 'spinner' }),
    Alert: { alert: mocks.alert },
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
          'aria-disabled': accessibilityState?.disabled,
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
  useSafeAreaInsets: () => ({ top: 12, right: 0, bottom: 16, left: 0 }),
}));

vi.mock('lucide-react-native', () => ({
  Check: () => null,
  X: () => null,
}));

vi.mock(
  '../../../mobile/src/features/products/services/categories/mobileProductTechnicalService',
  () => ({
    fetchMobileProductTechnicalFields: mocks.fetchTechnicalFields,
  })
);

vi.mock(
  '../../../mobile/src/features/products/services/products/mobileProductStatusMutationService',
  () => ({
    toggleMobileProductActive: mocks.toggleActive,
    toggleMobileProductCatalog: mocks.toggleCatalog,
  })
);

import { MobileProductSaveResultModal } from '../../../mobile/src/features/products/modals/managers/MobileProductSaveResultModal';
import { useMobileProductSubmitFlow } from '../../../mobile/src/features/products/screens/useMobileProductSubmitFlow';

const buildMultiVariationProduct = (overrides: Record<string, any> = {}) => ({
  id: 'prod-mob-1',
  code: '000020',
  name: 'Cozinha Modulada 6 Peças Vollare New',
  description: 'Cozinha modular completa.',
  itemType: 'composition',
  isCombo: true,
  productKind: 'normal',
  hasVariations: true,
  unitPrice: 2474,
  active: true,
  status: 'hidden',
  isDraft: false,
  categoryIds: ['cat-cozinha'],
  width: 240,
  height: 210,
  depth: 52,
  images: ['https://example.com/cozinha.jpg'],
  technicalValues: { Marca: 'Fiorello', 'Modelo/Linha': 'Vollare New' },
  variations: [
    {
      id: 'var-mob-1',
      sku: '000020-01',
      name: 'Preto',
      active: true,
      status: 'hidden',
      unitPrice: 2474,
      syncUnitPrice: true,
      images: ['https://example.com/preto.jpg'],
      attributes: [{ name: 'Cor', value: 'Preto' }],
    },
    {
      id: 'var-mob-2',
      sku: '000020-02',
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

describe('MobileProductSaveResultModal e fluxo de finalização mobile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dimensions = { width: 375, height: 812 };
    mocks.fetchTechnicalFields.mockResolvedValue([]);
    mocks.toggleActive.mockImplementation(async (_pid, current) => !current);
    mocks.toggleCatalog.mockImplementation(async (_pid, current) =>
      current === 'published' ? 'hidden' : 'published'
    );
  });

  afterEach(() => {
    cleanup();
  });

  it('alterna ERP e Catálogo por variação em composto multi-variação e atualiza o estado pai', async () => {
    const product = buildMultiVariationProduct();
    const onProductChanged = vi.fn();

    render(
      <MobileProductSaveResultModal
        visible
        product={product}
        dark={false}
        canPublishToCatalog
        onProductChanged={onProductChanged}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Preto',
        })
      ).not.toBeDisabled();
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Desativar no ERP - Cozinha Modulada 6 Peças Vollare New Preto',
      })
    );

    await waitFor(() => {
      expect(mocks.toggleActive).toHaveBeenCalledWith(
        'prod-mob-1',
        true,
        true,
        'var-mob-1',
        false
      );
    });
    expect(onProductChanged).toHaveBeenLastCalledWith(
      expect.objectContaining({
        active: true,
        variations: expect.arrayContaining([
          expect.objectContaining({ id: 'var-mob-1', active: false }),
          expect.objectContaining({ id: 'var-mob-2', active: true }),
        ]),
      })
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Publicar no Catálogo - Cozinha Modulada 6 Peças Vollare New Freijó/Off White',
      })
    );

    await waitFor(() => {
      expect(mocks.toggleCatalog).toHaveBeenCalledWith(
        'prod-mob-1',
        'hidden',
        true,
        'var-mob-2',
        true
      );
    });
    expect(onProductChanged).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'published',
        variations: expect.arrayContaining([
          expect.objectContaining({ id: 'var-mob-1', status: 'hidden' }),
          expect.objectContaining({ id: 'var-mob-2', status: 'published' }),
        ]),
      })
    );
  });

  it('usa tela cheia em celular (< 600px) e caixa centralizada ampla em tablet/desktop (>= 600px)', () => {
    const product = buildMultiVariationProduct();

    const { rerender } = render(
      <MobileProductSaveResultModal
        visible
        product={product}
        dark={false}
        canPublishToCatalog
        onClose={vi.fn()}
      />
    );

    const mobileSheetStyle = JSON.parse(
      screen.getByTestId('mobile-save-result-sheet').getAttribute('data-style') || '[]'
    );
    expect(JSON.stringify(mobileSheetStyle)).toContain('"height":"100%"');
    expect(JSON.stringify(mobileSheetStyle)).toContain('"borderRadius":0');

    mocks.dimensions = { width: 1024, height: 768 };
    rerender(
      <MobileProductSaveResultModal
        visible
        product={product}
        dark={false}
        canPublishToCatalog
        onClose={vi.fn()}
      />
    );

    const desktopSheetStyle = JSON.parse(
      screen.getByTestId('mobile-save-result-sheet').getAttribute('data-style') || '[]'
    );
    expect(JSON.stringify(desktopSheetStyle)).toContain('"width":920');
    expect(JSON.stringify(desktopSheetStyle)).toContain('"borderRadius":24');
  });

  it('mantém controles únicos quando há apenas 1 variação', async () => {
    const simpleProduct = buildMultiVariationProduct({
      hasVariations: false,
      isCombo: false,
      itemType: 'product',
      mainSupplierId: 'sup-1',
      variations: [buildMultiVariationProduct().variations[0]],
    });

    render(
      <MobileProductSaveResultModal
        visible
        product={simpleProduct}
        dark={false}
        canPublishToCatalog
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Desativar no ERP' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Publicar no Catálogo' })).toBeInTheDocument();
    });
  });

  it('dispara onFinalized apenas ao finalizar produto novo/rascunho, nunca ao salvar rascunho ou editar produto ativo', async () => {
    const onClose = vi.fn();
    const onFinalized = vi.fn();
    const onSave = vi.fn().mockResolvedValue('prod-created-99');

    const baseParams = {
      saving: false,
      setSaving: vi.fn(),
      product: null,
      draftFormValidateAndRun: async (data: any, onValid: any) => onValid(data),
      finalFormValidateAndRun: async (data: any, onValid: any) => onValid(data),
      canAutoSaveDraft: () => false,
      flushDraftAutoSave: async () => true,
      prepareSavePayload: async (validated: any) => ({ ...validated }),
      presentValidationErrors: vi.fn(),
      onSave,
      onFinalized,
      onClose,
      setNameError: vi.fn(),
      setCategoryError: vi.fn(),
      setCostPriceError: vi.fn(),
      setUnitPriceError: vi.fn(),
      setSupplierError: vi.fn(),
      setDescriptionTechnicalValidationError: vi.fn(),
      setAutoSaveStatus: vi.fn(),
      setAutoSaveError: vi.fn(),
      saveOperationIdRef: { current: null },
      saveRequestedAtRef: { current: null },
      serverProductIdRef: { current: null },
      dirtyRef: { current: true },
      formDataRef: { current: { name: 'Balcão 70 cm', unitPrice: 329 } },
      formRevisionRef: { current: 1 },
      persistedRevisionRef: { current: 0 },
      autoSavePausedRef: { current: false },
      unconfirmedAutoSaveRef: { current: null },
    };

    const { result: newFlow } = renderHook(() => useMobileProductSubmitFlow(baseParams));
    await act(async () => {
      await newFlow.current.handleSubmit(false);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onFinalized).toHaveBeenCalledWith({
      productId: 'prod-created-99',
      payload: expect.objectContaining({ name: 'Balcão 70 cm' }),
    });

    onFinalized.mockClear();
    const { result: draftFlow } = renderHook(() => useMobileProductSubmitFlow(baseParams));
    await act(async () => {
      await draftFlow.current.handleSubmit(true);
    });
    expect(onFinalized).not.toHaveBeenCalled();

    const { result: editRegisteredFlow } = renderHook(() =>
      useMobileProductSubmitFlow({
        ...baseParams,
        product: { id: 'prod-existing', isDraft: false, status: 'hidden' },
      })
    );
    await act(async () => {
      await editRegisteredFlow.current.handleSubmit(false);
    });
    expect(onFinalized).not.toHaveBeenCalled();
  });
});
