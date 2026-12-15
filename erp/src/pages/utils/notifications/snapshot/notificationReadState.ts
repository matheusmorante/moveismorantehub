import { NOTIFICATION_READ_STORAGE_KEY } from './notificationTypes';

/** Returns the set of notification IDs marked as read in localStorage. */
export const getReadNotificationIds = (): Set<string> => {
  try {
    const saved = localStorage.getItem(NOTIFICATION_READ_STORAGE_KEY);
    return new Set(saved ? JSON.parse(saved) : []);
  } catch {
    return new Set();
  }
};

/** Appends one or more notification IDs to localStorage read state. */
export const addReadNotificationIds = (ids: readonly string[]): void => {
  const readIds = getReadNotificationIds();
  ids.forEach((id) => readIds.add(id));
  localStorage.setItem(NOTIFICATION_READ_STORAGE_KEY, JSON.stringify(Array.from(readIds)));
};
