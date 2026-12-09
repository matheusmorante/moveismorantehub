import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { rpc: vi.fn() } }));
vi.mock('../../../../services/supabaseClient', () => ({ supabase: supabaseMock }));

import { getNextSequentialProductCode } from '../products/mobileProductCodeService';

describe('reserva de código do aplicativo', () => {
  beforeEach(() => vi.resetAllMocks());

  it('usa a mesma reserva do ERP', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: '004103', error: null });
    await expect(getNextSequentialProductCode()).resolves.toBe('004103');
    expect(supabaseMock.rpc).toHaveBeenCalledExactlyOnceWith('reserve_next_product_code');
  });

  it('bloqueia a geração ao perder a conexão', async () => {
    supabaseMock.rpc.mockRejectedValue(new Error('offline'));
    await expect(getNextSequentialProductCode()).rejects.toThrow('Não foi possível reservar');
  });
});
