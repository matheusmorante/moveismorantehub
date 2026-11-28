import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchOrderById: vi.fn(),
  updateOrder: vi.fn(),
  ensureOrderItemsHaveFiscalSnapshots: vi.fn(),
  findAuthorizedFiscalDocument: vi.fn(),
  fetchFiscalDocumentDetails: vi.fn(),
}));

vi.mock('../orderHistoryService', () => ({
  fetchOrderById: mocks.fetchOrderById,
  updateOrder: mocks.updateOrder,
}));
vi.mock('../orderFiscalSnapshotService', () => ({
  ensureOrderItemsHaveFiscalSnapshots: mocks.ensureOrderItemsHaveFiscalSnapshots,
}));
vi.mock('../nfe/findAuthorizedFiscalDocument', () => ({
  findAuthorizedFiscalDocument: mocks.findAuthorizedFiscalDocument,
}));
vi.mock('@/pages/App/FiscalDocuments/services/fiscalDocumentsService', () => ({
  fetchFiscalDocumentDetails: mocks.fetchFiscalDocumentDetails,
}));

import type Order from '../../types/order.type';
import { prepareOrderFiscalSnapshotForEmission } from '../nfeEmissionSnapshotService';

describe('prepareOrderFiscalSnapshotForEmission', () => {
  const legacyItem = {
    itemType: 'product',
    productId: 'product-1',
    description: 'Produto de teste',
    quantity: 1,
    unitPrice: 100,
  };
  const snapshotItem = {
    ...legacyItem,
    fiscalSnapshotVersion: 1,
    fiscal: { commercialUnit: 'UN', taxableUnit: 'UN', ncm: '94036000' },
  };
  const persistedOrder = {
    id: 'order-4787',
    updatedAt: '2026-10-08T13:20:10.716Z',
    status: 'scheduled',
    items: [legacyItem],
    shipping: { deliveryMethod: 'delivery', manipulationType: 'assembled', shippingCost: 25 },
    payments: [{ amount: 125, paymentMethod: 'pix' }],
    totalValue: 125,
  } as unknown as Order;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchOrderById.mockResolvedValue(persistedOrder);
    mocks.ensureOrderItemsHaveFiscalSnapshots.mockResolvedValue([snapshotItem]);
    mocks.findAuthorizedFiscalDocument.mockResolvedValue(null);
  });

  it('recupera do XML autorizado e não altera o pedido já vinculado à NF-e', async () => {
    mocks.findAuthorizedFiscalDocument.mockResolvedValue({
      id: 'document-hml',
      order_id: persistedOrder.id,
      status: 'homologada',
      document_type: 'outbound',
      ambiente: 2,
      modelo: '55',
    });
    mocks.fetchFiscalDocumentDetails.mockResolvedValue({
      document: {
        id: 'document-hml',
        order_id: persistedOrder.id,
        status: 'homologada',
        ambiente: 2,
        modelo: '55',
        xml_nfe: '<NFe><infNFe /></NFe>',
      },
    });

    const prepared = await prepareOrderFiscalSnapshotForEmission(persistedOrder, 2);

    expect(mocks.findAuthorizedFiscalDocument).toHaveBeenCalledWith(persistedOrder.id, {
      throwOnError: true,
      environment: 2,
    });

    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).toHaveBeenCalledWith(
      persistedOrder.items,
      { xml: '<NFe><infNFe /></NFe>', status: 'homologada' }
    );
    expect(prepared.items).toEqual([snapshotItem]);
    expect(mocks.updateOrder).not.toHaveBeenCalled();
  });

  it('recarrega a versão persistida mesmo quando os itens já têm snapshot fiscal', async () => {
    const staleOrder = {
      ...persistedOrder,
      updatedAt: '2026-10-08T13:19:10.716Z',
      items: [snapshotItem],
    } as unknown as Order;
    const currentOrder = {
      ...persistedOrder,
      updatedAt: '2026-10-08T13:21:10.716Z',
      items: [snapshotItem],
    } as unknown as Order;
    mocks.fetchOrderById.mockResolvedValueOnce(currentOrder);

    const prepared = await prepareOrderFiscalSnapshotForEmission(staleOrder, 2);

    expect(mocks.fetchOrderById).toHaveBeenCalledWith(staleOrder.id);
    expect(prepared).toBe(currentOrder);
    expect(mocks.updateOrder).not.toHaveBeenCalled();
  });

  it('abre venda legada com os dados fiscais em memória sem gravar modalidade, itens ou pagamentos', async () => {
    const before = structuredClone(persistedOrder);

    const prepared = await prepareOrderFiscalSnapshotForEmission(persistedOrder, 1);

    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).toHaveBeenCalledWith(
      persistedOrder.items,
      undefined
    );
    expect(prepared).toEqual({ ...before, items: [snapshotItem] });
    expect(persistedOrder).toEqual(before);
    expect(mocks.updateOrder).not.toHaveBeenCalled();
    expect(mocks.fetchOrderById).toHaveBeenCalledTimes(1);
  });

  it('falha fechado se não conseguir verificar a existência de nota autorizada', async () => {
    mocks.findAuthorizedFiscalDocument.mockRejectedValue(new Error('falha de leitura'));

    await expect(prepareOrderFiscalSnapshotForEmission(persistedOrder, 1)).rejects.toThrow(
      'falha de leitura'
    );
    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).not.toHaveBeenCalled();
    expect(mocks.updateOrder).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { ...persistedOrder, updatedAt: undefined, items: [snapshotItem] },
    { ...persistedOrder, updatedAt: 'inválido', items: [snapshotItem] },
    { ...persistedOrder, items: undefined },
    { ...persistedOrder, id: 'outro-pedido', updatedAt: '2026-10-08T13:20:11.716Z', items: [snapshotItem] },
  ])('não abre a emissão com pedido ausente, incompleto ou divergente (%#)', async (saved) => {
    mocks.fetchOrderById.mockResolvedValueOnce(saved);

    await expect(prepareOrderFiscalSnapshotForEmission(persistedOrder, 2)).rejects.toThrow(
      'Não foi possível recarregar o pedido para preparar os dados fiscais.'
    );
    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).not.toHaveBeenCalled();
    expect(mocks.updateOrder).not.toHaveBeenCalled();
  });

  it('limita a espera de leitura do catálogo fiscal', async () => {
    vi.useFakeTimers();
    try {
      mocks.ensureOrderItemsHaveFiscalSnapshots.mockReturnValue(new Promise(() => {}));
      const result = expect(prepareOrderFiscalSnapshotForEmission(persistedOrder, 2)).rejects.toThrow(
        'Não foi possível carregar os dados fiscais dos itens no prazo.'
      );
      await vi.advanceTimersByTimeAsync(15_000);
      await result;
      expect(mocks.updateOrder).not.toHaveBeenCalled();
      expect(mocks.fetchOrderById).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('mantém NCM vazio legível no modal sem alterar a versão da venda', async () => {
    const incompleteItem = { ...snapshotItem, fiscal: { ...snapshotItem.fiscal, ncm: '' } };
    mocks.ensureOrderItemsHaveFiscalSnapshots.mockResolvedValue([incompleteItem]);

    const prepared = await prepareOrderFiscalSnapshotForEmission(persistedOrder, 2);
    expect(prepared.updatedAt).toBe(persistedOrder.updatedAt);
    expect(prepared.items[0].fiscal?.ncm).toBe('');
    expect(mocks.updateOrder).not.toHaveBeenCalled();
  });

  it('não usa XML autorizado de homologação para preparar produção nem altera o pedido protegido', async () => {
    const hmlOrder = {
      ...persistedOrder,
      nfeData: {
        status: 'homologada',
        environment: 2,
        xml: '<NFe><infNFe /></NFe>',
      },
    } as unknown as Order;
    mocks.fetchOrderById.mockResolvedValueOnce(hmlOrder);
    mocks.findAuthorizedFiscalDocument.mockResolvedValue(null);

    const prepared = await prepareOrderFiscalSnapshotForEmission(hmlOrder, 1);

    expect(mocks.findAuthorizedFiscalDocument).toHaveBeenCalledWith(hmlOrder.id, {
      throwOnError: true,
      environment: 1,
    });
    expect(mocks.fetchFiscalDocumentDetails).not.toHaveBeenCalled();
    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).toHaveBeenCalledWith(hmlOrder.items, undefined);
    expect(mocks.updateOrder).not.toHaveBeenCalled();
    expect(prepared.items).toEqual([snapshotItem]);
  });

  it('não consulta documento de outro ambiente ao preparar o formulário', async () => {
    const homologationDocument = {
      id: 'document-hml',
      order_id: persistedOrder.id,
      status: 'homologada',
      document_type: 'outbound',
      ambiente: 2,
      modelo: '65',
    };
    mocks.findAuthorizedFiscalDocument.mockImplementation(
      async (_orderId: string, options: { environment?: number }) =>
        options.environment === undefined ? homologationDocument : null
    );

    const prepared = await prepareOrderFiscalSnapshotForEmission(persistedOrder, 1);

    expect(mocks.findAuthorizedFiscalDocument).toHaveBeenCalledWith(persistedOrder.id, {
      throwOnError: true,
      environment: 1,
    });
    expect(mocks.findAuthorizedFiscalDocument).toHaveBeenCalledTimes(1);
    expect(mocks.fetchFiscalDocumentDetails).not.toHaveBeenCalled();
    expect(mocks.ensureOrderItemsHaveFiscalSnapshots).toHaveBeenCalledWith(
      persistedOrder.items,
      undefined
    );
    expect(mocks.updateOrder).not.toHaveBeenCalled();
    expect(prepared.items).toEqual([snapshotItem]);
  });
});
