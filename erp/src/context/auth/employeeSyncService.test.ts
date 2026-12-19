// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEmployeeSyncCache, syncEmployeeRecord } from './employeeSyncService';

const createMockSupabase = () => {
  const rpc = vi.fn().mockResolvedValue({
    data: [{ id: 'emp-1', email: 'op@morantehub.com', full_name: 'Operador' }],
    error: null,
  });

  return { client: { rpc } as any, rpc };
};

describe('employeeSyncService', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearEmployeeSyncCache();
  });

  it('evita consultas repetidas em people após confirmação para o mesmo e-mail', async () => {
    const { client, rpc } = createMockSupabase();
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

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('find_active_employees_by_email', {
      p_email: 'op@morantehub.com',
      p_limit: 1,
    });

    clearEmployeeSyncCache('op@morantehub.com');
    await syncEmployeeRecord({
      userEmail: 'op@morantehub.com',
      profileData,
      isMaster: true,
      supabaseClient: client,
    });

    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
