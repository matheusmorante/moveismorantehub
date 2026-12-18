// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';

const mocks = vi.hoisted(() => ({ fetchProductsPage: vi.fn() }));

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('@/pages/utils/productService/productService', () => ({
  fetchProductsPage: mocks.fetchProductsPage,
  activateProduct: vi.fn(),
}));
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/pages/utils/auth/permissionService', () => ({ canPerform: () => false }));
vi.mock('@/pages/utils/auth/accessRoles', () => ({ getProfileRoles: () => [] }));
vi.mock('@/pages/utils/hmlTestData', () => ({ isTestProduct: () => false }));
vi.mock('../../utils/catalog/productListTransformers', () => ({
  flattenProductsForList: (products: unknown[]) => products,
}));
vi.mock('../../utils/selection/productSelection', () => ({ toggleProductSelection: vi.fn() }));
vi.mock('../../utils/activation/productActivationState', () => ({
  updateProductActivationState: vi.fn(),
}));
vi.mock('../../utils/catalog/productCatalogState', () => ({ updateProductCatalogState: vi.fn() }));
vi.mock('./productQueryMutations', () => ({ persistAndInvalidateProductList: vi.fn() }));
vi.mock('../activation/useProductsActivationValidation', () => ({
  validateErpActivationRequirements: vi.fn(),
}));
vi.mock('../activation/useProductsActivePersistence', () => ({ persistProductActiveState: vi.fn() }));
vi.mock('../actions/useProductsCatalogActions', () => ({
  resolveCatalogEntities: vi.fn(),
  validateCatalogPublication: vi.fn(),
  persistCatalogStatus: vi.fn(),
}));
vi.mock('../actions/useProductsDeletionActions', () => ({
  discardProductDraft: vi.fn(),
  deactivateSingleProduct: vi.fn(),
  deleteProductPermanently: vi.fn(),
  executeBulkTrash: vi.fn(),
  executeBulkRestore: vi.fn(),
  executeBulkPermanentDelete: vi.fn(),
}));

import { useProducts } from './useProducts';
import { persistAndInvalidateProductList } from './productQueryMutations';
import { persistCatalogStatus, resolveCatalogEntities } from '../actions/useProductsCatalogActions';
import type { ProductListFilters } from '../../types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useProducts query snapshot', () => {
  const createWrapper = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return wrapper;
  };

  it('clears the previous filter result when a new list query fails', async () => {
    const wrapper = createWrapper();
    mocks.fetchProductsPage
      .mockResolvedValueOnce({ data: [{ id: 'product-from-old-filter', variations: [] }], total: 1 })
      .mockRejectedValueOnce(new Error('falha na nova consulta'));

    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useProducts({ search }),
      { initialProps: { search: '' }, wrapper }
    );

    await waitFor(() => expect(result.current.products.map((product) => product.id)).toEqual(['product-from-old-filter']));

    rerender({ search: 'novo-filtro' });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.products).toEqual([]);
    expect(result.current.totalItems).toBe(0);
  });

  it('runs the shared list-filter resolver before querying and rejects invalid catalog status', async () => {
    const { result } = renderHook(
      () => useProducts({ status: 'not-a-catalog-status' } as never),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(mocks.fetchProductsPage).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('keeps cached results visible when a refetch for the same filter fails', async () => {
    const wrapper = createWrapper();
    mocks.fetchProductsPage
      .mockResolvedValueOnce({ data: [{ id: 'cached-product', variations: [] }], total: 1 })
      .mockRejectedValueOnce(new Error('falha no refetch'));
    const { result } = renderHook(() => useProducts({ search: 'cache' }), { wrapper });

    await waitFor(() => expect(result.current.products.map((product) => product.id)).toEqual(['cached-product']));
    await act(async () => { await result.current.refresh(); });
    await waitFor(() => expect(result.current.error).toBeTruthy());

    expect(result.current.products.map((product) => product.id)).toEqual(['cached-product']);
  });

  it('does not show a previous filter snapshot while the new query is loading', async () => {
    let resolveNextQuery!: (value: { data: { id: string; variations: never[] }[]; total: number }) => void;
    mocks.fetchProductsPage
      .mockResolvedValueOnce({ data: [{ id: 'old-filter-product', variations: [] }], total: 1 })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNextQuery = resolve;
          })
      );

    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useProducts({ search }),
      { initialProps: { search: '' }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(result.current.products[0]?.id).toBe('old-filter-product'));
    rerender({ search: 'novo-filtro' });
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));

    expect(result.current.products).toEqual([]);
    expect(result.current.totalItems).toBe(0);

    await act(async () => {
      resolveNextQuery({ data: [{ id: 'new-filter-product', variations: [] }], total: 1 });
    });
    await waitFor(() => expect(result.current.products[0]?.id).toBe('new-filter-product'));
  });

  it('recovers the product list when refresh retries a failed query', async () => {
    mocks.fetchProductsPage
      .mockRejectedValueOnce(new Error('falha temporária'))
      .mockResolvedValueOnce({ data: [{ id: 'recovered-product', variations: [] }], total: 1 });
    const { result } = renderHook(() => useProducts({ search: 'retry' }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.products).toEqual([]);

    act(() => {
      result.current.refresh();
    });
    await waitFor(() =>
      expect(result.current.products.map((product) => product.id)).toEqual(['recovered-product'])
    );
    expect(result.current.error).toBeNull();
  });

  it('cancela a página anterior na troca de filtro e a página atual ao sair', async () => {
    mocks.fetchProductsPage.mockImplementation((_page, _size, _filters, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Cancelada', 'AbortError')), {
          once: true,
        });
      })
    );
    const { rerender, unmount } = renderHook(
      ({ search }: { search: string }) => useProducts({ search }),
      { initialProps: { search: 'mesa' }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    const first = mocks.fetchProductsPage.mock.calls[0][3].signal;
    expect(first.aborted).toBe(false);
    rerender({ search: 'cadeira' });
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));
    const second = mocks.fetchProductsPage.mock.calls[1][3].signal;
    expect(first.aborted).toBe(true);
    expect(second.aborted).toBe(false);
    unmount();
    expect(second.aborted).toBe(true);
  });

  it('starts filtered queries on page one without requesting the old page first', async () => {
    mocks.fetchProductsPage.mockResolvedValue({ data: [], total: 40 });
    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useProducts({ search }),
      { initialProps: { search: '' }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    act(() => result.current.setCurrentPage(3));
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));

    mocks.fetchProductsPage.mockClear();
    rerender({ search: 'acabamento' });

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage).toHaveBeenCalledWith(
      1,
      15,
      expect.objectContaining({ search: 'acabamento' }),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );
  });

  it('reinicia em página um ao alterar ou limpar categoria sem perder o modo de composições', async () => {
    mocks.fetchProductsPage.mockResolvedValue({ data: [], total: 40 });
    const { result, rerender } = renderHook(
      ({ category }: { category: string }) => useProducts({ category, itemType: 'composition' }),
      { initialProps: { category: 'category-a' }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage).toHaveBeenLastCalledWith(
      1,
      15,
      expect.objectContaining({ category: 'category-a', itemType: 'composition' }),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );

    act(() => result.current.setCurrentPage(3));
    await waitFor(() => expect(result.current.currentPage).toBe(3));
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));
    mocks.fetchProductsPage.mockClear();

    rerender({ category: 'category-b' });
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage).toHaveBeenLastCalledWith(
      1,
      15,
      expect.objectContaining({ category: 'category-b', itemType: 'composition' }),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );
    expect(result.current.currentPage).toBe(1);

    act(() => result.current.setCurrentPage(2));
    await waitFor(() => expect(result.current.currentPage).toBe(2));
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));
    mocks.fetchProductsPage.mockClear();

    rerender({ category: '' });
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage).toHaveBeenLastCalledWith(
      1,
      15,
      expect.objectContaining({ category: '', itemType: 'composition' }),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );
    expect(result.current.currentPage).toBe(1);
  });

  it('não mantém os itens da página antiga no render que habilita variações mescladas', async () => {
    mocks.fetchProductsPage.mockImplementation(async (page: number) => ({
      data: [{ id: `page-${page}`, variations: [] }],
      total: 40,
    }));
    const observedRenders: Array<{
      includeMergedVariations: boolean;
      currentPage: number;
      productIds: string[];
    }> = [];
    const { result, rerender } = renderHook(
      ({ includeMergedVariations }: { includeMergedVariations: boolean }) => {
        const state = useProducts({ includeMergedVariations });
        observedRenders.push({
          includeMergedVariations,
          currentPage: state.currentPage,
          productIds: state.products.map((product) => String(product.id)),
        });
        return state;
      },
      { initialProps: { includeMergedVariations: false }, wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.products.map((product) => product.id)).toEqual(['page-1']));
    act(() => result.current.setCurrentPage(3));
    await waitFor(() => expect(result.current.products.map((product) => product.id)).toEqual(['page-3']));

    observedRenders.length = 0;
    rerender({ includeMergedVariations: true });

    await waitFor(() => expect(result.current.currentPage).toBe(1));
    expect(
      observedRenders.some(
        (render) => render.includeMergedVariations && render.productIds.includes('page-3'),
      ),
    ).toBe(false);
  });

  it('preserva composição, exclusão de rascunhos e Catálogo ao buscar a partir de desativados', async () => {
    mocks.fetchProductsPage.mockResolvedValue({ data: [], total: 40 });
    const filters: ProductListFilters = {
      activeOnly: false,
      isDraft: false,
      status: 'hidden',
      itemType: 'composition',
      search: '',
    };
    const { result, rerender } = renderHook(
      ({ currentFilters }: { currentFilters: typeof filters }) => useProducts(currentFilters),
      { initialProps: { currentFilters: filters }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    act(() => result.current.setCurrentPage(3));
    await waitFor(() => expect(result.current.currentPage).toBe(3));
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));
    mocks.fetchProductsPage.mockClear();

    rerender({ currentFilters: { ...filters, search: 'KTX' } });

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage).toHaveBeenLastCalledWith(
      1,
      15,
      expect.objectContaining({
        search: 'KTX',
        activeOnly: undefined,
        isDraft: false,
        status: 'hidden',
        itemType: 'composition',
      }),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );
    expect(result.current.currentPage).toBe(1);
  });

  it('keeps 15 products per page while navigating', async () => {
    mocks.fetchProductsPage.mockResolvedValue({ data: [], total: 40 });
    const { result } = renderHook(() => useProducts({}), { wrapper: createWrapper() });

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    act(() => result.current.setCurrentPage(3));
    await waitFor(() => expect(result.current.currentPage).toBe(3));
    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));

    expect(mocks.fetchProductsPage).toHaveBeenLastCalledWith(
      3,
      15,
      expect.any(Object),
      { throwOnError: true, includeTrashEligibility: false, signal: expect.any(AbortSignal) }
    );
    expect(result.current.currentPage).toBe(3);
    expect(result.current.itemsPerPage).toBe(15);
    expect(result.current.totalItems).toBe(40);
    expect(result.current.totalPages).toBe(3);
  });

  it('includes test-product visibility in the query key and server filter', async () => {
    mocks.fetchProductsPage.mockResolvedValue({ data: [], total: 0 });
    const { rerender } = renderHook(
      ({ showTestProducts }: { showTestProducts: boolean }) =>
        useProducts({ showTestProducts }),
      { initialProps: { showTestProducts: true }, wrapper: createWrapper() }
    );

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(1));
    expect(mocks.fetchProductsPage.mock.calls[0][2]).toEqual(
      expect.objectContaining({ excludeTestProducts: false })
    );

    rerender({ showTestProducts: false });

    await waitFor(() => expect(mocks.fetchProductsPage).toHaveBeenCalledTimes(2));
    expect(mocks.fetchProductsPage.mock.calls[1][2]).toEqual(
      expect.objectContaining({ excludeTestProducts: true })
    );
  });

  it('clamps the current page when a refresh reduces the available page count', async () => {
    let total = 20;
    const createPage = (page: number, pageSize: number) => {
      const start = (page - 1) * pageSize;
      return Array.from({ length: Math.max(0, Math.min(pageSize, total - start)) }, (_, index) => ({
        id: `product-${start + index + 1}`,
        variations: [],
      }));
    };
    mocks.fetchProductsPage.mockImplementation(async (page: number, pageSize: number) => ({
      data: createPage(page, pageSize),
      total,
    }));
    const { result } = renderHook(() => useProducts({}), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.totalItems).toBe(20));
    act(() => result.current.setCurrentPage(2));
    await waitFor(() => expect(result.current.currentPage).toBe(2));
    await waitFor(() => expect(result.current.products[0]?.id).toBe('product-16'));

    total = 5;
    act(() => result.current.refresh());

    await waitFor(() => {
      expect(result.current.currentPage).toBe(1);
      expect(result.current.totalItems).toBe(5);
      expect(result.current.products).toHaveLength(5);
    });
    expect(result.current.products[0]?.id).toBe('product-1');
  });

  it('reports catalog permission denial without showing success or changing local status', async () => {
    const denial = {
      code: '42501',
      message: 'Seu perfil não possui permissão para alterar o Catálogo Digital.',
    };
    const product = { id: 'catalog-product', status: 'published', variations: [] };
    mocks.fetchProductsPage.mockResolvedValue({ data: [product], total: 1 });
    vi.mocked(resolveCatalogEntities).mockResolvedValueOnce({
      parentProduct: product as never,
      variation: undefined,
      isVariation: false,
    });
    vi.mocked(persistAndInvalidateProductList).mockImplementationOnce((persist) => persist());
    vi.mocked(persistCatalogStatus).mockRejectedValueOnce(denial);

    const { result } = renderHook(() => useProducts({}), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.products[0]?.id).toBe(product.id));

    await act(async () => {
      await result.current.deactivateCatalog(product.id);
    });

    expect(toast.error).toHaveBeenCalledWith(denial.message);
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.products[0]?.status).toBe('published');
  });

  it('asks for a refresh when the catalog mutation result cannot be confirmed', async () => {
    const product = { id: 'catalog-product', status: 'published', variations: [] };
    mocks.fetchProductsPage.mockResolvedValue({ data: [product], total: 1 });
    vi.mocked(resolveCatalogEntities).mockResolvedValueOnce({
      parentProduct: product as never,
      variation: undefined,
      isVariation: false,
    });
    vi.mocked(persistAndInvalidateProductList).mockImplementationOnce((persist) => persist());
    vi.mocked(persistCatalogStatus).mockRejectedValueOnce(new Error('network failed'));

    const { result } = renderHook(() => useProducts({}), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.products[0]?.id).toBe(product.id));

    await act(async () => {
      await result.current.deactivateCatalog(product.id);
    });

    expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível confirmar o resultado da alteração no Catálogo Digital. Atualize a lista antes de tentar novamente.'
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.products[0]?.status).toBe('published');
  });
});
