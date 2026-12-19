import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DEFAULT_NFE_ENVIRONMENT } from '@/pages/utils/nfe/nfeEnvironment';
import { fetchOrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeService';
import { NfeEmissionModal } from '../../NfeEmissionModal';
import PostOrderActionsModal from '../../PostOrderActionsModal';
import { useNfeItemEnrichment } from '../hooks/useNfeItemEnrichment';
import { clearFiscalEmissionDrafts, useNfeEmission } from '../useNfeEmission';

type NfeEmissionCaseContext = {
  mocks: Record<string, any>;
  order: any;
  prepareNfeEmission: () => Promise<void>;
  requestXmlPreview: () => Promise<void>;
};

export function registerNfeEmissionItemSnapshotsAndInterstateCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('mostra carregamento não bloqueante e deixa CPF opcional na NFC-e comum', async () => {
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    const pickupOrder = {
      ...order,
      id: 'synthetic-nfce-without-tax-id',
      customerData: { fullName: 'Cliente', personType: 'PF' },
      paymentsSummary: { totalOrderValue: 100 },
      fiscalContext: { finalConsumer: true },
      items: [{ ...order.items[0], productId: 'registered-product', fiscal: { ...order.items[0].fiscal, cst: '102' } }],
    } as any;

    render(<NfeEmissionModal isOpen order={pickupOrder} onClose={vi.fn()} />);
    expect(screen.getByText('Conferindo tentativas fiscais anteriores…')).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect((screen.getByTestId('nfe-emit-button') as HTMLButtonElement).disabled).toBe(false);
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Emitir nota fiscal de saída' }).getAttribute('aria-busy')).toBe('false'));
    fireEvent.click(screen.getByRole('tab', { name: 'Informações do Cliente' }));
    expect(screen.getByLabelText('CPF')).toBeTruthy();
    expect(
      screen.getByText('Documento opcional nesta NFC-e; se informado, será validado.')
    ).toBeTruthy();
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(mocks.emit.mock.calls[0][6]).toBe('');
  });

  it.each([undefined, '94036000'])(
    'preserva o NCM do snapshot (%s), mesmo com catálogo divergente',
    async (savedNcm) => {
      const registeredOrder: any = {
        ...order,
        id: `catalog-ncm-${savedNcm || 'empty'}`,
        items: [{ ...order.items[0], productId: 'registered-product', fiscal: { ...order.items[0].fiscal, ncm: savedNcm } }],
      };
      const original = structuredClone(registeredOrder);
      mocks.getProductsFiscalData.mockResolvedValue(
        new Map([['registered-product', { id: 'registered-product', ncm: '94035000' }]])
      );
      render(<NfeEmissionModal isOpen order={registeredOrder} onClose={vi.fn()} />);
      await waitFor(() =>
        expect((screen.getByRole('textbox', { name: 'NCM' }) as HTMLInputElement).value).toBe(
          savedNcm || ''
        )
      );
      expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
      expect(registeredOrder).toEqual(original);
    }
  );

  it('preserva o NCM capturado na variação mesmo se o catálogo atual mudar', async () => {
    mocks.getProductsFiscalData.mockResolvedValue(
      new Map([
        [
          'registered-product',
          {
            id: 'registered-product',
            ncm: '94035000',
            variations: { 'variation-without-ncm': {} },
          },
        ],
      ])
    );
    const registeredOrder: any = {
      ...order,
      id: 'catalog-ncm-variation',
      items: [
        {
          ...order.items[0],
          productId: 'registered-product',
          variationId: 'variation-without-ncm',
        },
      ],
    };
    const { result } = renderHook(() => useNfeEmission(registeredOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.nfeItems[0].fiscal.ncm).toBe('94036000');
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
  });

  it('preserva o NCM do pedido quando o cadastro não fornece um código', async () => {
    mocks.getProductsFiscalData.mockResolvedValue(
      new Map([['registered-product', { id: 'registered-product', ncm: '' }]])
    );
    const registeredOrder: any = {
      ...order,
      id: 'catalog-ncm-fallback',
      items: [{ ...order.items[0], productId: 'registered-product' }],
    };
    const { result } = renderHook(() => useNfeEmission(registeredOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.nfeItems[0].fiscal.ncm).toBe('94036000');
  });

  it('mantém a edição manual do NCM cadastrado ao reabrir e enviar o modal', async () => {
    mocks.getProductsFiscalData.mockResolvedValue(
      new Map([['registered-product', { id: 'registered-product', ncm: '94035000' }]])
    );
    const registeredOrder: any = {
      ...order,
      id: 'catalog-ncm-manual-draft',
      items: [{ ...order.items[0], productId: 'registered-product' }],
    };
    const original = structuredClone(registeredOrder);
    const first = renderHook(() => useNfeEmission(registeredOrder));
    await waitFor(() => expect(first.result.current.isLoadingFiscalData).toBe(false));
    act(() => first.result.current.handleUpdateItemFiscal(0, { ncm: '94034000' }));
    first.unmount();
    const reopened = renderHook(() => useNfeEmission(registeredOrder));
    await waitFor(() => expect(reopened.result.current.isLoadingFiscalData).toBe(false));
    expect(reopened.result.current.nfeItems[0].fiscal.ncm).toBe('94034000');
    expect(reopened.result.current.nfeItems[0].fiscal).toMatchObject({ cfop: '5102', cst: '103' });
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    await act(async () => reopened.result.current.handlePreviewXml());
    await act(async () => reopened.result.current.handleEmit());
    expect(mocks.emit.mock.calls[0][0].items[0].fiscal.ncm).toBe('94034000');
    expect(registeredOrder).toEqual(original);
  });

  it('preserva o CSOSN do snapshot de cada item e permite revisão manual', async () => {
    const testOrder = {
      ...order,
      id: 'hml-test-order-csosn',
      items: [
        { ...order.items[0], fiscal: { ...order.items[0].fiscal, cst: '102' } },
        { ...order.items[1], productId: 'registered-product' },
      ],
    };
    mocks.prepare.mockResolvedValue([
      { itemNumber: 1, csosn: '103', source: 'default' },
      { itemNumber: 2, csosn: '500', source: 'catalog' },
    ]);
    mocks.getProductsFiscalData.mockResolvedValue(
      new Map([['registered-product', { id: 'registered-product', cst: '500' }]])
    );
    const { result } = renderHook(() => useNfeEmission(testOrder));
    await waitFor(() =>
      expect(result.current.nfeItems.map((item) => item.fiscal.cst)).toEqual(['102', '500'])
    );
    expect(result.current.nfeItems.map((item) => item.fiscal.cst)).toEqual(['102', '500']);
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(result.current.nfeItems[0].fiscal).toMatchObject({
      ncm: '94036000',
      cfop: '5102',
      origem: '2',
    });
    act(() => result.current.handleUpdateItemFiscal(0, { cst: '102' }));
    expect(result.current.nfeItems[0].fiscal).toMatchObject({ cst: '102', csosnSource: 'manual' });
  });
  it('mantém os itens visíveis e bloqueia a emissão se a preparação fiscal falhar', async () => {
    mocks.prepare.mockRejectedValue(new Error('Configuração indisponível'));
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.nfeItems.map((item) => item.description)).toEqual(['ITEM A', 'ITEM B']);
    expect(result.current.fiscalPreparationError).toBe('Configuração indisponível');
    await act(async () => result.current.handlePreviewXml());
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith('Configuração indisponível');
  });
  it('abre cenário interestadual em edição e só mostra o bloqueio ao clicar em emitir', async () => {
    mocks.prepare.mockRejectedValue(
      new Error(
        'HML_INTERSTATE_MATRIX_NOT_APPROVED: ainda não existe tratamento fiscal aprovado para esta combinação.'
      )
    );
    const interstateOrder: any = {
      ...order,
      id: 'hml-interstate-matrix-pending',
      customerData: {
        ...order.customerData,
        fullName: 'TEST_AUT_PJ_SC',
        cpfCnpj: '12345678000195',
        personType: 'PJ',
        ie: '123456789',
        state: 'SC',
      },
      fiscalContext: {
        acquisitionPurpose: 'resale',
        finalConsumer: false,
        recipientIeIndicator: '1',
      },
      shipping: {
        deliveryMethod: 'delivery',
        useCustomerAddress: false,
        deliveryAddress: { state: 'SC' },
      },
    };

    render(
      <NfeEmissionModal isOpen order={interstateOrder} initialEnvironment={2} onClose={vi.fn()} />
    );

    expect(screen.queryByText('Tratamento fiscal não aprovado')).toBeNull();
    expect((await screen.findByTestId('nfe-fiscal-footer-error')).textContent).toMatch(
      /tratamento fiscal aprovado/i
    );
    expect(mocks.toast).not.toHaveBeenCalled();

    await requestXmlPreview();
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    expect(await screen.findByText('Tratamento fiscal não aprovado')).toBeTruthy();
    expect(screen.getAllByText(/responsável fiscal/).length).toBeGreaterThan(0);
    expect(mocks.emit).not.toHaveBeenCalled();
  });
}
