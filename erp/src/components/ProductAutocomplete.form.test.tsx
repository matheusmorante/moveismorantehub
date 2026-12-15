// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ search: vi.fn(), searchCompositions: vi.fn() }));
vi.mock('./selectors/productAutocompleteUtils', () => ({ fetchAllProductSearchResults: mocks.search, fetchCompositionAutocompleteResults: mocks.searchCompositions, getVariationDisplayName: (product: any, variation: any) => variation?.name || product.name, normalizeProductSearch: (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase(), normalizeProductSearchSeparators: (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(), renderHighlightedProductText: (value: string) => value }));
import ProductAutocomplete from './selectors/ProductAutocomplete';
const product = { id: 'product', name: 'Armário', code: '1', supplierId: 'supplier', active: true, unitPrice: 0, stock: 0, productKind: 'normal', itemType: 'product', variations: [] };
beforeEach(() => { vi.resetAllMocks(); mocks.search.mockResolvedValue([product]); mocks.searchCompositions.mockResolvedValue([]); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('shared product search form', () => {
  it('mantém a sugestão ao focar o botão do portal e fecha ao mudar de campo', async () => {
    vi.useFakeTimers();
    render(<><ProductAutocomplete onSelect={vi.fn()} /><input aria-label="Quantidade" /></>);
    const [input, quantity] = screen.getAllByRole('textbox');
    fireEvent.change(input, { target: { value: 'arm' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    const option = screen.getByRole('button', { name: /Armário/ });
    fireEvent.blur(input, { relatedTarget: option });
    expect(screen.queryByRole('button', { name: /Armário/ })).toBe(option);
    fireEvent.blur(option, { relatedTarget: quantity });
    expect(screen.queryByRole('button', { name: /Armário/ })).toBeNull();
  });
  it('cancela a busca ao sair do campo ou pressionar Escape', async () => {
    vi.useFakeTimers();
    mocks.search.mockImplementation(() => new Promise(() => {}));
    render(<ProductAutocomplete onSelect={vi.fn()} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'arm' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.mouseDown(document.body);
    expect(mocks.search.mock.calls[0].at(-1).aborted).toBe(true);
    fireEvent.focus(input);
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mocks.search.mock.calls[1].at(-1).aborted).toBe(true);
    expect(screen.queryByText(/Buscando produtos/)).toBeNull();
  });
  it('só consulta o texto preenchido ao abrir o campo e evita nova busca após escolher', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    render(<ProductAutocomplete onSelect={onSelect} value="Armário" includeCompositions compactSalesOrderProjection />);
    await act(async () => {
      window.dispatchEvent(new Event('product-updated'));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.searchCompositions).not.toHaveBeenCalled();
    fireEvent.focus(screen.getByRole('textbox'));
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.click(screen.getByRole('button', { name: /Armário/ }));
    expect(onSelect).toHaveBeenCalledWith(product, undefined);
    await act(async () => {
      window.dispatchEvent(new Event('product-updated'));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(mocks.search).toHaveBeenCalledOnce();
    expect(mocks.searchCompositions).toHaveBeenCalledOnce();
  });

  it('ignora termos curtos e limita a cinco sugestões válidas após os filtros', async () => {
    vi.useFakeTimers();
    mocks.search.mockResolvedValueOnce(Array.from({ length: 8 }, (_, i) => ({
      ...product, name: 'Armário ' + i, id: String(i), active: i > 0,
    })));
    render(<ProductAutocomplete onSelect={vi.fn()} maxSuggestions={20} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: ' a r% ' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(mocks.search).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'armario' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(299); });
    expect(mocks.search).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getAllByRole('button', { name: /Armário/ })).toHaveLength(5);
    expect(screen.getByRole('button', { name: /Armário 5/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Armário 0/ })).toBeNull();
  });
  it('uses parsed supplier/query before service and selects only the current suggestion', async () => {
    const select = vi.fn(); render(<ProductAutocomplete onSelect={select} supplierId=" supplier " />); fireEvent.change(screen.getByRole('textbox'), { target: { value: ' Armário ' } });
    const suggestion = await screen.findByRole('button', { name: /Armário/ }); expect(mocks.search).toHaveBeenCalledWith('Armário', 'supplier', false, 25, undefined, false, false, false, false, false, expect.any(AbortSignal)); fireEvent.click(suggestion); expect(select).toHaveBeenCalledWith(product, undefined);
  });
  it('does not search an already selected product until the input is edited', async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const onSelect = vi.fn();
    const view = render(<ProductAutocomplete onSelect={onSelect} onChange={onChange} value="Armário" isSelected />);

    await act(async () => { await vi.advanceTimersByTimeAsync(350); });
    expect(mocks.search).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armario' } });
    expect(onChange).toHaveBeenCalledWith('Armario');
    view.rerender(<ProductAutocomplete onSelect={onSelect} onChange={onChange} value="Armario" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(350); });

    expect(mocks.search).toHaveBeenCalledWith('Armario', undefined, false, 25, undefined, false, false, false, false, false, expect.any(AbortSignal));
  });
  it('encontra variações pelo código do produto pai', async () => {
    const selected = vi.fn();
    const variation = { id: 'variation', name: 'Armário branco', sku: 'outra-ref', active: true };
    mocks.search.mockResolvedValueOnce([{ ...product, code: '000212', variations: [variation] }]);
    render(<ProductAutocomplete onSelect={selected} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '000212' } });
    const suggestion = await screen.findByRole('button', { name: /Armário branco/ });
    fireEvent.click(suggestion);
    expect(selected).toHaveBeenCalledWith(expect.objectContaining({ code: '000212' }), variation);
  });
  it('shows a resolver error before dispatch for an invalid supplier', async () => {
    render(<ProductAutocomplete onSelect={vi.fn()} supplierId="  " />); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } });
    await screen.findByRole('alert'); expect(mocks.search).not.toHaveBeenCalled();
  });
  it('shows service failure and retries explicitly through the resolver', async () => {
    mocks.search.mockRejectedValueOnce(new Error('Offline')); render(<ProductAutocomplete onSelect={vi.fn()} />); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } });
    await screen.findByRole('alert'); expect(screen.queryByText('Nenhum produto encontrado para esta busca.')).toBeNull(); fireEvent.click(screen.getByRole('button', { name: 'Tentar buscar novamente' })); await screen.findByRole('button', { name: /Armário/ }); expect(mocks.search).toHaveBeenCalledTimes(2);
  });
  it('shows the no-results state only after a confirmed empty response', async () => {
    mocks.search.mockResolvedValueOnce([]); render(<ProductAutocomplete onSelect={vi.fn()} />); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } });
    expect(await screen.findByText('Nenhum produto encontrado para esta busca.')).toBeTruthy();
  });
  it('bounds the read and prevents selecting stale results after changing the query', async () => {
    vi.useFakeTimers(); let resolve!: (value: any) => void; mocks.search.mockReturnValueOnce(new Promise((yes) => { resolve = yes; })).mockResolvedValue([]); const select = vi.fn(); render(<ProductAutocomplete onSelect={select} />);
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } }); await vi.advanceTimersByTimeAsync(300); });
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mesa' } }); await vi.advanceTimersByTimeAsync(300); resolve([product]); }); expect(screen.queryByRole('button', { name: /Armário/ })).toBeNull(); expect(select).not.toHaveBeenCalled();
    mocks.search.mockReturnValue(new Promise(() => {})); await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Outro' } }); await vi.advanceTimersByTimeAsync(10_301); }); expect(screen.getByRole('alert')).toBeTruthy();
  });
  it('inicia a nova busca sem esperar uma requisição antiga e descarta sua resposta', async () => {
    vi.useFakeTimers();
    let resolveOld!: (value: any) => void;
    mocks.search
      .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce([{ ...product, id: 'mesa', name: 'Mesa' }]);
    render(<ProductAutocomplete onSelect={vi.fn()} />);

    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } }); await vi.advanceTimersByTimeAsync(300); });
    const firstSignal = mocks.search.mock.calls[0][10] as AbortSignal;
    expect(firstSignal.aborted).toBe(false);
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mesa' } }); await vi.advanceTimersByTimeAsync(300); });

    expect(firstSignal.aborted).toBe(true);
    expect(mocks.search).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /Mesa/ })).toBeTruthy();
    await act(async () => { resolveOld([product]); });
    expect(screen.queryByRole('button', { name: /Armário/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Mesa/ })).toBeTruthy();
  });
  it('cancela as buscas de produtos e composições ao alterar o texto', async () => {
    vi.useFakeTimers();
    mocks.search.mockReturnValue(new Promise(() => {}));
    mocks.searchCompositions.mockReturnValue(new Promise(() => {}));
    render(<ProductAutocomplete onSelect={vi.fn()} includeCompositions />);
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } }); await vi.advanceTimersByTimeAsync(300); });
    const productSignal = mocks.search.mock.calls[0][10] as AbortSignal;
    const compositionSignal = mocks.searchCompositions.mock.calls[0][1] as AbortSignal;
    expect(productSignal.aborted).toBe(false);
    expect(compositionSignal.aborted).toBe(false);
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mesa' } }); });
    expect(productSignal.aborted).toBe(true);
    expect(compositionSignal.aborted).toBe(true);
  });
  it('does not query or allow old suggestions when disabled by the owning form', async () => {
    const select = vi.fn(); const view = render(<ProductAutocomplete onSelect={select} />); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Armário' } }); const previous = await screen.findByRole('button', { name: /Armário/ });
    view.rerender(<ProductAutocomplete onSelect={select} disabled />); fireEvent.click(previous); expect(select).not.toHaveBeenCalled(); expect(screen.getByRole('textbox')).toHaveProperty('disabled', true); await waitFor(() => expect(mocks.search).toHaveBeenCalledOnce());
  });
});
