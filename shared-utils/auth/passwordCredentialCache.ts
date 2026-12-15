const PASSWORD_STATUS_STORAGE_PREFIX = 'mh_pwd_configured_v1:';
const PASSWORD_STATUS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedPasswordStatus {
  configured: boolean;
  expiresAt: number;
}

const memoryCache = new Map<string, CachedPasswordStatus>();
const inFlightChecks = new Map<string, Promise<boolean>>();

const readStorageEntry = (userId: string): CachedPasswordStatus | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(`${PASSWORD_STATUS_STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPasswordStatus>;
    if (parsed?.configured === true && typeof parsed.expiresAt === 'number') {
      return { configured: true, expiresAt: parsed.expiresAt };
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
};

const writeStorageEntry = (userId: string, entry: CachedPasswordStatus): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(`${PASSWORD_STATUS_STORAGE_PREFIX}${userId}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota/access errors
  }
};

const removeStorageEntry = (userId: string): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(`${PASSWORD_STATUS_STORAGE_PREFIX}${userId}`);
  } catch {
    // Ignore storage access errors
  }
};

/**
 * Reads whether the given user has already been confirmed to have a password
 * within the current cache TTL.
 */
export const getCachedPasswordConfigured = (userId?: string): boolean => {
  if (!userId) return false;
  const now = Date.now();
  const inMemory = memoryCache.get(userId);
  if (inMemory) {
    if (inMemory.configured && inMemory.expiresAt > now) return true;
    memoryCache.delete(userId);
  }
  const persisted = readStorageEntry(userId);
  if (persisted && persisted.expiresAt > now) {
    memoryCache.set(userId, persisted);
    return true;
  }
  if (persisted) removeStorageEntry(userId);
  return false;
};

/**
 * Caches a confirmed password configuration (`true`) for the user.
 */
export const markPasswordConfigured = (userId?: string): void => {
  if (!userId) return;
  const entry: CachedPasswordStatus = {
    configured: true,
    expiresAt: Date.now() + PASSWORD_STATUS_CACHE_TTL_MS,
  };
  memoryCache.set(userId, entry);
  writeStorageEntry(userId, entry);
};

/**
 * Clears cached password state on logout or user change.
 */
export const clearCachedPasswordStatus = (userId?: string): void => {
  if (!userId) {
    memoryCache.clear();
    inFlightChecks.clear();
    return;
  }
  memoryCache.delete(userId);
  inFlightChecks.delete(userId);
  removeStorageEntry(userId);
};

/**
 * Deduplicates concurrent password credential checks per user and skips RPCs
 * when password setup has already been confirmed recently.
 */
export const resolveCachedPasswordStatus = async (
  userId: string | undefined,
  fetcher: () => Promise<boolean>
): Promise<boolean> => {
  if (!userId) return fetcher();
  if (getCachedPasswordConfigured(userId)) return true;

  const existing = inFlightChecks.get(userId);
  if (existing) return existing;

  const request = fetcher()
    .then((hasPassword) => {
      if (hasPassword) markPasswordConfigured(userId);
      return hasPassword;
    })
    .finally(() => {
      inFlightChecks.delete(userId);
    });

  inFlightChecks.set(userId, request);
  return request;
};
