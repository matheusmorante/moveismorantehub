import { describe, expect, it } from 'vitest';
import { summarizeNcmInternalExamples } from '../../../../shared-utils/ncmInternalExamples';

describe('exemplos internos de NCM', () => {
  it('inclui conjunto e tipos distintos de mesa mesmo depois dos oito primeiros exemplos', () => {
    const terms = [
      'Balcão de madeira para sala',
      'Gabinete de madeira para banheiro',
      'Cristaleira de madeira para sala',
      'Console de madeira para hall',
      'Sapateira de madeira',
      'Buffet de madeira para sala',
      'Estante de madeira para sala',
      'Aparador de madeira para sala',
      'Mesa de centro de madeira',
      'Mesa de jantar de madeira',
      'Conjunto de mesa quadrada e duas cadeiras de madeira em uma caixa',
    ];
    const result = summarizeNcmInternalExamples(terms.map((term) => ({ term, weight: 5 })));

    expect(result).toContain('Conjunto de mesa quadrada e duas cadeiras de madeira em uma caixa');
    expect(result).toContain('Mesa de centro de madeira');
    expect(result).toContain('Mesa de jantar de madeira');
    expect(result?.split('; ')).toHaveLength(11);
  });

  it('mostra primeiro o termo encontrado sem repetir variantes do mesmo tipo', () => {
    const result = summarizeNcmInternalExamples([
      { term: 'Mesa de jantar em madeira maciça', weight: 5 },
      { term: 'Mesa de jantar em MDF/MDP', weight: 5 },
      { term: 'Mesa de centro de madeira', weight: 5 },
    ], 'Mesa de jantar em MDF/MDP');

    expect(result).toBe('Mesa de jantar em MDF/MDP; Mesa de centro de madeira');
    expect(summarizeNcmInternalExamples([])).toBeNull();
  });
});
