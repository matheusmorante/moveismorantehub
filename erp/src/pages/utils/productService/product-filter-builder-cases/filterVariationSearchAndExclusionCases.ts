import { expect, it, vi } from 'vitest';
import { applyProductFiltersAndSort } from '../mapping/productFilterBuilder';

export function registerFilterVariationSearchAndExclusionCases(mocks: { from: ReturnType<typeof vi.fn> }): void {
  it('propaga falha ao consultar nomes de variações em vez de retornar busca parcial', async () => {
    const variationError = new Error('falha ao consultar variações');
    const variationQuery: any = {
      select: vi.fn(() => variationQuery),
      or: vi.fn(() => variationQuery),
      limit: vi.fn(async () => ({ data: null, error: variationError })),
    };
    mocks.from.mockReturnValue(variationQuery);
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
    };

    await expect(
      applyProductFiltersAndSort(productQuery, { search: 'mesa' })
    ).rejects.toBe(variationError);
    expect(productQuery.or).not.toHaveBeenCalled();
  });

  it('filtra produtos e variações no servidor antes da paginação no autocomplete', async () => {
    mocks.from.mockClear();
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      abortSignal: vi.fn(async () => ({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(productQuery, {
      search: 'arm',
      searchVariationsAsEmbed: true,
    }, { orderColumn: 'created_at', ascending: false, from: 0, to: 24 });

    expect(mocks.from).not.toHaveBeenCalled();
    expect(productQuery.or).toHaveBeenCalledWith(
      expect.stringContaining('sku.imatch.'),
      { referencedTable: 'search_variations' },
    );
    expect(productQuery.or).toHaveBeenCalledWith(expect.stringContaining('search_variations.not.is.null'));
    expect(productQuery.range).toHaveBeenCalledWith(0, 24);
  });

  it('recusa resultado truncado quando a busca excede o limite de variações', async () => {
    const variationQuery: any = {
      select: vi.fn(() => variationQuery),
      or: vi.fn(() => variationQuery),
      limit: vi.fn(async () => ({
        data: Array.from({ length: 101 }, (_, index) => ({ product_id: `parent-${index}` })),
        error: null,
      })),
    };
    mocks.from.mockReturnValue(variationQuery);
    const productQuery: any = { eq: vi.fn().mockReturnThis() };

    await expect(
      applyProductFiltersAndSort(productQuery, { search: 'mesa' })
    ).rejects.toMatchObject({
      name: 'ProductVariationSearchTooBroadError',
      message: expect.stringContaining('Refine o termo'),
    });
    expect(variationQuery.limit).toHaveBeenCalledWith(101);
  });

  it('mantém produtos legados sem item_type ao excluir composições', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { excludeItemType: 'composition' });

    expect(mockQuery.filter).toHaveBeenCalledWith('item_type', 'isdistinct', 'composition');
    expect(mockQuery.neq).not.toHaveBeenCalledWith('item_type', 'composition');
  });

  it('isola composições antes de paginar o intervalo solicitado', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 21, error: null })),
    };

    await applyProductFiltersAndSort(
      mockQuery,
      { itemType: 'composition' },
      { orderColumn: 'created_at', ascending: false, from: 10, to: 19 }
    );

    expect(mockQuery.eq).toHaveBeenCalledWith('item_type', 'composition');
    expect(mockQuery.range).toHaveBeenCalledWith(10, 19);
    expect(mockQuery.eq.mock.invocationCallOrder[0]).toBeLessThan(
      mockQuery.range.mock.invocationCallOrder[0]
    );
  });

  it('busca uma composição por código do pai e SKU da variação sem perder o filtro de tipo', async () => {
    const variationQuery: any = {
      select: vi.fn(() => variationQuery),
      or: vi.fn(() => variationQuery),
      limit: vi.fn().mockResolvedValue({ data: [{ product_id: 'composition-parent' }], error: null }),
    };
    mocks.from.mockReturnValue(variationQuery);
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 21, error: null })),
    };

    await applyProductFiltersAndSort(
      productQuery,
      { itemType: 'composition', search: 'KTX', isDraft: false, status: 'hidden' },
      { orderColumn: 'created_at', ascending: false, from: 10, to: 19 }
    );

    expect(variationQuery.or).toHaveBeenCalledWith(expect.stringContaining('name.imatch.'));
    expect(variationQuery.or).toHaveBeenCalledWith(expect.stringContaining('sku.imatch.'));
    expect(productQuery.eq).toHaveBeenCalledWith('item_type', 'composition');
    expect(productQuery.not).toHaveBeenCalledWith('is_draft', 'is', true);
    expect(productQuery.filter).toHaveBeenCalledWith('status', 'isdistinct', 'draft');
    expect(productQuery.eq).toHaveBeenCalledWith('status', 'hidden');
    expect(productQuery.or).toHaveBeenCalledWith(
      expect.stringContaining('name.imatch.')
    );
    expect(productQuery.or).toHaveBeenCalledWith(expect.stringContaining('id.eq.composition-parent'));
    expect(productQuery.range).toHaveBeenCalledWith(10, 19);
    const filterCallOrders = [
      ...productQuery.eq.mock.invocationCallOrder,
      ...productQuery.not.mock.invocationCallOrder,
      ...productQuery.filter.mock.invocationCallOrder,
      ...productQuery.or.mock.invocationCallOrder,
    ];
    expect(filterCallOrders.every((callOrder) => callOrder < productQuery.range.mock.invocationCallOrder[0])).toBe(true);
  });

  it('exclui artefatos de teste do total antes de paginar a lista', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 0, error: null })),
    };

    await applyProductFiltersAndSort(
      mockQuery,
      { excludeTestProducts: true },
      { orderColumn: 'created_at', ascending: false, from: 0, to: 14 }
    );

    expect(mockQuery.or).toHaveBeenCalledWith(
      expect.stringContaining('technical_specs->testArtifact->>is_test')
    );
    expect(mockQuery.or.mock.invocationCallOrder.at(-1)).toBeLessThan(
      mockQuery.range.mock.invocationCallOrder[0]
    );
  });

  it('não exclui produtos de teste quando a lista pede exibição administrativa', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 0, error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { excludeTestProducts: false });

    expect(mockQuery.or).not.toHaveBeenCalledWith(
      expect.stringContaining('technical_specs->testArtifact')
    );
  });
}
