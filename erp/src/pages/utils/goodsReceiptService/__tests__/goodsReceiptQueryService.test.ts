import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchGoodsReceiptsPage, subscribeToGoodsReceipts } from '../goodsReceiptQueryService';
import { GoodsReceipt } from '../goodsReceipt.types';
import * as storage from '../goodsReceiptStorage';
import { buildPostgrestAccentInsensitiveOrFilter } from '../../../../../../shared-utils/core/searchText';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

// Mock Supabase Query Builder
let mockQueryResult: { data: any[] | null; count: number | null; error: any } = {
  data: [],
  count: 0,
  error: null,
};

const createQueryBuilder = () => {
  const builder: any = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    or: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(() => Promise.resolve(mockQueryResult)),
    limit: vi.fn(() => Promise.resolve(mockQueryResult)),
    then: (resolve: any) => Promise.resolve(mockQueryResult).then(resolve),
  };
  return builder;
};

const currentBuilder = createQueryBuilder();

const createChannel = () => {
  const ch: any = {
    on: vi.fn(() => ch),
    subscribe: vi.fn(() => ch),
  };
  return ch;
};

const currentChannel = createChannel();

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    from: vi.fn(() => currentBuilder),
    channel: vi.fn(() => currentChannel),
    removeChannel: vi.fn(),
  },
}));

describe('goodsReceiptQueryService', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockQueryResult = { data: [], count: 0, error: null };
  });

  describe('fetchGoodsReceiptsPage', () => {
    it('deve buscar página com paginação padrão (page 1, pageSize 15)', async () => {
      mockQueryResult = {
        data: [
          {
            id: '11111111-2222-3333-4444-555555555555',
            receipt_index: 1,
            supplier_name: 'Fornecedor A',
            status: 'received',
            goods_receipt_items: [],
          },
        ],
        count: 1,
        error: null,
      };

      const result = await fetchGoodsReceiptsPage();

      expect(currentBuilder.order.mock.calls).toEqual([
        ['updated_at', { ascending: false }],
        ['id', { ascending: true }],
      ]);
      expect(currentBuilder.range).toHaveBeenCalledWith(0, 14);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(15);
      expect(result.totalCount).toBe(1);
      expect(result.totalPages).toBe(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].supplierName).toBe('Fornecedor A');
    });

    it('deve calcular range e totalPages corretamente com página e tamanho personalizados', async () => {
      mockQueryResult = {
        data: [],
        count: 45,
        error: null,
      };

      const result = await fetchGoodsReceiptsPage({ page: 3, pageSize: 10 });

      expect(currentBuilder.range).toHaveBeenCalledWith(20, 29);
      expect(result.page).toBe(3);
      expect(result.pageSize).toBe(10);
      expect(result.totalCount).toBe(45);
      expect(result.totalPages).toBe(5); // ceil(45 / 10) = 5
    });

    it('deve aplicar filtros de status e busca textual', async () => {
      await fetchGoodsReceiptsPage({
        status: 'draft',
        searchTerm: 'Madeira',
      });

      expect(currentBuilder.eq).toHaveBeenCalledWith('status', 'draft');
      expect(currentBuilder.or).toHaveBeenCalledWith(
        buildPostgrestAccentInsensitiveOrFilter(['supplier_name', 'invoice_number'], 'Madeira')
      );
    });

    it('deve lidar com erro da consulta retornando lista vazia sem quebrar a UI', async () => {
      mockQueryResult = {
        data: null,
        count: null,
        error: new Error('Erro de conexão com o banco'),
      };

      const result = await fetchGoodsReceiptsPage();

      expect(result.items).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(result.totalPages).toBe(0);
    });
  });

  describe('subscribeToGoodsReceipts', () => {
    it('mantém o resultado da leitura Realtime mais nova se as consultas terminarem fora de ordem', async () => {
      vi.useFakeTimers();
      let resolveOld!: (result: { data: unknown[]; count: number; error: null }) => void;
      let resolveNew!: (result: { data: unknown[]; count: number; error: null }) => void;
      const oldResponse = new Promise<{ data: unknown[]; count: number; error: null }>(
        (resolve) => {
          resolveOld = resolve;
        }
      );
      const newResponse = new Promise<{ data: unknown[]; count: number; error: null }>(
        (resolve) => {
          resolveNew = resolve;
        }
      );
      currentBuilder.limit
        .mockReturnValueOnce(oldResponse)
        .mockReturnValueOnce(newResponse);
      const callback = vi.fn();
      let unsubscribe: (() => void) | null = null;

      try {
        unsubscribe = subscribeToGoodsReceipts(callback);
        const receiptsChannelHandler = currentChannel.on.mock.calls.find(
          (call: unknown[]) =>
            (call[1] as { table?: string } | undefined)?.table === 'goods_receipts'
        )?.[2] as (() => void) | undefined;
        expect(receiptsChannelHandler).toBeTypeOf('function');
        receiptsChannelHandler?.();
        await vi.advanceTimersByTimeAsync(3000);
        expect(currentBuilder.limit).toHaveBeenCalledTimes(2);

        resolveNew({
          data: [{
            id: 'dddddddd-4444-3333-4444-555555555555',
            receipt_index: 4,
            supplier_name: 'Fornecedor novo',
            received_at: '2026-10-02T10:00:00Z',
            updated_at: '2026-10-02T10:00:00Z',
            status: 'received',
            goods_receipt_items: [],
          }],
          count: 1,
          error: null,
        });
        await newResponse;
        await vi.waitFor(() => {
          expect(callback.mock.lastCall?.[0].map((receipt: GoodsReceipt) => receipt.id)).toEqual([
            'dddddddd-4444-3333-4444-555555555555',
          ]);
        });

        resolveOld({
          data: [{
            id: 'eeeeeeee-5555-3333-4444-555555555555',
            receipt_index: 5,
            supplier_name: 'Fornecedor antigo',
            received_at: '2026-10-01T10:00:00Z',
            updated_at: '2026-10-01T10:00:00Z',
            status: 'received',
            goods_receipt_items: [],
          }],
          count: 1,
          error: null,
        });
        await oldResponse;
        await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));

        expect(callback).toHaveBeenCalledTimes(1);
        expect(storage.getStoredReceipts().map((receipt) => receipt.id)).toEqual([
          'dddddddd-4444-3333-4444-555555555555',
        ]);
      } finally {
        unsubscribe?.();
      }
    });

    it('não restaura no cache uma exclusão local confirmada enquanto a leitura remota estava pendente', async () => {
      const receiptId = 'cccccccc-3333-3333-4444-555555555555';
      const localDraft: GoodsReceipt = {
        id: receiptId,
        receiptIndex: 3,
        supplierName: 'Fornecedor sintético',
        receivedAt: '2026-10-01T10:00:00Z',
        items: [],
        totalValue: 0,
        status: 'draft',
        isDraft: true,
      };
      storage.saveStoredReceipts([localDraft]);

      let resolveRemote!: (result: { data: unknown[]; count: number; error: null }) => void;
      const remoteResponse = new Promise<{ data: unknown[]; count: number; error: null }>(
        (resolve) => {
          resolveRemote = resolve;
        }
      );
      currentBuilder.limit.mockReturnValue(remoteResponse);
      const callback = vi.fn();
      const unsubscribe = subscribeToGoodsReceipts(callback);

      storage.saveStoredReceipts([]);
      storage.notifyListeners([]);
      expect(callback).toHaveBeenLastCalledWith([]);

      resolveRemote({
        data: [
          {
            id: receiptId,
            receipt_index: 3,
            supplier_name: 'Fornecedor sintético',
            received_at: '2026-10-01T10:00:00Z',
            status: 'draft',
            goods_receipt_items: [],
          },
        ],
        count: 1,
        error: null,
      });
      await remoteResponse;
      await Promise.resolve();

      expect(callback).toHaveBeenCalledTimes(1);
      expect(storage.getStoredReceipts()).toEqual([]);
      unsubscribe();
    });

    it('ordena por ID quando recebimentos recentes têm o mesmo horário de atualização', async () => {
      mockQueryResult = {
        data: [
          {
            id: 'bbbbbbbb-2222-3333-4444-555555555555',
            receipt_index: 2,
            supplier_name: 'Fornecedor B',
            received_at: '2026-10-01T10:00:00Z',
            updated_at: '2026-10-01T10:00:00Z',
            status: 'received',
            goods_receipt_items: [],
          },
          {
            id: 'aaaaaaaa-1111-3333-4444-555555555555',
            receipt_index: 1,
            supplier_name: 'Fornecedor A',
            received_at: '2026-10-01T10:00:00Z',
            updated_at: '2026-10-01T10:00:00Z',
            status: 'received',
            goods_receipt_items: [],
          },
        ],
        count: 2,
        error: null,
      };
      let emittedItems: GoodsReceipt[] = [];
      let resolveLoaded!: () => void;
      const loaded = new Promise<void>((resolve) => {
        resolveLoaded = resolve;
      });

      const unsubscribe = subscribeToGoodsReceipts((items) => {
        emittedItems = items;
        resolveLoaded();
      });
      await loaded;

      expect(currentBuilder.order.mock.calls).toEqual([
        ['updated_at', { ascending: false }],
        ['id', { ascending: true }],
      ]);
      expect(emittedItems.map((receipt) => receipt.id)).toEqual([
        'aaaaaaaa-1111-3333-4444-555555555555',
        'bbbbbbbb-2222-3333-4444-555555555555',
      ]);
      unsubscribe();
    });

    it('deve resolver conflitos entre cache local e banco priorizando STATUS_RANK (estornado > received > draft)', async () => {
      const receiptId = '11111111-2222-3333-4444-555555555555';

      // Localmente o item já foi estornado
      const localReceipt: GoodsReceipt = {
        id: receiptId,
        receiptIndex: 10,
        supplierName: 'Fornecedor X',
        receivedAt: '2026-10-01T10:00:00Z',
        items: [],
        totalValue: 100,
        status: 'estornado',
        isDraft: false,
      };
      storage.saveStoredReceipts([localReceipt]);

      // No banco ainda consta como 'received'
      mockQueryResult = {
        data: [
          {
            id: receiptId,
            receipt_index: 10,
            supplier_name: 'Fornecedor X',
            received_at: '2026-10-01T10:00:00Z',
            status: 'received',
            goods_receipt_items: [],
          },
        ],
        count: 1,
        error: null,
      };

      let emittedItems: GoodsReceipt[] = [];
      const unsubscribe = subscribeToGoodsReceipts((items) => {
        emittedItems = items;
      });

      // Aguarda tick microtarefa
      await new Promise((resolve) => setTimeout(resolve, 50));

      const merged = emittedItems.find((i) => i.id === receiptId);
      // Status estornado tem rank 2 vs received rank 1 -> vence estornado
      expect(merged?.status).toBe('estornado');

      unsubscribe();
    });

    it('não abre canal Realtime para tabelas não publicadas ao assinar e desinscrever', async () => {
      const callback = vi.fn();
      const { unsubscribe } = subscribeToGoodsReceipts(callback, { page: 1 });

      const { supabase } = await import('@/pages/utils/supabaseConfig');

      expect(supabase.channel).not.toHaveBeenCalled();

      unsubscribe();
      expect(supabase.removeChannel).not.toHaveBeenCalled();
    });
  });
});
