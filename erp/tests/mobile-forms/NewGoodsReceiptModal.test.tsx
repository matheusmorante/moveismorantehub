// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  alert: vi.fn(),
  createReceipt: vi.fn(),
  editReceipt: vi.fn(),
  saveDraft: vi.fn(),
  searchProducts: vi.fn(),
  fetchSupplierPage: vi.fn(),
  onClose: vi.fn(),
  onSaved: vi.fn(),
  onManageInUseInvoice: vi.fn(),
}));

vi.mock('react-native', () => {
  const view = React.forwardRef(
    ({ children, testID }: any, ref: React.Ref<HTMLDivElement>) =>
      React.createElement('div', { ref, 'data-testid': testID }, children),
  );
  return {
    ActivityIndicator: () => null,
    Alert: { alert: mocks.alert },
    KeyboardAvoidingView: view,
    Modal: ({ children, visible }: any) =>
      visible ? React.createElement('div', { 'data-testid': 'rn-modal' }, children) : null,
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    ScrollView: view,
    StyleSheet: {
      create: (styles: unknown) => styles,
      flatten: (style: any) =>
        Array.isArray(style)
          ? Object.assign({}, ...style.flat(Infinity).filter(Boolean))
          : (style ?? {}),
      hairlineWidth: 1,
    },
    Text: ({ children }: any) => React.createElement('span', null, children),
    TextInput: ({ value, onChangeText, placeholder, editable = true }: any) =>
      React.createElement('input', {
        value: value ?? '',
        placeholder,
        disabled: editable === false,
        onChange: (event: any) => onChangeText?.(event.target.value),
      }),
    TouchableOpacity: ({
      children,
      disabled,
      accessibilityLabel,
      onPress,
    }: any) =>
      React.createElement(
        'button',
        { type: 'button', 'aria-label': accessibilityLabel, disabled, onClick: onPress },
        children,
      ),
    View: view,
  };
});

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

vi.mock('lucide-react-native', () => ({
  ArrowLeft: () => null,
  Calendar: () => null,
  CalendarDays: () => null,
  Check: () => null,
  ChevronDown: () => null,
  ChevronLeft: () => null,
  ChevronRight: () => null,
  FileText: () => null,
  LockKeyhole: () => null,
  MessageSquareText: () => null,
  Package: () => null,
  PackagePlus: () => null,
  PackageX: () => null,
  Pencil: () => null,
  RotateCcw: () => null,
  ShoppingCart: () => null,
  X: () => null,
}));

vi.mock('../../../mobile/src/services/offline/offlineStorageService', () => ({
  generateUUID: () => '11111111-1111-4111-8111-111111111111',
}));

vi.mock('../../../mobile/src/services/offline/connectivityService', () => ({
  connectivityService: {
    connected: true,
    subscribe: () => () => {},
  },
}));

vi.mock('../../../mobile/src/utils/orderUtils', () => ({
  getLocalDateString: () => '2026-12-15',
}));

vi.mock('../../../mobile/src/features/stock/purchases/hooks/useMobilePurchaseAttachments', () => ({
  useMobilePurchaseAttachments: () => ({
    attachments: [],
    setAttachments: vi.fn(),
    isUploadingAttachments: false,
    addAttachments: vi.fn(),
    removeAttachment: vi.fn(),
  }),
}));

vi.mock('../../../mobile/src/services/stock/stockReceiptsService', () => ({
  assertInvoiceAvailableForReceipt: vi.fn(),
  createMobileGoodsReceipt: mocks.createReceipt,
  editMobileGoodsReceipt: mocks.editReceipt,
  fetchReceiptInvoiceIdByFiscalKey: vi.fn(),
  saveMobileGoodsReceiptDraft: mocks.saveDraft,
}));

vi.mock('../../../mobile/src/services/stockService', () => ({
  searchInventoryScopeProducts: mocks.searchProducts,
}));

vi.mock('../../../mobile/src/services/stock/invoices/inboundInvoiceMappingsService', () => ({
  fetchInboundInvoiceForMappings: vi.fn(),
}));

vi.mock(
  '../../../mobile/src/features/products/services/products/mobileSupplierService',
  () => ({
    fetchMobileProductSuppliersWithStatus: async () => ({
      ok: true,
      suppliers: [{ id: 'sup-1', full_name: 'Fiorello', stock_origins: ['normal'] }],
    }),
    fetchMobileReceiptSupplierPickerPage: mocks.fetchSupplierPage,
  }),
);

vi.mock('../../../mobile/src/features/stock/receipts/modals/ReceiptSourcePicker', () => ({
  ReceiptSourceOptions: ({ onSelect }: any) => (
    <div>
      <button onClick={() => onSelect('manual')}>Sem nota fiscal</button>
      <button onClick={() => onSelect('invoice')}>Com nota fiscal de entrada</button>
    </div>
  ),
  ReceiptSourcePicker: () => <div data-testid="receipt-source-picker" />,
}));

vi.mock(
  '../../../mobile/src/features/stock/purchases/modals/purchase-form/PurchaseAttachmentsSection',
  () => ({
    PurchaseAttachmentsSection: () => null,
  }),
);

vi.mock(
  '../../../mobile/src/features/stock/purchases/modals/purchase-form/PurchaseItemsSection',
  () => ({
    PurchaseItemsSection: ({ items, onOpenProductPicker, onUpdateItem }: any) => (
      <div>
        {items.map((item: any, index: number) => (
          <div key={`${item.productId}-${item.variationId ?? ''}`}>
            <span>{item.description}</span>
            <button onClick={() => onUpdateItem(index, { quantity: 2 })}>Dobrar qtd</button>
            <button onClick={() => onUpdateItem(index, { baseCost: 150, unitCost: 150 })}>Definir custo 150</button>
          </div>
        ))}
        <button onClick={onOpenProductPicker}>Adicionar item</button>
      </div>
    ),
  }),
);

vi.mock(
  '../../../mobile/src/features/stock/purchases/modals/purchase-form/PurchaseSupplierPickerModal',
  () => ({
    PurchaseSupplierPickerModal: ({ visible, filteredSuppliers, onSelectSupplier }: any) =>
      visible ? (
        <div>
          {filteredSuppliers.map((supplier: any) => (
            <button key={supplier.id} onClick={() => onSelectSupplier(supplier)}>
              Usar {supplier.name}
            </button>
          ))}
        </div>
      ) : null,
  }),
);

vi.mock(
  '../../../mobile/src/features/stock/inventory/components/InventoryProductSearchModal',
  () => ({
    InventoryProductSearchModal: ({ visible, searchProvider, onSelect, onClose }: any) =>
      visible ? (
        <div>
          <button onClick={() => void searchProvider('Paneleiro')}>Buscar produto</button>
          <button
            onClick={() => {
              onSelect({
                id: 'prod-1',
                variation_id: 'var-1',
                name: 'Paneleiro 45 cm',
                unit_cost: 100,
              });
              onClose();
            }}
          >
            Selecionar Paneleiro
          </button>
        </div>
      ) : null,
  }),
);

vi.mock(
  '../../../mobile/src/features/finance/components/transaction-date/TransactionDatePickerModal',
  () => ({
    TransactionDatePickerModal: () => null,
  }),
);

import { NewGoodsReceiptModal } from '../../../mobile/src/features/stock/receipts/modals/NewGoodsReceiptModal';

describe('NewGoodsReceiptModal modularizado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveDraft.mockResolvedValue({ id: 'draft-1' });
    mocks.fetchSupplierPage.mockResolvedValue({
      ok: true,
      suppliers: [{ id: 'sup-1', name: 'Fiorello', stockOrigins: ['normal'] }],
      hasMore: false,
      source: 'remote',
    });
    mocks.searchProducts.mockResolvedValue([]);
    mocks.createReceipt.mockResolvedValue({ id: 'rec-1' });
  });

  afterEach(() => {
    cleanup();
  });

  it('navega da escolha de origem até o envio com fornecedor, busca de item e cálculo total', async () => {
    render(
      <NewGoodsReceiptModal
        visible
        isDarkMode={false}
        onClose={mocks.onClose}
        onSaved={mocks.onSaved}
        onManageInUseInvoice={mocks.onManageInUseInvoice}
      />,
    );

    fireEvent.click(screen.getByText('Sem nota fiscal'));
    await waitFor(() => expect(screen.getByText('Selecionar fornecedor')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Selecionar fornecedor'));
    await waitFor(() => expect(screen.getByText('Usar Fiorello')).toBeInTheDocument());
    expect(mocks.fetchSupplierPage).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Usar Fiorello'));

    fireEvent.click(screen.getByText('Adicionar item'));
    fireEvent.click(screen.getByText('Buscar produto'));
    expect(mocks.searchProducts).toHaveBeenCalledWith('Paneleiro', 'sup-1', undefined);
    fireEvent.click(screen.getByText('Selecionar Paneleiro'));

    fireEvent.click(screen.getByText('Dobrar qtd'));
    fireEvent.click(screen.getByText('Definir custo 150'));

    await act(async () => {
      fireEvent.click(screen.getByText('Confirmar recebimento'));
    });

    expect(mocks.createReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierId: 'sup-1',
        totalValue: 300,
        items: [
          expect.objectContaining({
            productId: 'prod-1',
            variationId: 'var-1',
            quantity: 2,
            unitCost: 150,
            totalCost: 300,
          }),
        ],
      }),
    );
    expect(mocks.onSaved).toHaveBeenCalledTimes(1);
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });
});
