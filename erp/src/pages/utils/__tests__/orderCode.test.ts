import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabaseConfig', () => ({ supabase: {} }));

import { formatOrderCode, resolveOrderIndexForUpdate } from '../orderCode';

describe('imutabilidade do código do pedido', () => {
  it('mantém o código já persistido mesmo que uma atualização traga outro valor', () => {
    expect(resolveOrderIndexForUpdate({ orderIndex: 2530 }, { orderIndex: 1, deleted: true })).toBe(
      2530
    );
  });

  it('preserva a apresentação do código após exclusão lógica', () => {
    const deletedOrder = { orderIndex: 2530, orderNumber: 2530, deleted: true };
    expect(formatOrderCode(deletedOrder)).toBe('002530');
    expect(resolveOrderIndexForUpdate(deletedOrder, { deleted: true })).toBe(2530);
  });

  it('exibe identificador rastreável para artefato sem consumir código comercial', () => {
    const testOrder = {
      id: '32f63cc6-39ac-422b-90b2-ed5881c35f0f',
      order_index: null,
      order_number: 'T-32f63cc6-39ac-422b-90b2-ed5881c35f0f',
      order_data: {
        testArtifact: {
          is_test: true,
          runId: '196068ee-6be6-4354-8cf1-295d01ddcad6',
          ownerId: 'eccde09e-72d8-4efe-a387-eb34114dea39',
        },
      },
    };

    expect(formatOrderCode(testOrder)).toBe('TEST-32F63CC6');
  });

  it('ignora estritamente pedidos na faixa de teste (>= 800000) no cálculo da sequência legítima', async () => {
    const { getNextOrderIndex } = await import('../orderCode');
    const { supabase } = await import('../supabaseConfig');

    // Mock do fast-path indexado e do fallback contendo pedidos reais e de teste residuais
    const limitMock = vi.fn().mockResolvedValue({
      data: [{ order_index: 2456, order_number: '2456' }],
      error: null,
    });
    const orderMock = vi.fn().mockReturnValue({ limit: limitMock });
    const ltMock = vi.fn().mockReturnValue({ order: orderMock });
    const notMock = vi.fn().mockReturnValue({ lt: ltMock });
    const selectMock = vi.fn().mockReturnValue({ not: notMock, order: orderMock });
    (supabase as any).from = vi.fn().mockReturnValue({ select: selectMock });

    const nextIndex = await getNextOrderIndex();
    // A sequência real DEVE ser 2457, filtrando códigos >= 800000 direto no banco
    expect(selectMock).toHaveBeenCalledWith('order_index, order_number');
    expect(notMock).toHaveBeenCalledWith('order_index', 'is', null);
    expect(ltMock).toHaveBeenCalledWith('order_index', 800000);
    expect(orderMock).toHaveBeenCalledWith('order_index', { ascending: false });
    expect(limitMock).toHaveBeenCalledWith(1);
    expect(nextIndex).toBe(2457);
  });
});
