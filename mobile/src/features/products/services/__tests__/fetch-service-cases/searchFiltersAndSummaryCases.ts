import { expect, it, vi } from 'vitest';
import { fetchMobileProductsPage } from '../../products/mobileProductFetchService';
import { PRODUCT_LIST_DRAFT_FILTER } from '../../../../../../../shared-utils/productListDraftFilters';
import { NON_TEST_PRODUCT_ARTIFACT_FILTER } from '../../../../../../../shared-utils/testing/testArtifactQueries';

type FetchServiceCaseContext = {
  supabaseMock: { from: ReturnType<typeof vi.fn>; rpc: ReturnType<typeof vi.fn> };
};

export function registerSearchFiltersAndSummaryCases({ supabaseMock }: FetchServiceCaseContext) {
  it.each(['autocomplete', 'manualStockAdjustmentSearch', 'compositionCandidateSearch'])(
    'busca curta em %s filtra variações na mesma chamada sem mídia, categorias ou contagem', async (mode) => {
      const query: any = {};
      for (const method of ['select', 'or', 'eq', 'filter', 'not', 'order']) {
        query[method] = vi.fn(() => query);
      }
      query.range = vi.fn().mockResolvedValue({
        data: [{ id: 'prod', code: '000212', name: 'Armário', active: true, category_id: 'cat',
          product_variations: [{ id: 'var', name: 'Armário', sku: 'AR-1', stock: 9, active: true }] }],
        error: null,
      });
      supabaseMock.from.mockReturnValue(query);
      const result = await fetchMobileProductsPage(1, 20, {
        search: 'arm', [mode]: true, includeTotal: false, includeTrashEligibility: false, throwOnError: true,
      });
      expect(result.data[0].variations[0]).toMatchObject({ id: 'var', sku: 'AR-1', stock: 9 });
      expect(supabaseMock.from).toHaveBeenCalledTimes(1);
      expect(supabaseMock.from).toHaveBeenCalledWith('products');
      const [columns, config] = query.select.mock.calls[0];
      expect(config).toEqual({});
      expect(columns).toContain('search_variations:product_variations()');
      expect(columns).not.toMatch(/\*|product_categories|product_images/);
      expect(columns.split('product_variations(')[0].split(',')).not.toContain('sku');
      expect(columns.split('product_variations(')[1].split(',')).not.toContain('deleted');
      expect(query.or).toHaveBeenCalledWith(expect.stringContaining('sku.imatch'), { referencedTable: 'search_variations' });
      expect(query.or).toHaveBeenCalledWith(expect.stringContaining('search_variations.not.is.null'));
      expect(query.or.mock.invocationCallOrder.at(-1)).toBeLessThan(query.range.mock.invocationCallOrder[0]);
    }
  );

  it.each([true, false])(
    'cancela a elegibilidade da Lixeira quando a página sai de uso (resumo %s)',
    async (summaryOnly) => {
      const controller = new AbortController();
      const query: any = {};
      for (const method of ['select', 'or', 'eq', 'order']) query[method] = vi.fn(() => query);
      const id = '01234567-89ab-4cde-8fab-0123456789ab';
      query.range = vi.fn().mockResolvedValue({
        data: [{ id, name: 'Mesa', active: true, product_variations: [] }],
        count: 1,
        error: null,
      });
      supabaseMock.from.mockReturnValue(query);
      const abortSignal = vi.fn((signal: AbortSignal) => new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve({ data: [], error: null }), { once: true });
      }));
      supabaseMock.rpc.mockReturnValueOnce({ abortSignal });

      const pending = fetchMobileProductsPage(1, 15, {
        signal: controller.signal, summaryOnly, includeTrashEligibility: true,
      });
      await vi.waitFor(() => expect(abortSignal).toHaveBeenCalledOnce());
      expect(supabaseMock.rpc).toHaveBeenCalledWith('get_products_trash_eligibility', {
        p_product_ids: [id],
      });
      controller.abort();
      await expect(pending).rejects.toThrow('cancelada');
      expect(abortSignal.mock.calls[0][0].aborted).toBe(true);
    }
  );

  it('interrompe a primeira etapa da busca longa sem disparar a segunda após cancelamento', async () => {
    const controller = new AbortController();
    const query: any = {};
    for (const method of ['select', 'or', 'eq', 'limit']) query[method] = vi.fn(() => query);
    query.abortSignal = vi.fn((signal: AbortSignal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve({ data: [], error: null }));
    }));
    supabaseMock.from.mockReturnValue(query);
    const pending = fetchMobileProductsPage(1, 20, {
      search: 'balcão florença pia', autocomplete: true, signal: controller.signal, throwOnError: true,
    });
    expect(supabaseMock.from).toHaveBeenLastCalledWith('product_variations');
    controller.abort();
    await expect(pending).rejects.toThrow('cancelada');
    expect(query.abortSignal).toHaveBeenCalledOnce();
  });

  it('aborta a consulta paginada e propaga timeout para o estado de erro', async () => {
    vi.useFakeTimers();
    let receivedSignal: AbortSignal | undefined;
    const pendingRequest = new Promise<never>(() => undefined);
    const query: any = {};
    for (const method of ['select', 'eq', 'order']) {
      query[method] = vi.fn(() => query);
    }
    query.range = vi.fn(() => query);
    query.abortSignal = vi.fn((signal: AbortSignal) => {
      receivedSignal = signal;
      return pendingRequest;
    });
    supabaseMock.from.mockReturnValue(query);

    const request = fetchMobileProductsPage(1, 15, {
      showTestProducts: true,
      throwOnError: true,
    });
    const assertion = expect(request).rejects.toThrow('limite de 10000 ms');

    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;

    expect(query.abortSignal).toHaveBeenCalledOnce();
    expect(receivedSignal?.aborted).toBe(true);
  });

  it('propaga falhas da consulta quando a lista habilita throwOnError', async () => {
    const query: any = {};
    for (const method of ['select', 'or', 'eq', 'order']) {
      query[method] = vi.fn(() => query);
    }
    const queryError = new Error('Falha ao consultar produtos');
    query.range = vi.fn().mockResolvedValue({ data: null, count: null, error: queryError });
    supabaseMock.from.mockReturnValue(query);

    await expect(fetchMobileProductsPage(1, 15, { throwOnError: true })).rejects.toBe(queryError);
  });

  it('filtra produtos padrão pelo status do Catálogo antes da contagem e do intervalo da página', async () => {
    const query: any = {};
    for (const method of ['select', 'or', 'eq', 'filter', 'order']) {
      query[method] = vi.fn(() => query);
    }
    query.range = vi.fn().mockResolvedValue({ data: [], count: 11, error: null });
    supabaseMock.from.mockReturnValue(query);

    const result = await fetchMobileProductsPage(2, 10, {
      itemType: 'standard',
      catalogStatus: 'published',
      throwOnError: true,
    });

    expect(query.select).toHaveBeenCalledWith(expect.any(String), { count: 'exact' });
    expect(query.filter).toHaveBeenCalledWith('item_type', 'isdistinct', 'composition');
    expect(query.eq).toHaveBeenCalledWith('status', 'published');
    expect(query.range).toHaveBeenCalledWith(10, 19);
    expect(query.eq.mock.invocationCallOrder.at(-1)).toBeLessThan(
      query.range.mock.invocationCallOrder[0]
    );
    expect(result).toEqual({ data: [], total: 11 });
  });

  it('mantém a Lixeira restrita a itens excluídos, deixando inativos para o filtro Desativados', async () => {
    const query: any = {};
    for (const method of ['select', 'or', 'eq', 'filter', 'not', 'order']) {
      query[method] = vi.fn(() => query);
    }
    query.range = vi.fn().mockResolvedValue({ data: [], count: 0, error: null });
    supabaseMock.from.mockReturnValue(query);

    await fetchMobileProductsPage(1, 15, {
      showTrash: true,
      showTestProducts: true,
    });

    expect(query.eq).toHaveBeenCalledWith('deleted', true);
    expect(query.or).not.toHaveBeenCalledWith('active.eq.false,deleted.eq.true');
    expect(query.not).toHaveBeenCalledWith('is_draft', 'is', true);
    expect(query.filter).toHaveBeenCalledWith('status', 'isdistinct', 'draft');
    expect(query.eq).not.toHaveBeenCalledWith('deleted', false);
  });

  it('encontra itens inativos no filtro Desativados sem incluir Lixeira', async () => {
    const query: any = {};
    for (const method of ['select', 'or', 'eq', 'filter', 'not', 'order']) {
      query[method] = vi.fn(() => query);
    }
    query.range = vi.fn().mockResolvedValue({ data: [], count: 0, error: null });
    supabaseMock.from.mockReturnValue(query);

    await fetchMobileProductsPage(1, 15, {
      statusFilter: 'disabled',
      showTrash: false,
      showTestProducts: true,
    });

    expect(query.eq).toHaveBeenCalledWith('deleted', false);
    expect(query.eq).toHaveBeenCalledWith('active', false);
    expect(query.eq).not.toHaveBeenCalledWith('deleted', true);
  });

  it('usa o predicado compartilhado para categorias primárias, relações e registros legados', async () => {
    const productQuery: any = {};
    for (const method of ['select', 'or', 'eq', 'filter', 'order']) {
      productQuery[method] = vi.fn(() => productQuery);
    }
    productQuery.range = vi.fn().mockResolvedValue({ data: [], count: 0, error: null });
    const categoryQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Sala' }, error: null }),
    };
    const categoryLinksQuery: any = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: vi.fn((resolve) => resolve({ data: [{ product_id: 'product-1' }], error: null })),
    };
    supabaseMock.from.mockImplementation((table: string) => {
      if (table === 'categories') return categoryQuery;
      if (table === 'product_categories') return categoryLinksQuery;
      return productQuery;
    });

    await fetchMobileProductsPage(1, 15, { category: 'category-1', throwOnError: true });

    expect(productQuery.or).toHaveBeenCalledWith(
      'category_id.eq.category-1,category.eq."Sala",id.in.(product-1)'
    );
    expect(categoryQuery.eq).toHaveBeenCalledWith('id', 'category-1');
    expect(categoryLinksQuery.eq).toHaveBeenCalledWith('category_id', 'category-1');
  });

  it('uses a compact projection for agent summaries and keeps virtual variant SKUs', async () => {
    const query: any = {};
    query.select = vi.fn(() => query);
    query.eq = vi.fn(() => query);
    query.or = vi.fn(() => query);
    query.order = vi.fn(() => query);
    query.range = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'product-1',
          name: 'Mesa Aurora',
          code: 'MESA-1',
          sku: 'MESA-CATALOGO',
          category: 'Sala',
          unit_price: '1200',
          price: '1450',
          promo_price: null,
          cost_price: '800',
          stock: 3,
          active: true,
          status: 'published',
          item_type: 'product',
          is_draft: false,
          product_categories: [],
          product_variations: [],
        },
      ],
      count: 1,
      error: null,
    });
    supabaseMock.from.mockReturnValue(query);

    const result = await fetchMobileProductsPage(1, 10, { summaryOnly: true });

    const [columns, options] = query.select.mock.calls[0];
    expect(columns).toContain('product_variations(');
    expect(columns).not.toContain('product_images');
    expect(columns).not.toContain('*,');
    expect(options).toEqual({ count: 'exact' });
    expect(result.data[0]).toMatchObject({
      name: 'Mesa Aurora',
      unitPrice: 1200,
      costPrice: 800,
      allVariations: [{ sku: 'MESA-CATALOGO-01' }],
    });
    expect(result.total).toBe(1);
  });

  it.each([undefined, { summaryOnly: true }] as const)(
    'loads the legacy category_id name for list cards when normalized links are absent (%o)',
    async (options) => {
      const productQuery: any = {};
      for (const method of ['select', 'or', 'eq', 'filter', 'order']) {
        productQuery[method] = vi.fn(() => productQuery);
      }
      productQuery.range = vi.fn().mockResolvedValue({
        data: [
          {
            id: 'product-legacy-category',
            name: 'Cama Aurora',
            code: 'CAMA-01',
            category_id: 'category-legacy',
            category: '',
            unit_price: 1200,
            stock: 1,
            active: true,
            status: 'published',
            item_type: 'product',
            product_categories: [],
            product_variations: [],
          },
        ],
        count: 1,
        error: null,
      });
      const categoryQuery: any = {
        select: vi.fn().mockReturnThis(),
        in: vi.fn().mockResolvedValue({
          data: [{ id: 'category-legacy', name: 'Quarto' }],
          error: null,
        }),
      };
      supabaseMock.from.mockImplementation((table: string) =>
        table === 'categories' ? categoryQuery : productQuery
      );

      const result = await fetchMobileProductsPage(1, 10, options);

      const selectedColumns = productQuery.select.mock.calls[0][0];
      expect(selectedColumns).toContain(options?.summaryOnly ? 'category_id' : '*, product_variations(');
      expect(categoryQuery.in).toHaveBeenCalledWith('id', ['category-legacy']);
      expect(result.data[0].category).toBe('Quarto');
    }
  );
}
