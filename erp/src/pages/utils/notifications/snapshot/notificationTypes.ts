export type NotificationSeverity = 'critical' | 'warning' | 'info';
export type NotificationCategory = 'stock' | 'order' | 'system' | 'match';

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  icon: string;
  link?: string;
  createdAt: Date;
  read?: boolean;
}

export type MatchNotificationSummary = {
  id: string;
  productId: string | null;
  createdAt: string | null;
  hasDesire: boolean;
  customerName: string | null;
};

export const NOTIFICATION_READ_STORAGE_KEY = 'pdv_notifications_read';
export const NOTIFICATION_SNAPSHOT_FRESH_MS = 30_000;
export const NOTIFICATION_FOCUS_REFRESH_COOLDOWN_MS = 60_000;
export const NOTIFICATION_FOCUS_REFRESH_HEALTHY_COOLDOWN_MS = 5 * 60_000;
export const NOTIFICATION_RECONNECT_BATCH_WINDOW_MS = 10_000;
