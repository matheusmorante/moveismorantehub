import { expect, it, vi } from 'vitest';
import { applyProductFiltersAndSort } from '../mapping/productFilterBuilder';

export function registerFilterPaginationAndTrashCases(mocks: { from: ReturnType<typeof vi.fn> }): void {
  it('combina categoria com item_type de composição antes de paginar', async () => {
    const categoryQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Sala' }, error: null }),
    };
    const categoryLinksQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) =>
        resolve({ data: [{ product_id: 'composition-1' }], error: null })
      ),
    };
    mocks.from.mockImplementation((table: string) =>
      table === 'categories' ? categoryQuery : categoryLinksQuery
    );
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
      { itemType: 'composition', category: 'category-1' },
      { orderColumn: 'created_at', ascending: false, from: 10, to: 19 }
    );

    expect(productQuery.eq).toHaveBeenCalledWith('item_type', 'composition');
    expect(productQuery.or).toHaveBeenCalledWith(
      'category_id.eq.category-1,category.eq."Sala",id.in.(composition-1)'
    );
    expect(productQuery.range).toHaveBeenCalledWith(10, 19);
    expect(productQuery.eq.mock.invocationCallOrder[1]).toBeLessThan(
      productQuery.range.mock.invocationCallOrder[0]
    );
    expect(
      productQuery.or.mock.invocationCallOrder.some(
        (callOrder: number) => callOrder < productQuery.range.mock.invocationCallOrder[0]
      )
    ).toBe(true);
  });

  it('combina situação no ERP e status do Catálogo em composições antes de paginar', async () => {
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 7, error: null })),
    };

    await applyProductFiltersAndSort(
      productQuery,
      {
        itemType: 'composition',
        isDraft: false,
        activeOnly: false,
        status: 'hidden',
      },
      { orderColumn: 'created_at', ascending: false, from: 10, to: 19 }
    );

    expect(productQuery.eq).toHaveBeenCalledWith('item_type', 'composition');
    expect(productQuery.not).toHaveBeenCalledWith('is_draft', 'is', true);
    expect(productQuery.filter).toHaveBeenCalledWith('status', 'isdistinct', 'draft');
    expect(productQuery.eq).toHaveBeenCalledWith('active', false);
    expect(productQuery.eq).toHaveBeenCalledWith('status', 'hidden');
    expect(productQuery.range).toHaveBeenCalledWith(10, 19);

    const filterCallOrders = [
      ...productQuery.eq.mock.invocationCallOrder,
      ...productQuery.not.mock.invocationCallOrder,
      ...productQuery.filter.mock.invocationCallOrder,
    ];
    expect(filterCallOrders.every((callOrder) => callOrder < productQuery.range.mock.invocationCallOrder[0])).toBe(true);
  });

  it('filtra produtos padrão pelo status do Catálogo antes do intervalo da página', async () => {
    const productQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], count: 11, error: null })),
    };

    await applyProductFiltersAndSort(
      productQuery,
      { excludeItemType: 'composition', status: 'published' },
      { orderColumn: 'created_at', ascending: false, from: 10, to: 19 }
    );

    expect(productQuery.filter).toHaveBeenCalledWith('item_type', 'isdistinct', 'composition');
    expect(productQuery.eq).toHaveBeenCalledWith('status', 'published');
    expect(productQuery.range).toHaveBeenCalledWith(10, 19);
    expect(productQuery.eq.mock.invocationCallOrder.at(-1)).toBeLessThan(
      productQuery.range.mock.invocationCallOrder[0]
    );
  });

  it('busca na lixeira somente itens excluídos e omite rascunhos', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, {
      showTrash: true,
      activeOnly: false,
    });

    expect(mockQuery.eq).toHaveBeenCalledWith('deleted', true);
    expect(mockQuery.eq).not.toHaveBeenCalledWith('active', false);
    expect(mockQuery.or).not.toHaveBeenCalledWith('active.eq.false,deleted.eq.true');
    expect(mockQuery.not).toHaveBeenCalledWith('is_draft', 'is', true);
    expect(mockQuery.filter).toHaveBeenCalledWith('status', 'isdistinct', 'draft');
  });

  it('does not apply the default deactivated-product filter to the trash', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, {
      showTrash: true,
      includeDeactivated: false,
    });

    expect(mockQuery.eq).toHaveBeenCalledWith('deleted', true);
    expect(mockQuery.or).not.toHaveBeenCalledWith('active.eq.true,is_draft.eq.true');
  });

  it('exclui rascunhos legados pelo status ao solicitar registros não rascunho', async () => {
    const mockQuery: any = {
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      filter: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [], error: null })),
    };

    await applyProductFiltersAndSort(mockQuery, { isDraft: false });

    expect(mockQuery.not).toHaveBeenCalledWith('is_draft', 'is', true);
    expect(mockQuery.filter).toHaveBeenCalledWith('status', 'isdistinct', 'draft');
  });
}
