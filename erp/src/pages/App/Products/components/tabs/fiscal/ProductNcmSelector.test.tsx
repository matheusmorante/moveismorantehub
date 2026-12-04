// @vitest-environment happy-dom
import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Product from '../../../../../types/product.type';
import { ncmService } from '@/services/fiscal/ncmService';
import { ProductNcmSelector } from './ProductNcmSelector';

vi.mock('@/services/fiscal/ncmService', () => ({
  ncmService: { searchNcms: vi.fn(), getCatalogEntry: vi.fn() },
}));

function Harness({ fiscal = { ncm: '' } }: { fiscal?: Product['fiscal'] }) {
  const [formData, setFormData] = useState<Partial<Product>>({ fiscal });
  return (
    <>
      <ProductNcmSelector formData={formData} setFormData={setFormData} />
      <output data-testid="ncm-value">{formData.fiscal?.ncm}</output>
      <output data-testid="ncm-description">{formData.fiscal?.ncmDescription}</output>
      <output data-testid="ncm-cest">{formData.fiscal?.cest}</output>
    </>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(ncmService.searchNcms).mockResolvedValue([
    {
      code: '94036000',
      official_description: 'Outros móveis de madeira',
      alias_match: 'móveis de madeira',
      rank: 1.1,
    },
  ]);
  vi.mocked(ncmService.getCatalogEntry).mockResolvedValue({
    code: '94036000',
    official_description: 'Outros móveis de madeira',
    active: true,
    is_active: true,
    start_date: null,
    end_date: null,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('mantém a seleção por busca de texto/código sem controles ou chamadas de IA', async () => {
  render(<Harness />);
  expect(screen.queryByRole('switch', { name: /autopreencher ncm/i })).toBeNull();
  expect(screen.queryByText(/sugestão de ncm/i)).toBeNull();

  fireEvent.change(screen.getByPlaceholderText('Digite ou pesquise o NCM...'), {
    target: { value: 'móveis de madeira' },
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });

  expect(ncmService.searchNcms).toHaveBeenCalledWith('móveis de madeira', 10);
  fireEvent.click(screen.getByText('Outros móveis de madeira'));
  expect(screen.getByText('94036000')).toBeTruthy();
  expect(screen.getByLabelText('NCM do produto')).toHaveProperty(
    'value',
    '94036000'
  );
});

it('mostra sugestão pendente em amarelo e permite aceitar ou rejeitar', () => {
  const accept = vi.fn();
  const reject = vi.fn();
  render(
    <ProductNcmSelector
      formData={{ fiscal: { ncm: '' } }}
      setFormData={vi.fn()}
      suggestion={{ code: '94036000', description: 'Móveis de madeira' }}
      onAcceptSuggestion={accept}
      onRejectSuggestion={reject}
    />
  );
  const status = screen.getByRole('status');
  expect(status.textContent).toContain('aguardando confirmação');
  expect(status.className).toContain('amber');
  fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão de NCM' }));
  fireEvent.click(screen.getByRole('button', { name: 'Rejeitar sugestão de NCM' }));
  expect(accept).toHaveBeenCalledOnce();
  expect(reject).toHaveBeenCalledOnce();
});

it('não mostra sugestão concorrente quando NCM já está preenchido', () => {
  render(
    <ProductNcmSelector
      formData={{ fiscal: { ncm: '94036000' } }}
      setFormData={vi.fn()}
      suggestion={{ code: '12345678', description: 'Outra' }}
    />
  );
  expect(screen.queryByRole('status')).toBeNull();
});

it('sinaliza quando o NCM obrigatório está ausente ou inválido', () => {
  render(<ProductNcmSelector formData={{ fiscal: { ncm: '' } }} setFormData={vi.fn()} hasError />);

  expect(screen.getByLabelText('NCM do produto').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('alert').textContent).toContain('8 dígitos');
});

it('exibe a descrição oficial do NCM ativo selecionado como feedback visual', async () => {
  render(
    <ProductNcmSelector
      formData={{ fiscal: { ncm: '94036000' } }}
      setFormData={vi.fn()}
    />
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(screen.getByTestId('product-ncm-official-description').textContent).toContain('Outros móveis de madeira');
});

it('permite abrir os exemplos completos do NCM selecionado', async () => {
  vi.mocked(ncmService.getCatalogEntry).mockResolvedValue({
    code: '94036000',
    official_description: 'Outros móveis de madeira',
    internal_description: 'Conjunto de mesa e cadeiras de madeira; Mesa de jantar de madeira',
    active: true,
    is_active: true,
    start_date: null,
    end_date: null,
  });
  render(<ProductNcmSelector formData={{ fiscal: { ncm: '94036000' } }} setFormData={vi.fn()} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });

  const summary = screen.getByText('Ver exemplos de produtos');
  const details = summary.closest('details');
  expect(details?.textContent).toContain('Conjunto de mesa e cadeiras de madeira');
  fireEvent.click(summary);
  expect(details?.open).toBe(true);
});

it('exibe o código no campo e a descrição oficial como subtítulo ao carregar', () => {
  render(
    <ProductNcmSelector
      formData={{ fiscal: { ncm: '94036000', ncmDescription: 'Outros móveis de madeira' } }}
      setFormData={vi.fn()}
    />
  );
  expect(screen.getByLabelText('NCM do produto')).toHaveProperty(
    'value',
    '94036000'
  );
  expect(screen.getByTestId('product-ncm-official-description').textContent).toBe(
    'Outros móveis de madeira'
  );
});

it('limpa a descrição anterior e preenche a oficial ao digitar outro NCM completo', async () => {
  render(
    <Harness
      fiscal={{
        ncm: '94035000',
        ncmDescription: 'Móveis para quarto',
        cest: '2806100',
      }}
    />
  );
  const input = screen.getByPlaceholderText('Digite ou pesquise o NCM...');

  fireEvent.change(input, { target: { value: '94036000' } });

  expect(screen.getByTestId('ncm-description').textContent).toBe('');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
  });

  expect(ncmService.getCatalogEntry).toHaveBeenCalledWith('94036000');
  expect(screen.getByTestId('ncm-value').textContent).toBe('94036000');
  expect(screen.getByTestId('ncm-description').textContent).toBe('Outros móveis de madeira');
  expect(screen.getByTestId('ncm-cest').textContent).toBe('2806100');
});

it('grava a busca por descrição e descarta os dados do NCM anterior sem perder os demais campos fiscais', () => {
  render(
    <Harness
      fiscal={{
        ncm: '94035000',
        ncmDescription: 'Móveis para quarto',
        cest: '2806100',
      }}
    />
  );

  fireEvent.change(screen.getByPlaceholderText('Digite ou pesquise o NCM...'), {
    target: { value: 'cama casal' },
  });

  expect(screen.getByTestId('ncm-value').textContent).toBe('cama casal');
  expect(screen.getByTestId('ncm-description').textContent).toBe('');
  expect(screen.getByTestId('ncm-cest').textContent).toBe('2806100');
});
