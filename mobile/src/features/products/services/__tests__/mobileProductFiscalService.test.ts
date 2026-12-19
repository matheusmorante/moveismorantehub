import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../../../../services/supabaseClient', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

import { fetchMobileNcmCatalogEntry, searchMobileNcms } from '../mobileProductFiscalService';

const aliases = [
  'Balcão de madeira para sala', 'Gabinete de madeira para banheiro',
  'Cristaleira de madeira', 'Console de madeira', 'Sapateira de madeira',
  'Buffet de madeira', 'Estante de madeira', 'Aparador de madeira',
  'Mesa de jantar de madeira', 'Mesa de centro de madeira',
  'Conjunto de mesa e duas cadeiras de madeira em caixa',
].map((term) => ({ ncm_code: '94036000', term, weight: 5 }));

beforeEach(() => {
  mocks.rpc.mockResolvedValue({ data: [{ code: '94036000', rank: 1.5, alias_match: null }], error: null });
  mocks.from.mockImplementation((table: string) => {
    const data = table === 'ncms'
      ? [{ code: '94036000', official_description: 'Outros móveis de madeira', active: true, is_active: true }]
      : aliases;
    const query = {
      select: () => query,
      in: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: data[0], error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data, error: null }).then(resolve, reject),
    };
    return query;
  });
});

describe('exemplos internos de NCM no aplicativo', () => {
  it('mostra conjunto e mesas distintas na consulta por código e na pesquisa', async () => {
    mocks.from.mockClear();
    const entry = await fetchMobileNcmCatalogEntry('94036000');
    const fromAfterEntry = mocks.from.mock.calls.filter(([table]) => table === 'ncms').length;
    const results = await searchMobileNcms('mesa');
    const fromAfterSearch = mocks.from.mock.calls.filter(([table]) => table === 'ncms').length;
    expect(fromAfterEntry).toBe(1);
    expect(fromAfterSearch).toBe(1);
    for (const description of [entry?.internal_description, results[0].internal_description]) {
      expect(description).toContain('Conjunto de mesa e duas cadeiras de madeira em caixa');
      expect(description).toContain('Mesa de jantar de madeira');
      expect(description).toContain('Mesa de centro de madeira');
      expect(description?.split('; ')).toHaveLength(11);
    }
  });
});
