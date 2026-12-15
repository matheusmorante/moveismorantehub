import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductVariantSelector } from '@/features/products/components/ProductVariantSelector';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

afterEach(cleanup);

describe('ProductVariantSelector', () => {
  it('não exibe opções quando o produto não existe', () => {
    const { container } = render(
      <ProductVariantSelector product={null} activeVariation={null} activeVarId={null} />
    );

    expect(container.firstChild).toBeNull();
  });

  it('exibe apenas a cor das variações visíveis e mantém a seleção pelo ID', () => {
    const white = {
      id: 'branco',
      attributes: [
        { name: 'Marca', value: 'Fiorello' },
        { name: 'Cor', value: 'Branco' },
        { name: 'Altura total', value: '80' },
      ],
    };
    const black = { id: 'preto', attributes: { COR: { value: 'Preto' }, Tamanho: 'Único' } };

    render(
      <ProductVariantSelector
        product={{
          slug: 'aparador',
          variations: [
            white,
            black,
            { id: 'oculta', attributes: { Cor: 'Azul' }, status: 'hidden' },
          ],
        }}
        activeVariation={white}
        activeVarId={white.id}
      />
    );

    const options = within(screen.getByRole('group', { name: 'Opções disponíveis' }));
    expect(options.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Branco',
      'Preto',
    ]);
    expect(options.getByRole('button', { name: 'Branco', pressed: true })).toBeTruthy();
    expect(screen.queryByText(/Fiorello|Único/)).toBeNull();

    fireEvent.click(options.getByRole('button', { name: 'Preto', pressed: false }));
    expect(push).toHaveBeenCalledWith('/produto/aparador?var=preto', { scroll: false });
  });

  it('mantém selecionável uma variação legada sem cor', () => {
    render(
      <ProductVariantSelector
        product={{ slug: 'aparador', variations: [{ id: 'legada', attributes: { Tamanho: 'P' } }] }}
        activeVarId={null}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cor não informada' }));
    expect(push).toHaveBeenCalledWith('/produto/aparador?var=legada', { scroll: false });
  });
});
