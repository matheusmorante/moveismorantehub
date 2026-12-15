import { createClient } from '@supabase/supabase-js';
import { expect, it } from 'vitest';

// Consulta real somente leitura, sem registrar dados nem credenciais.
it.skipIf(process.env.MORANTE_REMOTE_AGENDA_VERIFY !== '1')(
  'confirma que a agenda com filtro de eventos não retorna pedidos nem contadores',
  async () => {
    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
    const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim() || '';
    const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD || '';
    expect(url.replace(/\/$/, '')).toBe('https://hkoxhourxwlddgsfdgws.supabase.co');
    expect(email.toLowerCase() === 'matheusmorante002@gmail.com' && !!key && !!password).toBe(true);
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) }) },
    });
    const auth = await client.auth.signInWithPassword({ email, password });
    expect(!auth.error, `Login do operador (HTTP ${auth.error?.status})`).toBe(true);
    try {
      const response = await client.rpc('list_order_schedule_ids', {
        p_scope: 'agenda', p_filters: { kind: 'events' }, p_page: 1, p_page_size: 100, p_all_ids: true,
      });
      expect(!response.error, `Consulta da Agenda (HTTP ${response.status})`).toBe(true);
      expect(response.data).toEqual({ ids: [], total: 0, counts: {} });
    } finally {
      await client.auth.signOut({ scope: 'local' });
    }
  },
  45_000,
);
