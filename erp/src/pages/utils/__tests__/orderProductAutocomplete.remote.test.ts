import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import { applyProductFiltersAndSort } from '../productService/mapping/productFilterBuilder';
import { SALES_ORDER_AUTOCOMPLETE_COLUMNS } from '../productService/queries/productQueryProjections';
import { fetchMobileProductsPage } from '../../../../../mobile/src/features/products/services/products/mobileProductFetchService';
import { getMobileProductDetails, searchMobileProducts } from '../../../../../mobile/src/services/aiAgent/productAgentService';
import { productDetailColumns } from '../../../services/aiAgent/productAgentToolMappers';
import {
  buildProductAutocompleteFilters, buildProductParentSearchFilter, buildProductSearchTerms,
  buildProductVariationSearchFilter, PRODUCT_VARIATION_FILTER_EMBED, PRODUCT_VARIATION_SEARCH_MATCH_LIMIT,
} from '../../../../../shared-utils/productListSearch';
import { PRODUCT_LIST_PRODUCT_ITEM_TYPE_FILTER } from '../../../../../shared-utils/productListTypeFilters';

const connection = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: connection }));
vi.mock('../../../../../mobile/src/services/supabaseClient', () => ({ supabase: connection }));

// Verificação explícita, apenas leitura. Não registra linhas, identificadores ou credenciais.
it.skipIf(process.env.MORANTE_REMOTE_SEARCH_VERIFY !== '1')(
  'mantém produtos, variações e composições na busca do pedido no Supabase operacional',
  async () => {
    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
    const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim() || '';
    const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD || '';
    expect(url === 'https://hkoxhourxwlddgsfdgws.supabase.co' || url === 'https://hkoxhourxwlddgsfdgws.supabase.co/').toBe(true);
    expect(email.toLowerCase() === 'matheusmorante002@gmail.com' && !!key && !!password).toBe(true);
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) }) },
    });
    connection.from.mockImplementation((table: string) => client.from(table));
    const check = (phase: string, result: { error: { code?: string } | null; status: number }) => {
      const code = result.error?.code || 'sem código';
      expect(!result.error, `${phase} (HTTP ${result.status}, ${code})`).toBe(true);
    };
    const verifyParents = async () => {
      const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
      const sample = { callsBefore: 0, callsAfter: 0, jsonBytesBefore: 0, jsonBytesAfter: 0 };
      const parents = (embed: string) => client.from('products')
        .select('id,product_variations(id),' + embed)
        .eq('deleted', false).not('is_draft', 'is', true).filter('status', 'isdistinct', 'draft')
        .or(PRODUCT_LIST_PRODUCT_ITEM_TYPE_FILTER)
        .order('created_at', { ascending: false }).limit(25);
      const ids = (rows: any[]) => rows.map(row =>
        [row.id, ...row.product_variations.map((v: { id: string }) => v.id).sort()]);
      let nonEmpty = 0;
      for (const input of ['arm', '000212', 'balcão florença pia', 'pia balcao florenca']) {
        const terms = buildProductSearchTerms(input);
        const filters = buildProductAutocompleteFilters(terms);
        const previous = await client.from('product_variations').select('product_id')
          .or(buildProductVariationSearchFilter(terms.searchTerms)).limit(PRODUCT_VARIATION_SEARCH_MATCH_LIMIT + 1);
        check(`Variações para ${input}`, previous);
        const matches = previous.data || [];
        const base = parents('search_variations:product_variations(id)');
        const before = await (matches.length > PRODUCT_VARIATION_SEARCH_MATCH_LIMIT
          ? base.or(filters.variations, { referencedTable: 'search_variations' }).or(filters.parents)
          : base.or(buildProductParentSearchFilter(terms, [...new Set(matches.map(v => v.product_id).filter(Boolean))])));
        const start = connection.from.mock.calls.length;
        const after = await applyProductFiltersAndSort(
          client.from('products').select('id,product_variations(id),' + PRODUCT_VARIATION_FILTER_EMBED),
          { isDraft: false, productsAndCompositionsOnly: true, search: input, searchVariationsAsEmbed: true },
          { orderColumn: 'created_at', ascending: false, from: 0, to: 24 },
        );
        check(`Produtos antes para ${input}`, before);
        check(`Produtos depois para ${input}`, after);
        expect(JSON.stringify(ids(before.data || [])) === JSON.stringify(ids(after.data || []))).toBe(true);
        expect((after.data || []).every((row: object) => !('search_variations' in row))).toBe(true);
        const calls = 1 + connection.from.mock.calls.length - start;
        expect(calls).toEqual(filters.useEmbed ? 1 : 2);
        sample.callsBefore += 2;
        sample.callsAfter += calls;
        sample.jsonBytesBefore += size(matches) + size(before.data);
        sample.jsonBytesAfter += size(after.data) + (calls > 1 ? size(matches) : 0);
        if (after.data?.length) nonEmpty++;
      }
      expect(nonEmpty).toBeGreaterThan(0);
      console.info('Amostra de IDs em quatro buscas, sem cabeçalhos ou compressão', sample);
    };
    const auth = await client.auth.signInWithPassword({ email, password });
    expect(!auth.error, `Login do operador (HTTP ${auth.error?.status})`).toBe(true);
    try {
      expect(auth.data.user?.email?.toLowerCase() === email.toLowerCase()).toBe(true);
      await verifyParents();
      const full = await applyProductFiltersAndSort(
        client.from('products').select(SALES_ORDER_AUTOCOMPLETE_COLUMNS + ',' + PRODUCT_VARIATION_FILTER_EMBED),
        { isDraft: false, productsAndCompositionsOnly: true, search: 'arm', searchVariationsAsEmbed: true },
        { orderColumn: 'created_at', ascending: false, from: 0, to: 0 },
      );
      check('Projeção de venda', full);
      expect(full.data?.length).toBe(1);
      for (const mode of ['autocomplete', 'compositionCandidateSearch', 'manualStockAdjustmentSearch']) {
        const page = await fetchMobileProductsPage(1, 1, {
          search: 'arm', [mode]: true, statusFilter: 'active', itemType: 'standard',
          includeTotal: false, includeTrashEligibility: false, throwOnError: true,
        });
        expect(page.data.length, mode).toBe(1);
      }
      const sample = await client.from('products').select('code,product_variations!inner(sku)')
        .eq('deleted', false).eq('active', true).eq('item_type', 'product').not('is_draft', 'is', true)
        .filter('code', 'match', '^[0-9]{6}$').eq('product_variations.active', true)
        .is('product_variations.merged_to_variation_id', null)
        .filter('product_variations.sku', 'match', '^[0-9]{6}-[0-9]+$')
        .order('created_at', { ascending: false }).limit(1);
      check('Amostra para o assistente', sample);
      const code = sample.data?.[0]?.code;
      const sku = sample.data?.[0]?.product_variations[0]?.sku;
      if (!code || !sku) throw new Error('A amostra não contém um produto com variação.');
      const products = await searchMobileProducts({ termo: code, limite: 5 }, null);
      expect(products.some(p => p.codigo === code)).toBe(true);
      const details = await client.from('products').select(productDetailColumns(false))
        .eq('deleted', false).eq('code', code).single();
      check('Ficha do ERP', details);
      expect(!!details.data && !('cost_price' in details.data)).toBe(true);
      for (const identifier of [code, sku]) {
        const mobile = await getMobileProductDetails(identifier, null);
        expect(mobile?.codigo === code).toBe(true);
        expect(mobile?.precos.precoCusto).toBeUndefined();
      }
      const original = await client.rpc('search_catalog_with_campaign_prices', { p_query: 'mesa', p_limit: 20 });
      const kits = await client.rpc('search_order_composition_suggestions', { p_query: 'mesa' });
      check('Catálogo', original);
      check('Sugestões de composição', kits);
      const expected = original.data.filter((r: any) => r.entity_type.startsWith('composition') && r.composition_id);
      const fields = ['entity_type', 'composition_id', 'composition_variation_id', 'parent_name', 'variation_name',
        'display_name', 'code', 'sku', 'unit_price', 'product_promo_price', 'cost_price'];
      const project = (rows: any[]) => JSON.stringify(rows.map(r => fields.map(field => r[field])));
      expect(project(kits.data) === project(expected)).toBe(true);
    } finally {
      connection.from.mockReset();
      await client.auth.signOut({ scope: 'local' });
    }
  }, 90_000,
);
