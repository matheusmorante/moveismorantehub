import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { rpc: vi.fn() } }));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: supabaseMock }));

import { getNextSequentialProductCode } from './mutations/productSkuService';

describe('reserva de código do ERP', () => {
  beforeEach(() => vi.resetAllMocks());

  it('usa o código reservado no servidor', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: '004102', error: null });
    await expect(getNextSequentialProductCode()).resolves.toBe('004102');
    expect(supabaseMock.rpc).toHaveBeenCalledExactlyOnceWith('reserve_next_product_code');
  });

  it('não inventa 000001 quando o servidor recusa a reserva', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: { message: 'indisponível' } });
    await expect(getNextSequentialProductCode()).rejects.toThrow('Não foi possível reservar');
  });
});
