import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; args: Array<[string, ...unknown[]]> }>,
  responders: new Map<string, () => Promise<{ data: unknown; error: unknown }>>(),
}));

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    from: (table: string) => {
      const args: Array<[string, ...unknown[]]> = [];
      const record = { table, args };
      mocks.calls.push(record);

      interface MockQueryBuilder {
        select: (cols: string) => MockQueryBuilder;
        in: (col: string, vals: unknown[]) => MockQueryBuilder;
        filter: (col: string, op: string, val: unknown) => MockQueryBuilder;
        order: (col: string) => MockQueryBuilder;
        limit: (n: number) => MockQueryBuilder;
        then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => Promise<unknown>;
      }
      const builder: MockQueryBuilder = {
        select: (cols: string) => {
          args.push(['select', cols]);
          return builder;
        },
        in: (col: string, vals: unknown[]) => {
          args.push(['in', col, vals]);
          return builder;
        },
        filter: (col: string, op: string, val: unknown) => {
          args.push(['filter', col, op, val]);
          return builder;
        },
        order: (col: string) => {
          args.push(['order', col]);
          return builder;
        },
        limit: (n: number) => {
          args.push(['limit', n]);
          return builder;
        },
        then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => {
          const resolver = mocks.responders.get(table);
          const promise = resolver ? resolver() : Promise.resolve({ data: [], error: null });
          return promise.then(resolve, reject);
        },
      };
      return builder;
    },
  },
}));

import {
  fetchSelectedCategoryNodesByIds,
  searchCategoryAutocompleteNodes,
} from './categorySearchService';

describe('categorySearchService', () => {
  beforeEach(() => {
    mocks.calls.length = 0;
    mocks.responders.clear();
  });

  it('evita consultar banco para consultas menores que 3 caracteres', async () => {
    const results = await searchCategoryAutocompleteNodes('sa');
    expect(results).toEqual([]);
    expect(mocks.calls).toHaveLength(0);
  });

  it('consulta com imatch + limite 5 e limita sugestões finais a 5 itens', async () => {
    mocks.responders.set('environments', async () => ({
      data: [{ id: 'env-1', name: 'Sala de Estar' }],
      error: null,
    }));
    mocks.responders.set('categories', async () => ({
      data: [
        { id: 'cat-1', name: 'Sala Jantar A' },
        { id: 'cat-2', name: 'Sala Jantar B' },
        { id: 'cat-3', name: 'Sala Jantar C' },
        { id: 'cat-4', name: 'Sala Jantar D' },
        { id: 'cat-5', name: 'Sala Jantar E' },
      ],
      error: null,
    }));
    mocks.responders.set('environment_categories', async () => ({
      data: [{ environment_id: 'env-1', category_id: 'cat-1' }],
      error: null,
    }));

    const results = await searchCategoryAutocompleteNodes('  Sala  ', 'all');

    expect(results).toHaveLength(5);
    expect(results.some((node) => node.id === 'cat-1' && node.parentNames?.[0] === 'Sala de Estar')).toBe(
      true
    );
    const envCall = mocks.calls.find((c) => c.table === 'environments');
    expect(envCall?.args).toContainEqual(['select', 'id, name']);
    expect(envCall?.args).toContainEqual(['limit', 5]);
  });

  it('carrega rótulos por ID apenas para campos id e name', async () => {
    mocks.responders.set('categories', async () => ({
      data: [{ id: 'c-1', name: 'Sofás' }],
      error: null,
    }));
    mocks.responders.set('environments', async () => ({
      data: [{ id: 'e-1', name: 'Quarto' }],
      error: null,
    }));

    const nodes = await fetchSelectedCategoryNodesByIds(['c-1', 'e-1']);
    expect(nodes).toEqual([
      { id: 'c-1', name: 'Sofás', isEnvironment: false },
      { id: 'e-1', name: 'Quarto', isEnvironment: true },
    ]);
  });
});
