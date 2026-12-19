import { expect, it, vi } from 'vitest';
import { applyProductFiltersAndSort } from '../mapping/productFilterBuilder';
import { PRODUCT_LIST_PRODUCT_ITEM_TYPE_FILTER } from '../../../../../../shared-utils/productListTypeFilters';
import { PRODUCT_LIST_DRAFT_FILTER } from '../../../../../../shared-utils/productListDraftFilters';

export function registerFilterCancellationAndBaseCases(mocks: { from: ReturnType<typeof vi.fn> }): void {
  it('cancela a busca de variações e não inicia a página após o cancelamento', async () => {
    const controller = new AbortController();
    let completeVariation!: (value: { data: any[]; error: null }) => void;
    let variationSignal: AbortSignal | undefined;
    const variationRequest = new Promise<{ data: any[]; error: null }>((resolve) => { completeVariation = resolve; });
    const variationQuery: any = {
      select: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      abortSignal: vi.fn((signal: AbortSignal) => { variationSignal = signal; return variationRequest; }),
    };
    mocks.from.mockReturnValueOnce(variationQuery);
    const productQuery: any = { eq: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis() };
    const request = applyProductFiltersAndSort(productQuery, { search: 'mesa' }, undefined, controller.signal);

    controller.abort();
    expect(variationSignal?.aborted).toBe(true);
    completeVariation({ data: [{ product_id: 'product-1' }], error: null });
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    expect(productQuery.or).not.toHaveBeenCalled();
  });

  it('propaga o cancelamento à consulta paginada de produtos', async () => {
    const controller = new AbortController();
    let productSignal: AbortSignal | undefined;
    let completePage!: (value: { data: any[]; error: null }) => void;
    const page = new Promise<{ data: any[]; error: null }>((resolve) => { completePage = resolve; });
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      abortSignal: vi.fn((signal: AbortSignal) => { productSignal = signal; return page; }),
    };
    const request = applyProductFiltersAndSort(productQuery, {}, undefined, controller.signal);
    controller.abort();
    expect(productSignal?.aborted).toBe(true);
    completePage({ data: [], error: null });
    await request;
  });

  it('aborta a consulta paginada e propaga timeout ao chamador', async () => {
    vi.useFakeTimers();
    let receivedSignal: AbortSignal | undefined;
    const pendingRequest = new Promise<never>(() => undefined);
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      abortSignal: vi.fn((signal: AbortSignal) => {
        receivedSignal = signal;
        return pendingRequest;
      }),
    };
    const request = applyProductFiltersAndSort(
      mockQuery,
      {},
      { orderColumn: 'created_at', ascending: false, from: 0, to: 14 }
    );
    const assertion = expect(request).rejects.toThrow('limite de 10000 ms');

    try {
      await vi.advanceTimersByTimeAsync(10_000);
      await assertion;

      expect(mockQuery.abortSignal).toHaveBeenCalledOnce();
      expect(receivedSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aplica filtro de fornecedor quando supplierId é fornecido', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { supplierId: 'forn-123' });

    expect(mockQuery.or).toHaveBeenCalledWith(
      'supplier_id.eq.forn-123,main_supplier_id.eq.forn-123,supplier_ids.cs.{"forn-123"}'
    );
  });

  it('não adiciona filtro de fornecedor quando supplierId não é fornecido', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, {});

    expect(mockQuery.or).not.toHaveBeenCalledWith(expect.stringContaining('supplier_id.eq.'));
  });

  it('filtra Somente Produtos incluindo produtos, composições e registros legados', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { category: 'Produtos' });

    expect(mockQuery.or).toHaveBeenCalledWith(PRODUCT_LIST_PRODUCT_ITEM_TYPE_FILTER);
  });

  it('filtra rascunhos por is_draft ou pelo status legado', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { isDraft: true });

    expect(mockQuery.or).toHaveBeenCalledWith(PRODUCT_LIST_DRAFT_FILTER);
    expect(mockQuery.eq).not.toHaveBeenCalledWith('is_draft', true);
  });

  it('filtra categoria por UUID primário, relação normalizada e nome legado', async () => {
    const categoryQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Sala' }, error: null }),
    };
    const categoryLinksQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) =>
        resolve({ data: [{ product_id: 'product-1' }, { product_id: 'product-2' }], error: null })
      ),
    };
    mocks.from.mockImplementation((table: string) =>
      table === 'categories' ? categoryQuery : categoryLinksQuery
    );
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { category: 'category-1' });

    expect(categoryQuery.eq).toHaveBeenCalledWith('id', 'category-1');
    expect(categoryLinksQuery.eq).toHaveBeenCalledWith('category_id', 'category-1');
    expect(mockQuery.or).toHaveBeenCalledWith(
      'category_id.eq.category-1,category.eq."Sala",id.in.(product-1,product-2)'
    );
    expect(mockQuery.eq).not.toHaveBeenCalledWith('category', 'category-1');
  });
}
