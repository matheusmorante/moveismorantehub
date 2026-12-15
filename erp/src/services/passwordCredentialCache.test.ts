// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCachedPasswordStatus,
  getCachedPasswordConfigured,
  markPasswordConfigured,
  resolveCachedPasswordStatus,
} from '../../../shared-utils/auth/passwordCredentialCache';

describe('passwordCredentialCache', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearCachedPasswordStatus();
  });

  it('armazena apenas confirmação positiva por usuário e evita RPCs repetidas', async () => {
    const fetcher = vi.fn().mockResolvedValue(true);

    await expect(resolveCachedPasswordStatus('user-1', fetcher)).resolves.toBe(true);
    await expect(resolveCachedPasswordStatus('user-1', fetcher)).resolves.toBe(true);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getCachedPasswordConfigured('user-1')).toBe(true);
  });

  it('deduplica chamadas simultâneas para o mesmo usuário', async () => {
    let finish!: (value: boolean) => void;
    const fetcher = vi.fn(() => new Promise<boolean>((resolve) => {
      finish = resolve;
    }));

    const first = resolveCachedPasswordStatus('user-2', fetcher);
    const second = resolveCachedPasswordStatus('user-2', fetcher);
    finish(true);

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('não persiste resultado falso e limpa ao sair', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await expect(resolveCachedPasswordStatus('user-3', fetcher)).resolves.toBe(false);
    expect(getCachedPasswordConfigured('user-3')).toBe(false);

    await expect(resolveCachedPasswordStatus('user-3', fetcher)).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);

    markPasswordConfigured('user-3');
    clearCachedPasswordStatus('user-3');
    expect(getCachedPasswordConfigured('user-3')).toBe(false);
  });
});
