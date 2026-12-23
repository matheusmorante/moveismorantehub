import { useEffect } from 'react';

const CONVERSATIONS_FALLBACK_POLL_MS = 90_000;
const CONVERSATIONS_RESUME_COOLDOWN_MS = 10_000;

export function useConversationsPolling(onTriggerRefresh: () => void) {
  useEffect(() => {
    let lastResumeRefreshAt = 0;
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        onTriggerRefresh();
      }
    }, CONVERSATIONS_FALLBACK_POLL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastResumeRefreshAt < CONVERSATIONS_RESUME_COOLDOWN_MS) return;
      lastResumeRefreshAt = now;
      onTriggerRefresh();
    };

    window.addEventListener('focus', handleVisibilityChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [onTriggerRefresh]);
}
