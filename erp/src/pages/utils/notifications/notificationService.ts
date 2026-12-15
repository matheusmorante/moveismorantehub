import { supabase } from '@/pages/utils/supabaseConfig';
import Product from '../../types/product.type';
import { getSettings, subscribeToSettings } from '@/pages/utils/settingsService';
import { isIdentifiedTestArtifact } from '../../../../../shared-utils/testing/testArtifactPolicy';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import { subscribeToOrderChanges, subscribeToOrderSignals } from '../orderSyncQueries/sharedOrdersRealtime';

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

type MatchNotificationSummary = {
  id: string;
  productId: string | null;
  createdAt: string | null;
  hasDesire: boolean;
  customerName: string | null;
};

const READ_KEY = 'pdv_notifications_read';
const SNAPSHOT_FRESH_MS = 30_000;
const FOCUS_REFRESH_COOLDOWN_MS = 60_000;
const RECONNECT_BATCH_WINDOW_MS = 10_000;

const getReadIds = (): Set<string> => {
  try {
    const saved = localStorage.getItem(READ_KEY);
    return new Set(saved ? JSON.parse(saved) : []);
  } catch {
    return new Set();
  }
};

export const markAsRead = (id: string) => {
  const readIds = getReadIds();
  readIds.add(id);
  localStorage.setItem(READ_KEY, JSON.stringify(Array.from(readIds)));
  publishNotifications();
};

export const markAllAsRead = (ids: string[]) => {
  const readIds = getReadIds();
  ids.forEach((id) => readIds.add(id));
  localStorage.setItem(READ_KEY, JSON.stringify(Array.from(readIds)));
  publishNotifications();
};

/**
 * Build product-based notifications:
 * - Skips products with condition === 'salvado'
 * - Respects per-product notificationConfig
 * - Critical: stock == 0 (if notifyZeroStock is true or not configured)
 * - Warning: stock <= minStock (if notifyMinStock is true or not configured)
 * - Support Variations: If product has variations, checks each variation's stock
 */
const buildProductNotifications = (products: Product[]): AppNotification[] => {
  const readIds = getReadIds();
  const notifications: AppNotification[] = [];
  const settings = getSettings();
  const allowedConditions = settings.stockNotificationConditions || ['novo'];

  products
    .filter((p) => {
      if (p.deleted || !p.active || p.itemType !== 'product') return false;

      // Allow notification if the product's condition is in the allowed list
      // If condition is empty/null, we might treat it as 'novo' or skip it.
      // Let's assume empty condition is not filtered unless explicitly handled.
      const condition = p.condition || 'novo';
      return allowedConditions.includes(condition as any);
    })
    .forEach((product) => {
      const cfg = product.notificationConfig;

      // If product has notifications explicitly disabled, skip
      if (cfg && cfg.enabled === false) return;

      const customNote = cfg?.notifyCustom ? `\nNota: ${cfg.notifyCustom}` : '';

      // Helper to add notification
      const addNotif = (
        id: string,
        title: string,
        description: string,
        severity: NotificationSeverity
      ) => {
        notifications.push({
          id,
          title,
          description: description + customNote,
          severity,
          category: 'stock',
          icon:
            severity === 'critical'
              ? 'bi-exclamation-octagon-fill'
              : 'bi-exclamation-triangle-fill',
          link: '/registrations/products',
          createdAt: new Date(),
          read: readIds.has(id),
        });
      };

      // CASE 1: Product has variations
      if (product.hasVariations && product.variations && product.variations.length > 0) {
        product.variations.forEach((v) => {
          const stock = v.stock ?? 0;
          const minStock = v.minStock ?? 0;

          // Zero stock alert for variation
          const wantsZero = !cfg || cfg.notifyZeroStock !== false;
          if (wantsZero && stock === 0) {
            const id = `stock_zero_var_${product.id}_${v.id}`;
            addNotif(
              id,
              'Variação sem Estoque',
              `"${product.description}" (${v.name}) está sem estoque.`,
              'critical'
            );
          }

          // Min stock alert for variation
          const wantsMin = !cfg || cfg.notifyMinStock !== false;
          if (wantsMin && minStock > 0 && stock > 0 && stock <= minStock) {
            const id = `stock_min_var_${product.id}_${v.id}`;
            addNotif(
              id,
              'Variação em Estoque Mínimo',
              `"${product.description}" (${v.name}) atingiu o mínimo (${stock}/${minStock}).`,
              'warning'
            );
          }
        });
      }
      // CASE 2: Single product (no variations)
      else if (!product.hasVariations) {
        const stock = product.stock ?? 0;
        const minStock = product.minStock ?? 0;

        // Zero stock alert
        const wantsZero = !cfg || cfg.notifyZeroStock !== false;
        if (wantsZero && stock === 0) {
          const id = `stock_zero_${product.id}`;
          addNotif(
            id,
            'Estoque Zerado',
            `"${product.description}" está sem estoque (0 ${product.unit || 'un'}).`,
            'critical'
          );
        }

        // Min stock alert
        const wantsMin = !cfg || cfg.notifyMinStock !== false;
        if (wantsMin && minStock > 0 && stock > 0 && stock <= minStock) {
          const id = `stock_min_${product.id}`;
          addNotif(
            id,
            'Estoque Mínimo Atingido',
            `"${product.description}" com ${stock} ${product.unit || 'un'} (mínimo: ${minStock}).`,
            'warning'
          );
        }
      }
    });

  return notifications;
};

const buildMatchNotifications = (
  products: Array<Pick<Product, 'id' | 'description'>> ,
  matches: MatchNotificationSummary[],
): AppNotification[] => {
  const readIds = getReadIds();
  const notifications: AppNotification[] = [];
  const productsById = new Map<string, Pick<Product, 'id' | 'description'>>(
    products.map((product) => [product.id, product] as const),
  );

  matches.forEach((m) => {
    const product = m.productId ? productsById.get(m.productId) : undefined;

    if (m.hasDesire && product) {
      const id = `match_alert_${m.id}`;
      notifications.push({
        id,
        title: 'Oportunidade de Venda!',
        description: `"${product.description}" (Salvado) coincide com o desejo de ${m.customerName || 'um cliente'}.`,
        severity: 'info',
        category: 'match',
        icon: 'bi-stars',
        link: '/customers/desires',
        createdAt: new Date(m.createdAt || new Date()),
        read: readIds.has(id),
      });
    }
  });

  return notifications;
};

const buildOrderNotifications = (draftCount: number): AppNotification[] => {
  const readIds = getReadIds();
  const notifications: AppNotification[] = [];

  if (draftCount > 0) {
    const id = `draft_orders_alert_${draftCount}`;
    notifications.push({
      id,
      title: 'Pedidos em Rascunho',
      description:
        draftCount === 1
          ? `Existe 1 pedido em rascunho aguardando finalização.`
          : `Existem ${draftCount} pedidos em rascunho aguardando finalização.`,
      severity: 'info',
      category: 'order',
      icon: 'bi-file-earmark-text-fill',
      link: '/sales-order',
      createdAt: new Date(),
      read: readIds.has(id),
    });
  }

  return notifications;
};

/**
 * Subscribe to all system notifications.
 * Returns an unsubscribe function.
 */
const notificationSubscribers = new Set<(notifications: AppNotification[]) => void>();
let notificationSnapshot: AppNotification[] = [];
let notificationRequest: Promise<void> | null = null;
let notificationNeedsProductRefresh = false;
let notificationNeedsOrderRefresh = false;
let notificationNeedsMatchRefresh = false;
let notificationRequestIncludesProducts = false;
let notificationRequestIncludesOrders = false;
let notificationRequestIncludesMatches = false;
let notificationLastAttemptIncludesProducts = false;
let notificationLastAttemptIncludesOrders = false;
let notificationLastAttemptIncludesMatches = false;
let notificationProductsCache: Array<Pick<Product, 'id' | 'description'>> | null = null;
let notificationProductNotificationsCache: AppNotification[] | null = null;
let notificationOrderNotificationsCache: AppNotification[] | null = null;
let notificationMatchRowsCache: MatchNotificationSummary[] | null = null;
let notificationMatchRowsStale = true;
let notificationDraftCountCache: number | null = null;
let notificationGeneration = 0;
let notificationFetchedAt = 0;
let notificationSessionInvalidated = false;
let notificationStop: (() => void) | null = null;
let idleReleaseTimer: ReturnType<typeof setTimeout> | null = null;
let hasPendingNotificationChanges: (() => boolean) | null = null;
let notificationNeedsRefresh = false;
let notificationSubscriberNeedsRetry = false;
let notificationAbortController: AbortController | null = null;
let notificationRequestStartedAt = 0;
let notificationLastAttemptStartedAt = 0;
let notificationLastAttemptSucceeded = false;
let notificationReconnectBatchStartedAt = 0;
let notificationReconnectBatchUntil = 0;
const publishNotifications = () => {
  const read = getReadIds();
  const snapshot = notificationSnapshot.map((entry) => ({ ...entry, read: read.has(entry.id) }));
  notificationSubscribers.forEach((subscriber) => subscriber(snapshot));
};

const invalidateNotificationWork = () => {
  notificationGeneration += 1;
  notificationAbortController?.abort();
  notificationAbortController = null;
  notificationRequest = null;
  notificationRequestStartedAt = 0;
  notificationNeedsRefresh = false;
  notificationSubscriberNeedsRetry = false;
  notificationNeedsProductRefresh = false;
  notificationNeedsOrderRefresh = false;
  notificationNeedsMatchRefresh = false;
  notificationRequestIncludesProducts = false;
  notificationRequestIncludesOrders = false;
  notificationRequestIncludesMatches = false;
  notificationLastAttemptStartedAt = 0;
  notificationLastAttemptSucceeded = false;
  notificationLastAttemptIncludesProducts = false;
  notificationLastAttemptIncludesOrders = false;
  notificationLastAttemptIncludesMatches = false;
  notificationProductsCache = null;
  notificationProductNotificationsCache = null;
  notificationOrderNotificationsCache = null;
  notificationMatchRowsCache = null;
  notificationMatchRowsStale = true;
  notificationDraftCountCache = null;
  notificationReconnectBatchStartedAt = 0;
  notificationReconnectBatchUntil = 0;
};

const fetchAndNotify = async (refreshProducts = true, refreshOrders = true, refreshMatches = false) => {
  if (!notificationSubscribers.size || notificationSessionInvalidated) return;
  if (notificationRequest) {
    notificationNeedsRefresh = true;
    notificationNeedsProductRefresh ||= refreshProducts;
    notificationNeedsOrderRefresh ||= refreshOrders;
    notificationNeedsMatchRefresh ||= refreshMatches;
    return notificationRequest;
  }

  const shouldRefreshProducts = refreshProducts || notificationProductsCache === null;
  const shouldRefreshOrders = refreshOrders || notificationDraftCountCache === null;
  const shouldRefreshMatches = refreshMatches || notificationMatchRowsStale || notificationMatchRowsCache === null;
  const generation = notificationGeneration;
  const controller = new AbortController();
  const requestStartedAt = Date.now();
  notificationAbortController = controller;
  notificationRequestStartedAt = requestStartedAt;
  notificationLastAttemptStartedAt = requestStartedAt;
  notificationLastAttemptSucceeded = false;
  notificationRequestIncludesProducts = shouldRefreshProducts;
  notificationRequestIncludesOrders = shouldRefreshOrders;
  notificationRequestIncludesMatches = shouldRefreshMatches;
  notificationLastAttemptIncludesProducts = shouldRefreshProducts;
  notificationLastAttemptIncludesOrders = shouldRefreshOrders;
  notificationLastAttemptIncludesMatches = shouldRefreshMatches;
  const isCurrent = () => generation === notificationGeneration &&
    !controller.signal.aborted && notificationSubscribers.size > 0 && !notificationSessionInvalidated;

  notificationRequest = (async () => {
    let succeeded = false;
    let matchRefreshSucceeded = !shouldRefreshMatches;
    try {
      let products = notificationProductsCache;
      let productNotifications = notificationProductNotificationsCache;
      if (shouldRefreshProducts) {
        const { data: pData, error: pError } = await withAbortTimeout(supabase.rpc('notification_product_summaries', {
          p_conditions: getSettings().stockNotificationConditions || ['novo'],
        }), 'alertas:produtos', 15_000, controller.signal);
        if (!isCurrent() || pError || !Array.isArray(pData)) return;

        const fullProducts: Product[] = pData.filter((d: any) => !isIdentifiedTestArtifact(d)).map((d: any) => ({
          id: String(d.id),
          description: d.description,
          stock: Number(d.stock ?? 0),
          minStock: Number(d.min_stock ?? 0),
          unit: d.unit || 'un',
          active: d.active,
          deleted: d.deleted,
          hasVariations: d.has_variations,
          variations: d.variations,
          itemType: d.item_type || 'product',
          unitPrice: Number(d.unit_price ?? 0),
          condition: d.condition || '',
          notificationConfig: d.notification_config,
        }));
        products = fullProducts.map(({ id, description }) => ({ id, description }));
        productNotifications = buildProductNotifications(fullProducts);
      }
      if (!isCurrent() || !products || !productNotifications) return;

      let draftCount = notificationDraftCountCache;
      let orderNotifications = notificationOrderNotificationsCache;
      if (shouldRefreshOrders) {
        try {
          const { data, error } = await withAbortTimeout(
            supabase.rpc('notification_draft_order_count'),
            'alertas:rascunhos', 25_000, controller.signal,
          );
          if (error || !Number.isSafeInteger(data) || data < 0) return;
          draftCount = data;
          orderNotifications = buildOrderNotifications(draftCount);
        } catch { return; }
        if (!isCurrent()) return;
      }
      if (draftCount === null || !orderNotifications) return;

      let matchRows = notificationMatchRowsCache;
      if (shouldRefreshMatches) {
        try {
          const { data, error } = await withAbortTimeout(supabase
            .from('desire_matches')
            .select('id,product_id,created_at,customer_desires(customer_name)')
            .eq('notified', false), 'alertas:interesses', 15_000, controller.signal);
          if (!isCurrent()) return;
          if (!error && Array.isArray(data)) {
            matchRows = data.map((match: any) => {
              const desire = Array.isArray(match.customer_desires)
                ? match.customer_desires[0]
                : match.customer_desires;
              return {
                id: String(match.id),
                productId: match.product_id == null ? null : String(match.product_id),
                createdAt: match.created_at || null,
                hasDesire: Boolean(desire),
                customerName: desire?.customer_name || null,
              };
            });
            notificationMatchRowsCache = matchRows;
            notificationMatchRowsStale = false;
            matchRefreshSucceeded = true;
          } else {
            notificationMatchRowsStale = true;
          }
        } catch (error) {
          notificationMatchRowsStale = true;
          throw error;
        }
      }
      const matchNotifs = buildMatchNotifications(products, matchRows || []);
      if (!isCurrent()) return;

      const allNotifications = [
        ...productNotifications,
        ...orderNotifications,
        ...matchNotifs,
      ];

      // Sort: critical first, then warning, then match/info
      allNotifications.sort((a, b) => {
        const order = { critical: 0, warning: 1, info: 2, match: 2 };
        return (order[a.severity] || 3) - (order[b.severity] || 3);
      });

      notificationProductsCache = products;
      notificationProductNotificationsCache = productNotifications;
      notificationOrderNotificationsCache = orderNotifications;
      notificationDraftCountCache = draftCount;
      notificationSnapshot = allNotifications;
      notificationFetchedAt = Date.now();
      succeeded = true;
    } catch (error) {
      if (isCurrent()) console.warn('[Alertas] Não foi possível atualizar os alertas:', error);
    } finally {
      if (generation === notificationGeneration && notificationAbortController === controller) {
        notificationAbortController = null;
        notificationRequest = null;
        notificationRequestStartedAt = 0;
        notificationLastAttemptSucceeded = succeeded;
        notificationLastAttemptIncludesMatches = succeeded && matchRefreshSucceeded;
        notificationRequestIncludesProducts = false;
        notificationRequestIncludesOrders = false;
        notificationRequestIncludesMatches = false;
        publishNotifications();
        const retryForSubscriber = notificationSubscriberNeedsRetry && !succeeded;
        notificationSubscriberNeedsRetry = false;
        if ((notificationNeedsRefresh || retryForSubscriber) && notificationSubscribers.size) {
          const nextProductRefresh = notificationNeedsProductRefresh || retryForSubscriber;
          const nextOrderRefresh = notificationNeedsOrderRefresh || retryForSubscriber;
          const nextMatchRefresh = notificationNeedsMatchRefresh || retryForSubscriber;
          notificationNeedsRefresh = false;
          notificationNeedsProductRefresh = false;
          notificationNeedsOrderRefresh = false;
          notificationNeedsMatchRefresh = false;
          void fetchAndNotify(nextProductRefresh, nextOrderRefresh, nextMatchRefresh);
        }
      }
    }
  })();
  return notificationRequest;
};

// A closed drawer can reuse a recent snapshot only while its invalidation
// listeners are alive. The first change while idle discards it without a read.
const releaseIfIdle = () => {
  if (notificationSubscribers.size) return false;
  if (idleReleaseTimer !== null) clearTimeout(idleReleaseTimer);
  idleReleaseTimer = null;
  notificationStop?.();
  notificationStop = null;
  hasPendingNotificationChanges = null;
  invalidateNotificationWork();
  notificationSnapshot = [];
  notificationFetchedAt = 0;
  return true;
};

export const subscribeToNotifications = (
  callback: (notifications: AppNotification[]) => void,
  { reuseOnReopen = false }: { reuseOnReopen?: boolean } = {},
) => {
  if (idleReleaseTimer !== null) {
    clearTimeout(idleReleaseTimer);
    idleReleaseTimer = null;
    // Background tabs can defer the expiry timer.
    if (Date.now() - notificationFetchedAt >= SNAPSHOT_FRESH_MS) releaseIfIdle();
  }
  notificationSubscribers.add(callback);
  if (!notificationStop) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let reconnectRefreshScheduled = false;
    let scheduledProductRefresh = false;
    let scheduledOrderRefresh = false;
    let scheduledMatchRefresh = false;
    let pendingBackgroundProductRefresh = false;
    let pendingBackgroundOrderRefresh = false;
    let pendingBackgroundMatchRefresh = false;
    let hasUndeliveredOrderChange = false;
    let channelReady = false;
    const isTabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const runRefresh = (forceFull = false) => {
      timer = undefined;
      reconnectRefreshScheduled = false;
      if (stopped || releaseIfIdle() || notificationSessionInvalidated) return;
      const refreshProducts = forceFull || scheduledProductRefresh;
      const refreshOrders = forceFull || scheduledOrderRefresh;
      const refreshMatches = forceFull || scheduledMatchRefresh;
      scheduledProductRefresh = false;
      scheduledOrderRefresh = false;
      scheduledMatchRefresh = false;
      if (isTabHidden()) {
        pendingBackgroundProductRefresh ||= refreshProducts;
        pendingBackgroundOrderRefresh ||= refreshOrders;
        pendingBackgroundMatchRefresh ||= refreshMatches;
        return;
      }
      if (notificationRequest) {
        notificationNeedsRefresh = true;
        notificationNeedsProductRefresh ||= refreshProducts;
        notificationNeedsOrderRefresh ||= refreshOrders;
        notificationNeedsMatchRefresh ||= refreshMatches;
      } else void fetchAndNotify(refreshProducts, refreshOrders, refreshMatches);
    };

    const refresh = (refreshProducts = true, refreshOrders = true, refreshMatches = false) => {
      if (stopped || releaseIfIdle() || notificationSessionInvalidated) return;
      if (isTabHidden()) {
        pendingBackgroundProductRefresh ||= refreshProducts;
        pendingBackgroundOrderRefresh ||= refreshOrders;
        pendingBackgroundMatchRefresh ||= refreshMatches;
        if (timer) {
          clearTimeout(timer);
          timer = undefined;
        }
        return;
      }
      scheduledProductRefresh ||= refreshProducts;
      scheduledOrderRefresh ||= refreshOrders;
      scheduledMatchRefresh ||= refreshMatches;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => runRefresh(), 750);
    };

    const refreshAfterReconnect = (delayMs = 750) => {
      if (stopped || releaseIfIdle() || notificationSessionInvalidated) return;
      const now = Date.now();
      if (notificationReconnectBatchUntil <= now) {
        notificationReconnectBatchStartedAt = now;
        notificationReconnectBatchUntil = now + RECONNECT_BATCH_WINDOW_MS;
      }

      const batchStartedAt = notificationReconnectBatchStartedAt;
      const requestAlreadyCoversReconnect = notificationRequest !== null &&
        notificationRequestIncludesProducts && notificationRequestIncludesOrders && notificationRequestIncludesMatches &&
        notificationRequestStartedAt >= batchStartedAt;
      const successfulAttemptAlreadyCoversReconnect = notificationLastAttemptSucceeded &&
        notificationLastAttemptIncludesProducts && notificationLastAttemptIncludesOrders && notificationLastAttemptIncludesMatches &&
        notificationLastAttemptStartedAt >= batchStartedAt;
      if (requestAlreadyCoversReconnect || successfulAttemptAlreadyCoversReconnect) return;
      if (isTabHidden()) {
        pendingBackgroundProductRefresh = true;
        pendingBackgroundOrderRefresh = true;
        pendingBackgroundMatchRefresh = true;
        return;
      }
      if (reconnectRefreshScheduled) return;
      reconnectRefreshScheduled = true;
      if (timer) {
        scheduledProductRefresh = true;
        scheduledOrderRefresh = true;
        scheduledMatchRefresh = true;
        return;
      }
      timer = setTimeout(() => runRefresh(true), delayMs);
    };

    const focus = () => {
      if (stopped || notificationSessionInvalidated) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const hasPendingBackground =
        pendingBackgroundProductRefresh ||
        pendingBackgroundOrderRefresh ||
        pendingBackgroundMatchRefresh;
      if (hasPendingBackground) {
        const refreshProducts = pendingBackgroundProductRefresh;
        const refreshOrders = pendingBackgroundOrderRefresh;
        const refreshMatches = pendingBackgroundMatchRefresh;
        pendingBackgroundProductRefresh = false;
        pendingBackgroundOrderRefresh = false;
        pendingBackgroundMatchRefresh = false;
        refresh(refreshProducts, refreshOrders, refreshMatches);
        return;
      }
      if (!notificationFetchedAt || Date.now() - notificationFetchedAt >= FOCUS_REFRESH_COOLDOWN_MS) {
        refresh(true, true, true);
      }
    };
    let hasSubscribedOnce = false;
    let hadIssueBeforeFirstSubscription = false;
    // A quick remount can overlap the previous channel's asynchronous removal.
    const channel = supabase.channel(`notification-snapshot-updates-${notificationGeneration}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => refresh(true, false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variations' }, () => refresh(true, false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'desire_matches' }, () => refresh(false, false, true))
      .subscribe((status) => {
        if (stopped) return;
        if (status === 'SUBSCRIBED') {
          channelReady = true;
          if (!hasSubscribedOnce) {
            hasSubscribedOnce = true;
            if (hadIssueBeforeFirstSubscription) refreshAfterReconnect(3_250);
            return;
          }
          refreshAfterReconnect(3_250);
          return;
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          channelReady = false;
          if (releaseIfIdle()) return;
          hadIssueBeforeFirstSubscription = true;
        }
      });
    let conditionKey = JSON.stringify(getSettings().stockNotificationConditions || ['novo']);
    const stopSettings = subscribeToSettings((settings) => {
      const key = JSON.stringify(settings.stockNotificationConditions || ['novo']);
      if (key !== conditionKey) { conditionKey = key; refresh(true, false); }
    });
    const stopOrders = subscribeToOrderChanges((event) => {
      hasUndeliveredOrderChange = false;
      if (event?.reason === 'reconnected') refreshAfterReconnect();
      else refresh(false, true);
    });
    // The shared order service batches reads for three seconds. Observe its
    // immediate signals too, so an idle drawer never reuses a stale snapshot
    // while that batch is still waiting.
    const stopOrderSignals = subscribeToOrderSignals((signal) => {
      if (stopped || signal === 'subscribed') return;
      if (releaseIfIdle()) return;
      hasUndeliveredOrderChange = true;
    });
    const auth = supabase.auth.onAuthStateChange((event, session) => {
      if (stopped) return;
      // A new session can start while the drawer has no subscribers.
      if (event === 'INITIAL_SESSION' && session?.user && notificationSessionInvalidated) {
        notificationSessionInvalidated = false;
        refresh(true, true, true);
        return;
      }
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
        notificationSessionInvalidated = event === 'SIGNED_OUT';
        if (releaseIfIdle()) return;
        if (timer) clearTimeout(timer);
        timer = undefined;
        reconnectRefreshScheduled = false;
        scheduledProductRefresh = false;
        scheduledOrderRefresh = false;
        scheduledMatchRefresh = false;
        pendingBackgroundProductRefresh = false;
        pendingBackgroundOrderRefresh = false;
        pendingBackgroundMatchRefresh = false;
        invalidateNotificationWork();
        notificationSnapshot = []; notificationFetchedAt = 0;
        publishNotifications(); if (event === 'SIGNED_IN') refresh(true, true, true);
      }
    });
    document.addEventListener('visibilitychange', focus);
    window.addEventListener('focus', focus);
    hasPendingNotificationChanges = () =>
      !channelReady || hasUndeliveredOrderChange || Boolean(timer) || reconnectRefreshScheduled ||
      scheduledProductRefresh || scheduledOrderRefresh || scheduledMatchRefresh ||
      pendingBackgroundProductRefresh || pendingBackgroundOrderRefresh || pendingBackgroundMatchRefresh;
    notificationStop = () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = undefined;
      reconnectRefreshScheduled = false;
      scheduledProductRefresh = false;
      scheduledOrderRefresh = false;
      scheduledMatchRefresh = false;
      pendingBackgroundProductRefresh = false;
      pendingBackgroundOrderRefresh = false;
      pendingBackgroundMatchRefresh = false;
      stopSettings(); stopOrders(); stopOrderSignals(); auth.data.subscription.unsubscribe(); void supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', focus);
      window.removeEventListener('focus', focus);
    };
  }
  if (notificationFetchedAt) publishNotifications();
  if (!notificationFetchedAt || Date.now() - notificationFetchedAt >= SNAPSHOT_FRESH_MS) {
    if (notificationRequest && notificationRequestIncludesProducts && notificationRequestIncludesOrders) {
      // Share a full read already in flight; retry it if it fails.
      notificationSubscriberNeedsRetry = true;
    } else {
      void fetchAndNotify(true, true, true);
    }
  }
  return () => {
    if (!notificationSubscribers.delete(callback) || notificationSubscribers.size) return;
    const age = Date.now() - notificationFetchedAt;
    if (reuseOnReopen && notificationLastAttemptSucceeded && !notificationMatchRowsStale &&
        hasPendingNotificationChanges && !hasPendingNotificationChanges() &&
        !notificationRequest && age >= 0 && age < SNAPSHOT_FRESH_MS) {
      idleReleaseTimer = setTimeout(releaseIfIdle, SNAPSHOT_FRESH_MS - age);
      return;
    }
    releaseIfIdle();
  };
};
