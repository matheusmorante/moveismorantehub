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

export function registerNfeEmissionRecipientValidationCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('exige e persiste a finalidade da compra antes de resolver o modelo fiscal', async () => {
    const unspecifiedOrder = structuredClone(order);
    unspecifiedOrder.shipping = {
      deliveryMethod: 'delivery',
      deliveryAddress: { state: 'SC' },
      manipulationType: 'assembled',
      shippingCost: 25,
    };
    unspecifiedOrder.fiscalContext = { finalConsumer: true };
    unspecifiedOrder.totalValue = 725;
    const originalSale = structuredClone(unspecifiedOrder);
    render(<NfeEmissionModal isOpen order={unspecifiedOrder} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByRole('tab', { name: 'Transporte' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Informar entrega ao cliente?' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Informações Gerais' }));
    expect(screen.getByText(/Modelo fiscal a definir/)).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Selecione a finalidade' })).toBeTruthy();
    const purpose = screen.getByLabelText('Finalidade da compra');
    fireEvent.change(purpose, { target: { value: 'use_consumption' } });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText(/NF-e · modelo 55 necessária/)).toBeTruthy());
    expect(mocks.saveDraft.mock.calls[0][0]).toMatchObject({
      orderId: unspecifiedOrder.id, environment: DEFAULT_NFE_ENVIRONMENT,
    });
    const environmentDraft = mocks.saveDraft.mock.calls[0][0].draft;
    expect(environmentDraft).toMatchObject({
      acquisitionPurpose: 'use_consumption',
      items: expect.any(Array),
    });
    expect(environmentDraft).not.toHaveProperty('fiscalContext');
    expect(screen.getByText(/NF-e · modelo 55 necessária/)).toBeTruthy();
    expect(purpose.className).toContain('border-0');
    expect(purpose.className).toContain('border-b-2');
    expect(purpose.className).toContain('focus:border-blue-600');
    expect(screen.getByRole('option', { name: 'Uso / consumo próprio' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Revenda' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Ativo imobilizado' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /^(Sim|Não)/ })).toBeNull();
    expect(screen.queryByLabelText('Entrega própria da loja')).toBeNull();
    expect(screen.queryByLabelText('Cartão em terminal separado')).toBeNull();
    fireEvent.change(purpose, { target: { value: 'resale' } });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/NF-e · modelo 55 necessária/)).toBeTruthy();
    expect(screen.getByText(/Mercadoria destinada à revenda/)).toBeTruthy();
    expect(unspecifiedOrder.fiscalContext).toEqual({ finalConsumer: true });
    expect(unspecifiedOrder.nfeDraft).toBeUndefined();
    expect(unspecifiedOrder).toEqual(originalSale);
  });

  it('não usa indFinal=true como padrão quando o pedido não tem finalidade persistida', () => {
    const unspecifiedOrder = structuredClone(order);
    unspecifiedOrder.shipping = { deliveryMethod: 'delivery', deliveryAddress: { state: 'SC' } };
    unspecifiedOrder.fiscalContext = { finalConsumer: true };
    const { result } = renderHook(() => useNfeEmission(unspecifiedOrder));
    expect(result.current.acquisitionPurpose).toBeNull();
    expect(result.current.finalConsumer).toBeUndefined();
    expect(result.current.modelDecision).toMatchObject({ status: 'blocked' });
  });

  it('mantém emissão bloqueada se a persistência da finalidade falhar', async () => {
    const unspecifiedOrder = structuredClone(order);
    unspecifiedOrder.shipping = { deliveryMethod: 'delivery', deliveryAddress: { state: 'SC' } };
    const failureMessage = 'Não foi possível salvar o rascunho fiscal.';
    mocks.saveDraft.mockRejectedValueOnce(new Error(failureMessage));
    const { result } = renderHook(() => useNfeEmission(unspecifiedOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleAcquisitionPurposeChange('use_consumption'));
    expect(result.current.acquisitionPurpose).toBeNull();
    expect(result.current.finalConsumer).toBeUndefined();
    await act(async () => result.current.handlePreviewXml());
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.preview).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(failureMessage);
  });

  it('bloqueia NF-e 55 sem CPF/CNPJ antes de chamar a emissão', async () => {
    const deliveryOrder: any = {
      ...order,
      id: 'delivery-missing-tax-id',
      shipping: { deliveryMethod: 'delivery', deliveryAddress: { state: 'PR' } },
      fiscalContext: { acquisitionPurpose: 'resale', finalConsumer: false },
      customerData: { fullName: 'Cliente', personType: 'PF' },
    };
    const { result } = renderHook(() => useNfeEmission(deliveryOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handlePreviewXml());
    expect(result.current.recipientTaxIdError).toBe(
      'A NF-e modelo 55 desta venda doméstica exige CPF do destinatário.'
    );
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(
      'A NF-e modelo 55 desta venda doméstica exige CPF do destinatário.'
    );
  });

  it('permite emitir NFC-e modelo 65 de retirada abaixo de R$ 10.000 sem exigir CPF ou CNPJ', async () => {
    const nfcePickupOrder: any = {
      ...order,
      id: 'nfce-pickup-without-tax-id',
      shipping: { deliveryMethod: 'pickup' },
      customerData: { fullName: 'Consumidor', personType: 'PF' },
      paymentsSummary: { totalOrderValue: 4500 },
      fiscalContext: {
        acquisitionPurpose: 'use_consumption',
        finalConsumer: true,
        presence: '4',
      },
    };
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    render(<NfeEmissionModal isOpen order={nfcePickupOrder} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByRole('tab', { name: 'Informações do Cliente' }));
    expect(screen.getByLabelText('CPF')).toBeTruthy();
    expect(screen.getByText('Identificação não exigida')).toBeTruthy();
    expect(
      screen.getByText('Documento opcional nesta NFC-e; se informado, será validado.')
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(mocks.emit.mock.calls[0][6]).toBe('');
  });

  it('exige CPF/CNPJ para NFC-e não presencial, mesmo abaixo de R$ 10.000', async () => {
    const nfceDeliveryOrder: any = {
      ...order,
      id: 'nfce-delivery-without-tax-id',
      shipping: { deliveryMethod: 'delivery', deliveryAddress: { state: 'PR' } },
      customerData: { fullName: 'Consumidor', personType: 'PF' },
      paymentsSummary: { totalOrderValue: 4500 },
      fiscalContext: { acquisitionPurpose: 'use_consumption', finalConsumer: true },
    };
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    render(<NfeEmissionModal isOpen order={nfceDeliveryOrder} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByRole('tab', { name: 'Transporte' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Informar entrega ao cliente?' }));
    await requestXmlPreview();
    fireEvent.click(screen.getByRole('tab', { name: 'Informações do Cliente' }));
    expect(
      await screen.findByText(
        'Como este pedido será entregue no endereço do cliente, o CPF do destinatário é obrigatório para a NFC-e.'
      )
    ).toBeTruthy();
    expect(mocks.preview).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('bloqueia NFC-e modelo 65 a partir de R$ 10.000 quando não há CPF/CNPJ', async () => {
    const highValueNfceOrder: any = {
      ...order,
      id: 'nfce-high-value-without-tax-id',
      shipping: { deliveryMethod: 'pickup' },
      customerData: { fullName: 'Consumidor', personType: 'PF' },
      paymentsSummary: { totalOrderValue: 12000 },
      fiscalContext: { acquisitionPurpose: 'use_consumption', finalConsumer: true },
    };
    render(<NfeEmissionModal isOpen order={highValueNfceOrder} onClose={vi.fn()} />);
    await requestXmlPreview();
    const field = await screen.findByLabelText(/CPF/);
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
    expect(
      await screen.findByText(
        'Esta NFC-e tem valor igual ou superior a R$ 10.000; informe o CPF do destinatário.'
      )
    ).toBeTruthy();
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('destaca o campo de destinatário no modal e mantém a emissão parada para NF-e 55', async () => {
    const deliveryOrder: any = {
      ...order,
      id: 'delivery-missing-tax-id-ui',
      shipping: { deliveryMethod: 'delivery', deliveryAddress: { state: 'PR' } },
      fiscalContext: { acquisitionPurpose: 'resale', finalConsumer: false },
      customerData: { fullName: 'Cliente', personType: 'PF' },
    };
    render(<NfeEmissionModal isOpen order={deliveryOrder} onClose={vi.fn()} />);
    await requestXmlPreview();
    const field = await screen.findByLabelText(/CPF/);
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
    expect(field.getAttribute('aria-describedby')).toBe('nfe-recipient-tax-id-error');
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('usa o CPF válido digitado apenas para esta emissão sem gravá-lo no pedido', async () => {
    const deliveryOrder: any = {
      ...order,
      id: 'delivery-temporary-tax-id',
      shipping: { deliveryMethod: 'delivery', deliveryAddress: { state: 'PR' } },
      customerData: { fullName: 'Cliente', personType: 'PF', ieIndicator: '1', ie: '1234567890' },
    };
    const original = structuredClone(deliveryOrder);
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    const { result } = renderHook(() => useNfeEmission(deliveryOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.setRecipientTaxId('123.456.789-09'));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handlePreviewXml());
    await act(async () => result.current.handleEmit());
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(mocks.emit.mock.calls[0][6]).toBe('123.456.789-09');
    expect(deliveryOrder).toEqual(original);
  });

  it('mantém todos os campos após fechar/desmontar e reabrir o modal, sem alterar pedido', async () => {
    const original = structuredClone(order);
    const changes = { ncm: '94034000', cfop: '5102', origem: '2', cest: '2804400', cst: '102' };
    const reopenOrder = { ...order, id: 'reopen-order' };
    const first = renderHook(() => useNfeEmission(reopenOrder));
    await waitFor(() => expect(first.result.current.nfeItems[0]?.fiscal.cst).toBe('103'));
    act(() => first.result.current.handleUpdateItemFiscal(0, changes));
    first.unmount();
    const reopened = renderHook(() => useNfeEmission(reopenOrder));
    await waitFor(() =>
      expect(reopened.result.current.nfeItems[0]?.fiscal.csosnSource).toBe('manual')
    );
    expect(reopened.result.current.nfeItems[0].fiscal).toMatchObject({
      ...changes,
      csosnSource: 'manual',
    });
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    await act(async () => reopened.result.current.handlePreviewXml());
    await act(async () => reopened.result.current.handleEmit());
    expect(mocks.emit.mock.calls[0][0].items[0].fiscal).toMatchObject(changes);
    expect(order).toEqual(original);
  });

  it('exibe no modal produtos cadastrados, usados, salvados e avulsos sem cadastro', async () => {
    mocks.prepare.mockResolvedValue([
      { itemNumber: 1, csosn: '103', source: 'default' },
      { itemNumber: 2, csosn: '103', source: 'default' },
      { itemNumber: 3, csosn: '103', source: 'default' },
      { itemNumber: 4, csosn: '103', source: 'default' },
    ]);
    const orderWithAllOrigins: any = {
      ...order,
      id: 'all-stock-origins-order',
      items: [
        {
          ...order.items[0],
          orderItemId: 'new-stock',
          productId: 'product-new',
          itemType: 'product',
          condition: 'novo',
          description: 'Produto de estoque novo',
        },
        {
          ...order.items[0],
          orderItemId: 'used-stock',
          productId: undefined,
          variationId: undefined,
          isTemporaryProduct: true,
          itemType: 'product',
          condition: 'usado',
          description: 'Produto usado sem vínculo de estoque',
        },
        {
          ...order.items[0],
          orderItemId: 'salvaged-stock',
          productId: undefined,
          variationId: undefined,
          isTemporaryProduct: true,
          itemType: 'product',
          condition: 'salvado',
          description: 'Produto salvado sem vínculo de estoque',
        },
        {
          ...order.items[0],
          orderItemId: 'unregistered',
          productId: undefined,
          variationId: undefined,
          isTemporaryProduct: true,
          itemType: 'product',
          description: 'Item avulso não cadastrado',
        },
        {
          ...order.items[0],
          orderItemId: 'service',
          itemType: 'service',
          description: 'Serviço de montagem',
        },
      ],
    };

    render(<PostOrderActionsModal order={orderWithAllOrigins} onClose={vi.fn()} />);
    fireEvent.click(
      screen.getByRole('button', { name: /Emissão de NF de saída|Emitir nota fiscal de saída/i })
    );

    // No novo fluxo, o clique abre primeiramente a escolha de ambiente
    expect(await screen.findByRole('dialog', { name: 'Emitir nota fiscal de saída' })).toBeTruthy();
    // Clica em Homologação para abrir o formulário de emissão
    fireEvent.click(screen.getByRole('button', { name: /Homologação/i }));

    fireEvent.click(await screen.findByRole('tab', { name: 'Itens' }));
    for (const description of [
      'Produto de estoque novo',
      'Produto usado sem vínculo de estoque',
      'Produto salvado sem vínculo de estoque',
      'Item avulso não cadastrado',
    ]) {
      expect(await screen.findByText(description)).toBeTruthy();
    }
    await waitFor(() => expect(screen.queryByText(/Carregando NCMs e dados fiscais/)).toBeNull());
    expect(screen.getByText('4 produto(s) • 3 não cadastrado(s) no ERP')).toBeTruthy();
    expect(screen.queryByText('Serviço de montagem')).toBeNull();
  });

}
