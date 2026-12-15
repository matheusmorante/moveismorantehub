import { addReadNotificationIds } from './snapshot/notificationReadState';
import {
  fetchAndNotify,
  notificationStore,
  publishNotifications,
  releaseIfIdle,
} from './snapshot/notificationSnapshotFetcher';
import { startNotificationListeners } from './snapshot/notificationSubscriptionLifecycle';
import {
  NOTIFICATION_SNAPSHOT_FRESH_MS,
  type AppNotification,
  type NotificationCategory,
  type NotificationSeverity,
} from './snapshot/notificationTypes';

export type { AppNotification, NotificationCategory, NotificationSeverity };

/** Marks a single notification ID as read and broadcasts to subscribers. */
export const markAsRead = (id: string) => {
  addReadNotificationIds([id]);
  publishNotifications();
};

/** Marks a batch of notification IDs as read and broadcasts to subscribers. */
export const markAllAsRead = (ids: string[]) => {
  addReadNotificationIds(ids);
  publishNotifications();
};

/**
 * Subscribe to all system notifications.
 * Returns an unsubscribe function.
 */
export const subscribeToNotifications = (
  callback: (notifications: AppNotification[]) => void,
  { reuseOnReopen = false }: { reuseOnReopen?: boolean } = {}
) => {
  if (notificationStore.idleReleaseTimer !== null) {
    clearTimeout(notificationStore.idleReleaseTimer);
    notificationStore.idleReleaseTimer = null;
    if (Date.now() - notificationStore.fetchedAt >= NOTIFICATION_SNAPSHOT_FRESH_MS) {
      releaseIfIdle();
    }
  }

  notificationStore.subscribers.add(callback);
  if (!notificationStore.stop) {
    startNotificationListeners();
  }

  if (notificationStore.fetchedAt) publishNotifications();
  if (
    !notificationStore.fetchedAt ||
    Date.now() - notificationStore.fetchedAt >= NOTIFICATION_SNAPSHOT_FRESH_MS
  ) {
    if (
      notificationStore.request &&
      notificationStore.requestIncludesProducts &&
      notificationStore.requestIncludesOrders
    ) {
      notificationStore.subscriberNeedsRetry = true;
    } else {
      void fetchAndNotify(true, true, true);
    }
  }

  return () => {
    if (!notificationStore.subscribers.delete(callback) || notificationStore.subscribers.size) return;
    const age = Date.now() - notificationStore.fetchedAt;
    if (
      reuseOnReopen &&
      notificationStore.lastAttemptSucceeded &&
      !notificationStore.matchRowsStale &&
      notificationStore.hasPendingChanges &&
      !notificationStore.hasPendingChanges() &&
      !notificationStore.request &&
      age >= 0 &&
      age < NOTIFICATION_SNAPSHOT_FRESH_MS
    ) {
      notificationStore.idleReleaseTimer = setTimeout(
        releaseIfIdle,
        NOTIFICATION_SNAPSHOT_FRESH_MS - age
      );
      return;
    }
    releaseIfIdle();
  };
};
