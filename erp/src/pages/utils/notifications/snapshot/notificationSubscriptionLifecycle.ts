import { supabase } from '@/pages/utils/supabaseConfig';
import { getSettings, subscribeToSettings } from '../../settingsService';
import {
  subscribeToOrderChanges,
  subscribeToOrderSignals,
} from '../../orderSyncQueries/sharedOrdersRealtime';
import {
  fetchAndNotify,
  invalidateNotificationWork,
  notificationStore,
  publishNotifications,
  releaseIfIdle,
} from './notificationSnapshotFetcher';
import {
  OPERATIONAL_REFRESH_EVENT,
  OPERATIONAL_REFRESH_TOPICS,
} from '../../../../../../shared-utils/realtime/operationalRefreshTopics';
import {
  NOTIFICATION_FOCUS_REFRESH_COOLDOWN_MS,
  NOTIFICATION_FOCUS_REFRESH_HEALTHY_COOLDOWN_MS,
  NOTIFICATION_RECONNECT_BATCH_WINDOW_MS,
} from './notificationTypes';

/** Starts shared realtime, settings, order-signal, auth, and focus listeners while subscribers exist. */
export const startNotificationListeners = () => {
  const s = notificationStore;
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

  const clearScheduledFlags = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    reconnectRefreshScheduled = false;
    scheduledProductRefresh = false;
    scheduledOrderRefresh = false;
    scheduledMatchRefresh = false;
    pendingBackgroundProductRefresh = false;
    pendingBackgroundOrderRefresh = false;
    pendingBackgroundMatchRefresh = false;
  };

  const runRefresh = (forceFull = false) => {
    timer = undefined;
    reconnectRefreshScheduled = false;
    if (stopped || releaseIfIdle() || s.sessionInvalidated) return;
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
    if (s.request) {
      s.needsRefresh = true;
      s.needsProductRefresh ||= refreshProducts;
      s.needsOrderRefresh ||= refreshOrders;
      s.needsMatchRefresh ||= refreshMatches;
    } else {
      void fetchAndNotify(refreshProducts, refreshOrders, refreshMatches);
    }
  };

  const refresh = (refreshProducts = true, refreshOrders = true, refreshMatches = false) => {
    if (stopped || releaseIfIdle() || s.sessionInvalidated) return;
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

  const startReconnectBatch = () => {
    const now = Date.now();
    if (s.reconnectBatchUntil <= now) {
      s.reconnectBatchStartedAt = now;
      s.reconnectBatchUntil = now + NOTIFICATION_RECONNECT_BATCH_WINDOW_MS;
    }
  };

  const refreshAfterReconnect = (delayMs = 750) => {
    if (stopped || releaseIfIdle() || s.sessionInvalidated) return;
    startReconnectBatch();
    const batchStartedAt = s.reconnectBatchStartedAt;
    const requestAlreadyCoversReconnect =
      s.request !== null &&
      s.requestIncludesProducts &&
      s.requestIncludesOrders &&
      s.requestIncludesMatches &&
      s.requestStartedAt >= batchStartedAt;
    const successfulAttemptAlreadyCoversReconnect =
      s.lastAttemptSucceeded &&
      s.lastAttemptIncludesProducts &&
      s.lastAttemptIncludesOrders &&
      s.lastAttemptIncludesMatches &&
      s.lastAttemptStartedAt >= batchStartedAt;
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
    if (stopped || s.sessionInvalidated) return;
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
    const focusCooldownMs =
      channelReady && !hasUndeliveredOrderChange
        ? NOTIFICATION_FOCUS_REFRESH_HEALTHY_COOLDOWN_MS
        : NOTIFICATION_FOCUS_REFRESH_COOLDOWN_MS;
    if (!s.fetchedAt || Date.now() - s.fetchedAt >= focusCooldownMs) {
      refresh(true, true, true);
    }
  };

  let hasSubscribedOnce = false;
  let hadIssueBeforeFirstSubscription = false;
  let stockChannelReady = false;
  let matchChannelReady = false;

  const updateChannelReady = (status: string, which: 'stock' | 'match') => {
    if (stopped) return;
    const isSubscribed = status === 'SUBSCRIBED';
    if (which === 'stock') stockChannelReady = isSubscribed;
    else matchChannelReady = isSubscribed;

    if (isSubscribed) {
      channelReady = stockChannelReady && matchChannelReady;
      if (!channelReady) return;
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
  };

  const stockChannel = supabase
    .channel(OPERATIONAL_REFRESH_TOPICS.STOCK, { config: { private: true } })
    .on('broadcast', { event: OPERATIONAL_REFRESH_EVENT }, () => refresh(true, false))
    .subscribe((status) => updateChannelReady(status, 'stock'));

  const matchChannel = supabase
    .channel(OPERATIONAL_REFRESH_TOPICS.DESIRE_MATCHES, { config: { private: true } })
    .on('broadcast', { event: OPERATIONAL_REFRESH_EVENT }, () => refresh(false, false, true))
    .subscribe((status) => updateChannelReady(status, 'match'));

  let conditionKey = JSON.stringify(getSettings().stockNotificationConditions || ['novo']);
  const stopSettings = subscribeToSettings((settings) => {
    const key = JSON.stringify(settings.stockNotificationConditions || ['novo']);
    if (key !== conditionKey) {
      conditionKey = key;
      refresh(true, false);
    }
  });
  const stopOrders = subscribeToOrderChanges((event) => {
    hasUndeliveredOrderChange = false;
    if (event?.reason === 'reconnected') refreshAfterReconnect();
    else refresh(false, true);
  });
  const stopOrderSignals = subscribeToOrderSignals((signal) => {
    if (stopped || signal === 'subscribed') return;
    if (releaseIfIdle()) return;
    hasUndeliveredOrderChange = true;
    // A leitura de foco iniciada após a confirmação já cobre a reconexão.
    // Um pedido alterado durante os 3 s de agrupamento exige dados mais novos.
    if (signal === 'reconnected') startReconnectBatch();
    if (signal === 'change' && s.reconnectBatchUntil > Date.now()) {
      s.reconnectBatchStartedAt = Date.now();
    }
  });
  const auth = supabase.auth.onAuthStateChange((event, session) => {
    if (stopped) return;
    if (event === 'INITIAL_SESSION' && session?.user && s.sessionInvalidated) {
      s.sessionInvalidated = false;
      refresh(true, true, true);
      return;
    }
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
      s.sessionInvalidated = event === 'SIGNED_OUT';
      if (releaseIfIdle()) return;
      clearScheduledFlags();
      invalidateNotificationWork();
      s.snapshot = [];
      s.fetchedAt = 0;
      publishNotifications();
      if (event === 'SIGNED_IN') refresh(true, true, true);
    }
  });

  document.addEventListener('visibilitychange', focus);
  window.addEventListener('focus', focus);

  s.hasPendingChanges = () =>
    !channelReady ||
    hasUndeliveredOrderChange ||
    Boolean(timer) ||
    reconnectRefreshScheduled ||
    scheduledProductRefresh ||
    scheduledOrderRefresh ||
    scheduledMatchRefresh ||
    pendingBackgroundProductRefresh ||
    pendingBackgroundOrderRefresh ||
    pendingBackgroundMatchRefresh;

  s.stop = () => {
    stopped = true;
    clearScheduledFlags();
    stopSettings();
    stopOrders();
    stopOrderSignals();
    auth.data.subscription.unsubscribe();
    void supabase.removeChannel(stockChannel);
    void supabase.removeChannel(matchChannel);
    document.removeEventListener('visibilitychange', focus);
    window.removeEventListener('focus', focus);
  };
};
