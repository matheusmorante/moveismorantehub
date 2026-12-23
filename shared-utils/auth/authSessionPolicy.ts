/** Session token refreshes do not change user metadata or password credentials. */
export const shouldRunAuthSessionMaintenance = (event: string): boolean =>
  event !== 'TOKEN_REFRESHED';

/** Cooldown for re-reading profiles on repeated TOKEN_REFRESHED / duplicate SIGNED_IN bursts. */
export const PROFILE_TOKEN_REFRESH_COOLDOWN_MS = 5 * 60_000;

export const shouldSkipProfileRefreshOnTokenRefresh = (
  event: string,
  resolvedUserId: string | null | undefined,
  incomingUserId: string | null | undefined,
  lastResolvedAt: number,
  now: number = Date.now()
): boolean =>
  event === 'TOKEN_REFRESHED' &&
  Boolean(resolvedUserId) &&
  resolvedUserId === incomingUserId &&
  lastResolvedAt > 0 &&
  now - lastResolvedAt < PROFILE_TOKEN_REFRESH_COOLDOWN_MS;
