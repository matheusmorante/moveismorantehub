import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import { excludeTestOrders } from '../../../../../shared-utils/testing/testArtifactQueries';

const connection = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: connection }));
import { fetchGeoMapOrders } from '../orderSyncQueries/dashboardOrdersQueries';
import { isHmlFiscalTestOrder } from '../hmlTestData';

// Somente leitura, opt-in e sem registrar identificadores ou conteúdo dos pedidos.
it.skipIf(process.env.MORANTE_REMOTE_GEO_VERIFY !== '1')(
  'preserva os pedidos do mapa e mede os dados recebidos no Supabase operacional',
  async () => {
    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
    const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim() || '';
    const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD || '';
    expect(url.replace(/\/$/, '')).toBe('https://hkoxhourxwlddgsfdgws.supabase.co');
    expect(email.toLowerCase() === 'matheusmorante002@gmail.com' && !!key && !!password).toBe(true);
    let narrowBytes = 0;
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (input, init) => {
        const response = await fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) });
        const requestUrl = new URL(String(input));
        if (requestUrl.pathname.endsWith('/rest/v1/orders') &&
            requestUrl.searchParams.get('select')?.includes('map_customer:')) {
          narrowBytes = (await response.clone().arrayBuffer()).byteLength;
        }
        return response;
      } },
    });
    connection.from.mockImplementation((table: string) => client.from(table));
    const auth = await client.auth.signInWithPassword({ email, password });
    expect(!auth.error, `Login do operador (HTTP ${auth.error?.status})`).toBe(true);
    try {
      const before = await excludeTestOrders(client.from('orders')
        .select('id,total_amount,status,order_type,customer_name,order_data'))
        .in('status', ['scheduled', 'fulfilled'])
        .or('order_type.is.null,order_type.eq.sale,order_type.eq.showroom')
        .or('deleted.is.null,deleted.eq.false')
        .order('created_at', { ascending: false }).limit(50);
      expect(!before.error, `Leitura anterior (HTTP ${before.status})`).toBe(true);
      expect(before.data?.length).toBeGreaterThan(0);
      const original = (before.data || []).filter((row: any) => !isHmlFiscalTestOrder(row.order_data))
        .map((row: any) => ({
          id: String(row.id),
          totalAmount: Number(row.total_amount || 0),
          status: row.status,
          orderType: row.order_type || 'sale',
          customerData: row.order_data?.customerData || { fullName: row.customer_name || '' },
          shipping: row.order_data?.shipping?.destinationCoords == null
            ? {}
            : { destinationCoords: row.order_data.shipping.destinationCoords },
          itemsSummary: { itemsTotalValue: Number(row.order_data?.itemsSummary?.itemsTotalValue ?? row.total_amount ?? 0) },
          deleted: false,
        }));
      const previousBytes = new TextEncoder().encode(JSON.stringify(before.data)).byteLength;
      const compact = await fetchGeoMapOrders(50, { throwOnError: true });
      expect(JSON.stringify(compact) === JSON.stringify(original)).toBe(true);
      expect(narrowBytes).toBeGreaterThan(0);
      console.info('Amostra do mapa, JSON em bytes sem cabeçalhos ou compressão', {
        linhas: before.data?.length, bytesAntes: previousBytes, bytesDepois: narrowBytes,
      });
    } finally {
      connection.from.mockReset();
      await client.auth.signOut({ scope: 'local' });
    }
  },
  60_000,
);
