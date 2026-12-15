// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEmployeeSyncCache, syncEmployeeRecord } from './employeeSyncService';

const createMockSupabase = () => {
  const limit = vi.fn().mockResolvedValue({
    data: [{ id: 'emp-1', email: 'op@morantehub.com', full_name: 'Operador' }],
    error: null,
  });
  const order = vi.fn(() => ({ order, limit }));
  const ilike = vi.fn(() => ({ order }));
  const or = vi.fn(() => ({ ilike }));
  const eq = vi.fn(() => ({ or }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));

  return { client: { from } as any, from, limit };
};

describe('employeeSyncService', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearEmployeeSyncCache();
  });

  it('evita consultas repetidas em people após confirmação para o mesmo e-mail', async () => {
    const { client, from } = createMockSupabase();
    const profileData = { id: 'u1', email: 'op@morantehub.com', role: 'administrator' as const };

    await syncEmployeeRecord({
      userEmail: 'op@morantehub.com',
      profileData,
      isMaster: true,
      supabaseClient: client,
    });
    await syncEmployeeRecord({
      userEmail: 'op@morantehub.com',
      profileData,
      isMaster: true,
      supabaseClient: client,
    });

    expect(from).toHaveBeenCalledTimes(1);

    clearEmployeeSyncCache('op@morantehub.com');
    await syncEmployeeRecord({
      userEmail: 'op@morantehub.com',
      profileData,
      isMaster: true,
      supabaseClient: client,
    });

    expect(from).toHaveBeenCalledTimes(2);
  });
});
