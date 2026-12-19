import { describe, expect, it, vi } from 'vitest';
import { handleConsultarMeusPedidos } from './orderTools.js';

const context = {
  conversationId: 'conversation-2',
  contactPhone: '+55 (41) 99999-8888',
};

const makeQuery = (data: unknown, error: unknown = null) => {
  const query: Record<string, any> = {};
  for (const method of ['select', 'eq', 'or', 'order']) {
    query[method] = vi.fn(() => query);
  }
  query.limit = vi.fn(() => Promise.resolve({ data, error }));
  return query;
};

describe('consulta de pedidos do atendimento WhatsApp', () => {
  it('não associa pedidos a um telefone apenas parecido', async () => {
    const ordersQuery = makeQuery([]);
    const supabase = {
      rpc: vi.fn().mockResolvedValue({
        data: [{ id: 'wrong-customer', phone: '+55 (41) 99999-8887' }],
        error: null,
      }),
      from: vi.fn(() => ordersQuery),
    };

    const result = await handleConsultarMeusPedidos(supabase as any, {}, context);

    expect(result.success).toBe(true);
    expect(result.pedidos).toEqual([]);
    expect(supabase.rpc).toHaveBeenCalledWith('find_people_by_phone_last8', {
      p_last8: ['99998888'],
      p_person_type: 'customers',
      p_limit: 21,
    });
    expect(ordersQuery.eq).not.toHaveBeenCalled();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('consulta pedidos pelo ID do cliente confirmado por telefone exato', async () => {
    const ordersQuery = makeQuery([
      {
        id: 'order-1',
        order_number: 321,
        order_type: 'sale',
        status: 'scheduled',
        items: [{ name: 'Mesa', quantity: 1 }],
      },
    ]);
    const supabase = {
      rpc: vi.fn().mockResolvedValue({
        data: [{ id: 'customer-1', phone: '+55 (41) 99999-8888' }],
        error: null,
      }),
      from: vi.fn(() => ordersQuery),
    };

    const result = await handleConsultarMeusPedidos(supabase as any, {}, context);

    expect(result.success).toBe(true);
    expect(result.totalPedidos).toBe(1);
    expect(ordersQuery.eq).toHaveBeenCalledWith('customer_id', 'customer-1');
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('distingue falha na busca de cadastro de ausência de pedidos', async () => {
    const supabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: new Error('falha interna do banco') }),
      from: vi.fn(),
    };

    const result = await handleConsultarMeusPedidos(supabase as any, {}, context);

    expect(result.success).toBe(false);
    expect(result.code).toBe('DATABASE_ERROR');
    expect(JSON.stringify(result)).not.toContain('falha interna');
  });
});
