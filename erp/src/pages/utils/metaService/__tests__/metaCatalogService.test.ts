import { describe, expect, it, vi, beforeEach } from 'vitest';
import { metaCatalogService } from '../metaCatalogService';
import { metaHttpClient } from '../metaHttpClient';
import { getSettings } from '@/pages/utils/settingsService';
import { META_CATALOG_GLOBAL_PREFIX } from '../../../../../../shared-utils/metaCatalogPayload';

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: vi.fn(),
}));

vi.mock('../metaHttpClient', () => ({
  metaHttpClient: { request: vi.fn() },
}));

const response = (body: unknown, ok = true, status = 200) => ({
  ok,
  status,
  json: async () => body,
}) as Response;

describe('metaCatalogService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        catalogId: '3456789012',
      },
      channelBaseDescriptions: { whatsapp: 'Base institucional personalizada' },
    } as any);

    vi.mocked(metaHttpClient.request).mockResolvedValue(response({
        data: [
          { id: '1', name: 'Mesa Madeira', price: '100,00', visibility: 'published', is_hidden: false },
          { id: '2', name: 'Item Staging', price: '200,00', visibility: 'staging', is_hidden: false },
          { id: '3', name: 'Item Oculto', price: '300,00', visibility: 'published', is_hidden: true },
        ],
      }));
  });

  describe('fetchCatalogProducts', () => {
    it('filtra produtos em staging e produtos com flag is_hidden', async () => {
      const products = await metaCatalogService.fetchCatalogProducts();
      expect(products.length).toBe(1);
      expect(products[0].name).toBe('Mesa Madeira');
      expect(metaHttpClient.request).toHaveBeenCalledWith('list_catalog_products');
      expect(JSON.stringify(vi.mocked(metaHttpClient.request).mock.calls)).not.toContain('accessToken');
    });

    it('retorna array vazio se catalogId não estiver configurado', async () => {
      vi.mocked(getSettings).mockReturnValue({
        whatsappConfig: { catalogId: '' },
      } as any);

      const products = await metaCatalogService.fetchCatalogProducts();
      expect(products).toEqual([]);
      expect(metaHttpClient.request).not.toHaveBeenCalled();
    });
  });

  describe('syncProductToCatalog', () => {
    it('envia requisição com dados formatados para a Meta API', async () => {
      vi.mocked(metaHttpClient.request).mockImplementation(async (operation) =>
        operation === 'check_catalog_batch'
          ? response({ status: 'finished', errors_total_count: 0 })
          : response({ handles: ['h123'] })
      );

      const product = {
        id: 'prod-1',
        code: 'SKU-001',
        name: 'Guarda Roupa',
        description: 'Descrição específica do produto',
        price: 999.9,
        stock: 0,
        image_url: 'https://moveismorante.com.br/foto.png',
        active: true,
      };

      await metaCatalogService.syncProductToCatalog(product, 'UPDATE');
      expect(metaHttpClient.request).toHaveBeenCalledWith('sync_catalog_batch', expect.objectContaining({
        payload: expect.objectContaining({ requests: expect.arrayContaining([expect.objectContaining({ retailer_id: 'SKU-001' })]) }),
      }));
      const request = vi.mocked(metaHttpClient.request).mock.calls[0][1] as any;
      const { data } = request.payload.requests[0];
      expect(data).toMatchObject({ availability: 'in stock', quantity_to_sell_on_facebook: 1 });
      const description = data.description as string;
      expect(description).toBe('Base institucional personalizada\n\nDescrição específica do produto');
      expect(description).not.toContain(META_CATALOG_GLOBAL_PREFIX.trim());
    });

    it('insere aviso de oportunidade em negrito e itálico após a base e antes da descrição do item', async () => {
      vi.mocked(metaHttpClient.request).mockImplementation(async (operation) =>
        operation === 'check_catalog_batch'
          ? response({ status: 'finished', errors_total_count: 0 })
          : response({ handles: ['h_opp'] })
      );

      await metaCatalogService.syncProductToCatalog(
        {
          id: 'prod-opp',
          code: 'SKU-OPP',
          name: 'Sofá Salvado',
          description: 'Sofá retrátil 2,20m',
          price: 1200,
          stock: 1,
          image_url: 'https://moveismorante.com.br/sofa.png',
          active: true,
          is_salvado: true,
          opportunities: {
            id: 'opp-salvado',
            name: 'Queima dos Salvados',
            slug: 'salvado',
            observations: 'Móveis Salvados\n\nPeça única com preço reduzido.',
          },
        },
        'UPDATE'
      );

      const request = vi.mocked(metaHttpClient.request).mock.calls[0][1] as any;
      const description = request.payload.requests[0].data.description as string;
      expect(description).toBe(
        [
          'Base institucional personalizada',
          '*_⚠️ Aviso Importante (Queima dos Salvados):_*',
          '*_Móveis Salvados_*',
          '*_Peça única com preço reduzido._*',
          'Sofá retrátil 2,20m',
        ].join('\n\n')
      );
      expect(description).not.toContain(META_CATALOG_GLOBAL_PREFIX.trim());
    });

    it('aplica a base configurada uma única vez também no envio Graph em lote', async () => {
      vi.mocked(metaHttpClient.request).mockImplementation(async (operation) =>
        operation === 'check_catalog_batch'
          ? response({ status: 'finished', errors_total_count: 0 })
          : response({ handles: ['h_batch'] })
      );

      await metaCatalogService.syncBatchProductsToCatalog([
        {
          id: 'prod-batch',
          code: 'SKU-BATCH',
          name: 'Mesa lateral',
          description: 'Descrição específica do lote',
          price: 250,
          stock: 2,
          images: ['https://cdn.example.test/mesa.png'],
          opportunities: {
            id: 'opp-ult',
            name: 'Última Unidade',
            slug: 'mostruario',
            observations: 'Móvel em última unidade do mostruário.\n\nAproveite!',
          },
        },
      ]);

      const request = vi.mocked(metaHttpClient.request).mock.calls[0][1] as any;
      const description = request.payload.requests[0].data.description as string;
      expect(description).toBe(
        [
          'Base institucional personalizada',
          '*_⚠️ Aviso Importante (Última Unidade):_*',
          '*_Móvel em última unidade do mostruário._*',
          '*_Aproveite!_*',
          'Descrição específica do lote',
        ].join('\n\n')
      );
      expect(description).not.toContain(META_CATALOG_GLOBAL_PREFIX.trim());
    });
  });

  describe('deleteProductFromCatalog', () => {
    it('repete o envio quando o proxy retorna um erro temporário em texto e confirma o lote', async () => {
      vi.mocked(metaHttpClient.request)
        .mockResolvedValueOnce(new Response('A server error has occurred', { status: 500 }))
        .mockResolvedValueOnce(response({ handles: ['h_del'] }))
        .mockResolvedValueOnce(response({ status: 'finished', errors_total_count: 0 }));

      await metaCatalogService.deleteProductFromCatalog('SKU-001');

      expect(vi.mocked(metaHttpClient.request).mock.calls.map(([operation]) => operation)).toEqual([
        'sync_catalog_batch',
        'sync_catalog_batch',
        'check_catalog_batch',
      ]);
    });

    it('executa syncProductToCatalog com a ação DELETE', async () => {
      vi.mocked(metaHttpClient.request).mockImplementation(async (operation) =>
        operation === 'check_catalog_batch'
          ? response({ status: 'finished', errors_total_count: 0 })
          : response({ handles: ['h_del'] })
      );

      await metaCatalogService.deleteProductFromCatalog('SKU-001');
      expect(metaHttpClient.request).toHaveBeenCalledWith('sync_catalog_batch', expect.objectContaining({
        payload: expect.objectContaining({ requests: expect.arrayContaining([expect.objectContaining({ method: 'DELETE', retailer_id: 'SKU-001' })]) }),
      }));
    });
  });

  describe('checkBatchStatus', () => {
    it('consulta endpoint check_batch_request_status com o handle informado', async () => {
      vi.mocked(metaHttpClient.request).mockResolvedValue(response({ status: 'finished' }));

      const result = await metaCatalogService.checkBatchStatus('handle_abc123');
      expect(result.status).toBe('finished');
      expect(metaHttpClient.request).toHaveBeenCalledWith('check_catalog_batch', { handle: 'handle_abc123' });
    });
  });
});
