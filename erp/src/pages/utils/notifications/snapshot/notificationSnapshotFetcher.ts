import type Product from '../../../types/product.type';
import { buildMatchNotifications } from './notificationBuilders';
import {
  fetchNotificationMatchRows,
  fetchNotificationOrderSource,
  fetchNotificationProductSource,
} from './notificationDataLoaders';
import { getReadNotificationIds } from './notificationReadState';
import type { AppNotification, MatchNotificationSummary } from './notificationTypes';

export interface NotificationStoreState {
  subscribers: Set<(notifications: AppNotification[]) => void>;
  snapshot: AppNotification[];
  request: Promise<void> | null;
  needsRefresh: boolean;
  subscriberNeedsRetry: boolean;
  needsProductRefresh: boolean;
  needsOrderRefresh: boolean;
  needsMatchRefresh: boolean;
  requestIncludesProducts: boolean;
  requestIncludesOrders: boolean;
  requestIncludesMatches: boolean;
  lastAttemptIncludesProducts: boolean;
  lastAttemptIncludesOrders: boolean;
  lastAttemptIncludesMatches: boolean;
  productsCache: Array<Pick<Product, 'id' | 'description'>> | null;
  productNotificationsCache: AppNotification[] | null;
  orderNotificationsCache: AppNotification[] | null;
  matchRowsCache: MatchNotificationSummary[] | null;
  matchRowsStale: boolean;
  draftCountCache: number | null;
  generation: number;
  fetchedAt: number;
  sessionInvalidated: boolean;
  stop: (() => void) | null;
  idleReleaseTimer: ReturnType<typeof setTimeout> | null;
  hasPendingChanges: (() => boolean) | null;
  abortController: AbortController | null;
  requestStartedAt: number;
  lastAttemptStartedAt: number;
  lastAttemptSucceeded: boolean;
  reconnectBatchStartedAt: number;
  reconnectBatchUntil: number;
}

export const notificationStore: NotificationStoreState = {
  subscribers: new Set(),
  snapshot: [],
  request: null,
  needsRefresh: false,
  subscriberNeedsRetry: false,
  needsProductRefresh: false,
  needsOrderRefresh: false,
  needsMatchRefresh: false,
  requestIncludesProducts: false,
  requestIncludesOrders: false,
  requestIncludesMatches: false,
  lastAttemptIncludesProducts: false,
  lastAttemptIncludesOrders: false,
  lastAttemptIncludesMatches: false,
  productsCache: null,
  productNotificationsCache: null,
  orderNotificationsCache: null,
  matchRowsCache: null,
  matchRowsStale: true,
  draftCountCache: null,
  generation: 0,
  fetchedAt: 0,
  sessionInvalidated: false,
  stop: null,
  idleReleaseTimer: null,
  hasPendingChanges: null,
  abortController: null,
  requestStartedAt: 0,
  lastAttemptStartedAt: 0,
  lastAttemptSucceeded: false,
  reconnectBatchStartedAt: 0,
  reconnectBatchUntil: 0,
};

export const publishNotifications = () => {
  const read = getReadNotificationIds();
  const snapshot = notificationStore.snapshot.map((entry) => ({
    ...entry,
    read: read.has(entry.id),
  }));
  notificationStore.subscribers.forEach((subscriber) => subscriber(snapshot));
};

export const invalidateNotificationWork = () => {
  const s = notificationStore;
  s.generation += 1;
  s.abortController?.abort();
  s.abortController = null;
  s.request = null;
  s.requestStartedAt = 0;
  s.needsRefresh = false;
  s.subscriberNeedsRetry = false;
  s.needsProductRefresh = false;
  s.needsOrderRefresh = false;
  s.needsMatchRefresh = false;
  s.requestIncludesProducts = false;
  s.requestIncludesOrders = false;
  s.requestIncludesMatches = false;
  s.lastAttemptStartedAt = 0;
  s.lastAttemptSucceeded = false;
  s.lastAttemptIncludesProducts = false;
  s.lastAttemptIncludesOrders = false;
  s.lastAttemptIncludesMatches = false;
  s.productsCache = null;
  s.productNotificationsCache = null;
  s.orderNotificationsCache = null;
  s.matchRowsCache = null;
  s.matchRowsStale = true;
  s.draftCountCache = null;
  s.reconnectBatchStartedAt = 0;
  s.reconnectBatchUntil = 0;
};

export const releaseIfIdle = () => {
  if (notificationStore.subscribers.size) return false;
  if (notificationStore.idleReleaseTimer !== null) clearTimeout(notificationStore.idleReleaseTimer);
  notificationStore.idleReleaseTimer = null;
  notificationStore.stop?.();
  notificationStore.stop = null;
  notificationStore.hasPendingChanges = null;
  invalidateNotificationWork();
  notificationStore.snapshot = [];
  notificationStore.fetchedAt = 0;
  return true;
};

export const fetchAndNotify = async (
  refreshProducts = true,
  refreshOrders = true,
  refreshMatches = false
): Promise<void> => {
  const s = notificationStore;
  if (!s.subscribers.size || s.sessionInvalidated) return;
  if (s.request) {
    s.needsRefresh = true;
    s.needsProductRefresh ||= refreshProducts;
    s.needsOrderRefresh ||= refreshOrders;
    s.needsMatchRefresh ||= refreshMatches;
    return s.request;
  }

  const shouldRefreshProducts = refreshProducts || s.productsCache === null;
  const shouldRefreshOrders = refreshOrders || s.draftCountCache === null;
  const shouldRefreshMatches = refreshMatches || s.matchRowsStale || s.matchRowsCache === null;
  const generation = s.generation;
  const controller = new AbortController();
  const requestStartedAt = Date.now();
  s.abortController = controller;
  s.requestStartedAt = requestStartedAt;
  s.lastAttemptStartedAt = requestStartedAt;
  s.lastAttemptSucceeded = false;
  s.requestIncludesProducts = shouldRefreshProducts;
  s.requestIncludesOrders = shouldRefreshOrders;
  s.requestIncludesMatches = shouldRefreshMatches;
  s.lastAttemptIncludesProducts = shouldRefreshProducts;
  s.lastAttemptIncludesOrders = shouldRefreshOrders;
  s.lastAttemptIncludesMatches = shouldRefreshMatches;

  const isCurrent = () =>
    generation === s.generation &&
    !controller.signal.aborted &&
    s.subscribers.size > 0 &&
    !s.sessionInvalidated;

  s.request = (async () => {
    let succeeded = false;
    let matchRefreshSucceeded = !shouldRefreshMatches;
    try {
      let products = s.productsCache;
      let productNotifications = s.productNotificationsCache;
      if (shouldRefreshProducts) {
        const productSource = await fetchNotificationProductSource(controller.signal);
        if (!isCurrent() || !productSource) return;
        products = productSource.products;
        productNotifications = productSource.productNotifications;
      }
      if (!isCurrent() || !products || !productNotifications) return;

      let draftCount = s.draftCountCache;
      let orderNotifications = s.orderNotificationsCache;
      if (shouldRefreshOrders) {
        try {
          const orderSource = await fetchNotificationOrderSource(controller.signal);
          if (!orderSource) return;
          draftCount = orderSource.draftCount;
          orderNotifications = orderSource.orderNotifications;
        } catch {
          return;
        }
        if (!isCurrent()) return;
      }
      if (draftCount === null || !orderNotifications) return;

      let matchRows = s.matchRowsCache;
      if (shouldRefreshMatches) {
        try {
          const loaded = await fetchNotificationMatchRows(controller.signal);
          if (!isCurrent()) return;
          if (loaded) {
            matchRows = loaded;
            s.matchRowsCache = matchRows;
            s.matchRowsStale = false;
            matchRefreshSucceeded = true;
          } else {
            s.matchRowsStale = true;
          }
        } catch (error) {
          s.matchRowsStale = true;
          throw error;
        }
      }

      const matchNotifs = buildMatchNotifications(products, matchRows || []);
      if (!isCurrent()) return;

      const allNotifications = [...productNotifications, ...orderNotifications, ...matchNotifs];
      allNotifications.sort((a, b) => {
        const order = { critical: 0, warning: 1, info: 2, match: 2 };
        return (order[a.severity] || 3) - (order[b.severity] || 3);
      });

      s.productsCache = products;
      s.productNotificationsCache = productNotifications;
      s.orderNotificationsCache = orderNotifications;
      s.draftCountCache = draftCount;
      s.snapshot = allNotifications;
      s.fetchedAt = Date.now();
      succeeded = true;
    } catch (error) {
      if (isCurrent()) console.warn('[Alertas] Não foi possível atualizar os alertas:', error);
    } finally {
      if (generation === s.generation && s.abortController === controller) {
        s.abortController = null;
        s.request = null;
        s.requestStartedAt = 0;
        s.lastAttemptSucceeded = succeeded;
        s.lastAttemptIncludesMatches = succeeded && matchRefreshSucceeded;
        s.requestIncludesProducts = false;
        s.requestIncludesOrders = false;
        s.requestIncludesMatches = false;
        publishNotifications();
        const retryForSubscriber = s.subscriberNeedsRetry && !succeeded;
        s.subscriberNeedsRetry = false;
        if ((s.needsRefresh || retryForSubscriber) && s.subscribers.size) {
          const nextProductRefresh = s.needsProductRefresh || retryForSubscriber;
          const nextOrderRefresh = s.needsOrderRefresh || retryForSubscriber;
          const nextMatchRefresh = s.needsMatchRefresh || retryForSubscriber;
          s.needsRefresh = false;
          s.needsProductRefresh = false;
          s.needsOrderRefresh = false;
          s.needsMatchRefresh = false;
          void fetchAndNotify(nextProductRefresh, nextOrderRefresh, nextMatchRefresh);
        }
      }
    }
  })();

  return s.request;
};
