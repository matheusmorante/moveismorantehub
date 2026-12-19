import {
  act,
  cleanup,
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

export function registerNfeEmissionPreparationAndPreviewCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('a espera de prontidão não termina enquanto a preparação fiscal está pendente', async () => {
    let finishPreparation!: (value: Array<{ itemNumber: number; csosn: string; source: string }>) => void;
    const preparation = new Promise<Array<{ itemNumber: number; csosn: string; source: string }>>(resolve => { finishPreparation = resolve; });
    mocks.prepare.mockReturnValue(preparation);
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    render(<NfeEmissionModal isOpen initialEnvironment={2} order={{ ...order, id: 'delayed-fiscal-preparation' }} onClose={vi.fn()} />);
    await waitFor(() => expect(mocks.prepare).toHaveBeenCalled());
    const dialog = screen.getByRole('dialog', { name: 'Emitir nota fiscal de saída' });
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    expect((screen.getByTestId('nfe-emit-button') as HTMLButtonElement).disabled).toBe(false);
    let ready = false;
    const readiness = prepareNfeEmission().then(() => { ready = true; });
    try {
      await act(async () => { await new Promise<void>(resolve => setTimeout(resolve, 0)); });
      expect(ready).toBe(false);
      fireEvent.click(screen.getByTestId('nfe-emit-button'));
      expect(mocks.emit).not.toHaveBeenCalled();
      expect(mocks.toast).toHaveBeenCalledWith('Aguarde a preparação fiscal dos itens antes de emitir.');
      await act(async () => { finishPreparation([{ itemNumber: 1, csosn: '103', source: 'default' }, { itemNumber: 2, csosn: '103', source: 'default' }]); });
      await readiness;
      expect(dialog.getAttribute('aria-busy')).toBe('false');
      expect(mocks.emit).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('nfe-emit-button'));
      await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    } finally {
      await act(async () => { finishPreparation([]); await preparation; });
      await readiness;
    }
  });

  it('permite emitir diretamente e oferece prévia do XML somente ao administrador', async () => {
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    const { unmount } = render(
      <NfeEmissionModal isOpen order={{ ...order, id: 'direct-emission-without-preview' }} onClose={vi.fn()} />
    );
    expect(screen.getByTestId('nfe-preview-xml-button')).toBeTruthy();
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(mocks.preview).not.toHaveBeenCalled();

    unmount();
    cleanup();
    mocks.profileRole = 'manager';
    render(
      <NfeEmissionModal isOpen order={{ ...order, id: 'preview-hidden-for-manager' }} onClose={vi.fn()} />
    );
    await prepareNfeEmission();
    expect(screen.queryByTestId('nfe-preview-xml-button')).toBeNull();
  });

  it('abre e fecha a prévia XML retornada sem transmitir a nota', async () => {
    render(<NfeEmissionModal isOpen order={{ ...order, id: 'preview-dialog-cycle' }} onClose={vi.fn()} />);
    await prepareNfeEmission();
    await act(async () => { fireEvent.click(screen.getByTestId('nfe-preview-xml-button')); });
    await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('nfe-xml-preview-dialog')).toBeTruthy());
    expect(screen.getByTestId('nfe-xml-preview-content').textContent).toContain('<tpAmb>2</tpAmb>');
    fireEvent.click(screen.getByTestId('nfe-xml-preview-close'));
    await waitFor(() => expect(screen.queryByTestId('nfe-xml-preview-dialog')).toBeNull());
    expect(mocks.emit).not.toHaveBeenCalled();
  });
  it.each([
    [
      'CEST',
      (value: any) => {
        value.items[0].fiscal.cest = '0100100';
      },
    ],
    [
      'origem',
      (value: any) => {
        value.items[0].fiscal.origem = '1';
      },
    ],
    [
      'NCM',
      (value: any) => {
        value.items[0].fiscal.ncm = '94035000';
      },
    ],
    [
      'IE',
      (value: any) => {
        value.customerData.ie = '123456789';
      },
    ],
    [
      'CPF/CNPJ',
      (value: any) => {
        value.customerData.cpfCnpj = '98765432100';
      },
    ],
    [
      'indIEDest',
      (value: any) => {
        value.fiscalContext = { recipientIeIndicator: '1' };
      },
    ],
    [
      'indFinal',
      (value: any) => {
        value.fiscalContext = { finalConsumer: true };
      },
    ],
    [
      'finalidade',
      (value: any) => {
        value.fiscalContext = { purpose: '2' };
      },
    ],
    [
      'endereço',
      (value: any) => {
        value.shipping.pickupAddress = { state: 'PR', street: 'Nova rua' };
      },
    ],
    [
      'quantidade',
      (value: any) => {
        value.items[0].quantity = 2;
      },
    ],
    [
      'ST',
      (value: any) => {
        value.items[0].fiscal.hasSt = true;
      },
    ],
    [
      'terceiros/própria',
      (value: any) => {
        value.items[0].merchandiseOrigin = 'own_production';
      },
    ],
  ])('invalida CFOP/CSOSN manual e prepara novamente ao alterar %s', async (_label, mutate) => {
    const manualFiscalFields = { current: new Map() };
    const initial = structuredClone(order);
    const { result, rerender } = renderHook(
      ({ source }) => useNfeItemEnrichment({ order: source, environment: 2, model: '55', manualFiscalFields }),
      { initialProps: { source: initial } }
    );
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.handleUpdateItemFiscal(0, { cfop: '5102', cst: '102' }));
    expect(result.current.nfeItems[0].fiscal.cst).toBe('102');
    const changed = structuredClone(initial);
    mutate(changed);
    rerender({ source: changed });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.nfeItems[0].fiscal.cst).toBe('103');
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
  });

  it('edição manual de classificação mantém CFOP 5102 e CSOSN 103 por padrão', async () => {
    const manualFiscalFields = { current: new Map() };
    const { result } = renderHook(() =>
      useNfeItemEnrichment({ order, environment: 2, manualFiscalFields })
    );
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94035000' }));
    expect(result.current.nfeItems[0].fiscal).toMatchObject({
      ncm: '94035000',
      cfop: '5102',
      cst: '103',
    });
  });

  it('mudança para SC elimina tributação interna e sugere CFOP interestadual compatível', async () => {
    const manualFiscalFields = { current: new Map() };
    const { result, rerender } = renderHook(
      ({ source }) => useNfeItemEnrichment({ order: source, environment: 2, model: '55', manualFiscalFields }),
      { initialProps: { source: order } }
    );
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    rerender({
      source: {
        ...order,
        customerData: { ...order.customerData, ie: '123456789' },
        fiscalContext: { recipientIeIndicator: '1' },
        shipping: {
          deliveryMethod: 'delivery',
          useCustomerAddress: false,
          deliveryAddress: { state: 'SC' },
        },
      },
    });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.nfeItems[0].fiscal).toMatchObject({ cfop: '6102', cst: '103' });
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
  });
  it('bloqueia a transmissão e identifica o item sem snapshot fiscal preparado', async () => {
    const productIds = Array.from(
      { length: 10 },
      (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`
    );
    const items = productIds.map((productId, index) => ({
      ...order.items[0],
      orderItemId: `TEST_AUT_item-${index + 1}`,
      productId,
      description: `TEST_AUT_ITEM_${index + 1}`,
    }));
    const missingItemNumber = 7;
    items[missingItemNumber - 1].fiscalSnapshotVersion = 0;

    render(
      <NfeEmissionModal
        isOpen
        order={{ ...order, items } as any}
        initialEnvironment={1}
        onClose={vi.fn()}
      />
    );

    await screen.findByTestId('nfe-fiscal-footer-error');
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.stringContaining(`itens ${missingItemNumber}`)
      )
    );
    expect((screen.getByTestId('nfe-emit-button') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId('nfe-fiscal-footer-error').textContent).toContain(`itens ${missingItemNumber}`);
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('prepara CSOSN de NF-e sem recarregar o catálogo de um snapshot completo', async () => {
    const productId = '00000000-0000-4000-8000-000000000001';
    let resolveCsosns!: (items: any[]) => void;
    mocks.prepare.mockReturnValue(
      new Promise((resolve) => {
        resolveCsosns = resolve;
      })
    );
    const batchOrder = {
      ...order,
      id: 'TEST_AUT_parallel',
      items: [{ ...order.items[0], productId }],
    } as any;
    const manualFiscalFields = { current: new Map() };

    const { result } = renderHook(() =>
      useNfeItemEnrichment({
        order: batchOrder,
        environment: 2,
        model: '55',
        manualFiscalFields,
      })
    );

    await waitFor(() => {
      expect(mocks.prepare).toHaveBeenCalledWith('TEST_AUT_parallel');
    });
    expect(result.current.isLoadingFiscalData).toBe(true);

    await act(async () => {
      resolveCsosns([{ itemNumber: 1, csosn: '103', source: 'default', cfop: '5102' }]);
    });

    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.fiscalPreparationError).toBeNull();
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
  });

  it.each([
    { documentId: '   ' },
    { documentId: 'current-attempt', orderId: 'another-order' },
    { documentId: 'current-attempt', environment: 1 },
  ])('bloqueia consulta de tentativa incompatível antes de acessar a API: %j', async (identity) => {
    mocks.emit.mockResolvedValue({ success: false, pending: true, environment: 2, ...identity });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false, pending: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    expect(result.current.emissionResult?.pending).toBe(true);
    mocks.toast.mockClear();
    await act(async () => { await result.current.handleReconcile(); });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalled();
    expect(result.current.emissionResult?.pending).toBe(true);
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });

}
