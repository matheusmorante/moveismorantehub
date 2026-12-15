import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProductPageDisplayState } from '@/features/products/hooks/useProductPageDisplayState';
import { ProductSpecifications } from '@/features/products/sections/ProductSpecifications';

const navigation = vi.hoisted(() => ({ variationId: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(navigation.variationId ? `var=${navigation.variationId}` : ''),
}));

afterEach(() => {
  navigation.variationId = '';
  cleanup();
});

function ProductCharacteristics({ product }: { product: any }) {
  const state = useProductPageDisplayState({ product });
  return (
    <ProductSpecifications
      product={product}
      displayWidth={state.displayWidth}
      displayDepth={state.displayDepth}
      displayHeight={state.displayHeight}
      displayThickness={state.displayThickness}
      technicalSpecs={state.technicalSpecs}
    />
  );
}

function characteristicValue(name: string) {
  return screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;
}

describe('unidades das características no catálogo', () => {
  it('mostra as unidades cadastradas e conserva valores já formatados e características sem unidade', () => {
    render(
      <ProductCharacteristics
        product={{
          technical_specs: {
            technicalValues: {
              'Altura da cadeira': 100,
              'Espessura do tampo da mesa': 20,
              'Peso suportado': 120,
              'Comprimento do cabo': '1,5',
              'Altura do espelho': '1.234,5',
              'Peso informado': '2 kg',
              'Quantidade de cadeiras': 4,
              'Possui braços?': true,
            },
          },
          characteristic_units: {
            'Altura da cadeira': 'cm',
            'Espessura do tampo da mesa': 'mm',
            'Peso suportado': 'kg',
            'Comprimento do cabo': 'm',
            'Altura do espelho': 'cm',
            'Peso informado': 'kg',
          },
        }}
      />
    );

    expect(characteristicValue('Altura da cadeira')).toBe('100 cm');
    expect(characteristicValue('Espessura do tampo da mesa')).toBe('20 mm');
    expect(characteristicValue('Peso suportado')).toBe('120 kg');
    expect(characteristicValue('Comprimento do cabo')).toBe('1,5 m');
    expect(characteristicValue('Altura do espelho')).toBe('1.234,5 cm');
    expect(characteristicValue('Peso informado')).toBe('2 kg');
    expect(characteristicValue('Quantidade de cadeiras')).toBe('4');
    expect(characteristicValue('Possui braços?')).toBe('Sim');
  });

  it('mantém a unidade ao exibir o valor de uma variação e usa os padrões legados do cadastro', () => {
    navigation.variationId = 'azul';
    render(
      <ProductCharacteristics
        product={{
          technical_specs: { technicalValues: { 'Profundidade aberto': 180, 'Peso suportado': 80 } },
          characteristic_units: { 'Profundidade aberto': 'cm', 'Peso suportado': 'kg' },
          variations: [{
            id: 'azul',
            technicalValues: { 'Profundidade aberto': 200 },
          }],
        }}
      />
    );

    expect(characteristicValue('Profundidade aberto')).toBe('200 cm');
    expect(characteristicValue('Peso suportado')).toBe('80 kg');
  });

  it('usa as unidades padrão para medidas legadas sem unidade explícita', () => {
    render(
      <ProductCharacteristics
        product={{ technical_specs: { technicalValues: { 'Profundidade aberto': '190', Peso: 50 } } }}
      />
    );

    expect(characteristicValue('Profundidade aberto')).toBe('190 cm');
    expect(characteristicValue('Peso')).toBe('50 kg');
  });
});
