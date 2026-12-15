import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInboundMappingSearches } from '../../../mobile/src/features/stock/invoices/modals/inbound-mappings/hooks/useInboundMappingSearches';
import type { MappingItem } from '../../../mobile/src/features/stock/invoices/modals/inbound-mappings/types';
import { useCompositionProductSearch } from '../../../mobile/src/features/compositions/hooks/useCompositionProductSearch';

const mocks = vi.hoisted(() => ({ search: vi.fn(), fetchPage: vi.fn() }));
vi.mock('../../../mobile/src/services/stockService', () => ({ searchInboundInvoiceProducts: mocks.search }));
vi.mock('../../../mobile/src/features/products/services/products/mobileProductFetchService', () => ({
  fetchMobileProductsPage: mocks.fetchPage,
}));

const advance = (ms = 300) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const supplierId = '00000000-0000-4000-8000-000000000001';
const items = [{ itemNumber: 1 }, { itemNumber: 2, linkMode: 'composition' }] as MappingItem[];

describe('sugestões de produtos no app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.search.mockResolvedValue([]);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('editar a segunda linha não repete a primeira busca e um novo vínculo invalida as duas', async () => {
    const { result, rerender } = renderHook((rows) =>
      useInboundMappingSearches({ visible: true, supplierId, items: rows }), { initialProps: items });
    act(() => result.current.setQueries(1, ' mesa '));
    await advance();
    expect(mocks.search).toHaveBeenCalledWith('mesa', supplierId, [], undefined, expect.any(AbortSignal));
    act(() => result.current.setQueries(2, 'kit'));
    await advance();
    expect(mocks.search).toHaveBeenCalledTimes(2);
    expect(mocks.search).toHaveBeenLastCalledWith('kit', supplierId, [], 'composition', expect.any(AbortSignal));
    rerender([...items]);
    await advance();
    expect(mocks.search).toHaveBeenCalledTimes(2);
    rerender([{ ...items[0], matchedProductId: 'produto' }, items[1]]);
    await advance();
    expect(mocks.search).toHaveBeenCalledTimes(4);
    expect(mocks.search.mock.calls[3][2]).toEqual([{ productId: 'produto' }]);
  });

  it('ignora resposta da busca já cancelada e limita a lista de vínculos', async () => {
    let finish!: (rows: unknown[]) => void;
    mocks.search.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    mocks.search.mockResolvedValueOnce(Array.from({ length: 8 }, (_, id) => ({ id })));
    const { result } = renderHook(() => useInboundMappingSearches({ visible: true, supplierId, items }));
    act(() => result.current.setQueries(1, 'a - b'));
    await advance();
    expect(mocks.search).not.toHaveBeenCalled();
    act(() => result.current.setQueries(1, 'arm'));
    await advance();
    act(() => result.current.setQueries(1, 'armário'));
    expect(mocks.search.mock.calls[0][4].aborted).toBe(true);
    await advance();
    await act(async () => finish([{ id: 'obsoleto' }]));
    expect(result.current.products[1].map(p => p.id)).toEqual([0, 1, 2, 3, 4]);
    expect(result.current.productSearchLoading[1]).toBe(false);
  });

  it('busca da composição evita termos curtos, limita variações e cancela ao fechar', async () => {
    mocks.fetchPage.mockResolvedValue({ data: [{ name: 'Café', variations:
      Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: 'Café ' + i })) }] });
    const { result, rerender } = renderHook((visible) => useCompositionProductSearch(visible), { initialProps: true });
    act(() => result.current.setSearchTerm('ca'));
    await advance();
    expect(mocks.fetchPage).not.toHaveBeenCalled();
    act(() => result.current.setSearchTerm('cafe'));
    await advance(299);
    expect(mocks.fetchPage).not.toHaveBeenCalled();
    await advance(1);
    expect(result.current.results).toHaveLength(5);
    expect(mocks.fetchPage.mock.calls[0][2].autocomplete).toBe(true);
    rerender(false);
    expect(mocks.fetchPage.mock.calls[0][2].signal.aborted).toBe(true);
    expect(result.current.results).toEqual([]);
  });
});
