import Order from '../../types/order.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { capitalizeOrder } from '../shared/formatters';
import { mapOrderFromDatabase } from '../orderMapper';
import { TABLE_NAME, ORDER_LIST_COLUMNS, recordOrdersReadMetric } from './orderSyncConstants';
import { OrdersChangeEvent, OrdersSubscriber, OrdersChangeSubscriber } from './orderSyncTypes';
import { isValidOrderRow, enrichOrdersWithPeopleOrigins } from './orderPeopleEnrichment';
import { createOrderRealtimeVisibility } from '../../../../../shared-utils/core/orderRealtimeVisibility';
import {
  OPERATIONAL_REFRESH_EVENT,
  OPERATIONAL_REFRESH_TOPICS,
} from '../../../../../shared-utils/realtime/operationalRefreshTopics';

// Uma única consulta e um único canal são compartilhados pelos módulos que
// precisam dos pedidos. Antes, cada tela abria sua própria assinatura e fazia
// uma leitura completa de até 300 pedidos para o mesmo evento do Realtime.
const ordersSubscribers = new Set<OrdersSubscriber>();
const orderChangeSubscribers = new Set<OrdersChangeSubscriber>();
type OrdersRealtimeSignal = 'change' | 'subscribed' | 'reconnected' | 'disconnected';
const orderSignalSubscribers = new Set<(signal: OrdersRealtimeSignal) => void>();
let sharedOrdersChannel: ReturnType<typeof supabase.channel> | null = null;
let sharedOrdersChannelRemoval: Promise<unknown> | null = null;
let sharedOrdersChannelVersion = 0;
let sharedOrdersChannelReady = false;
let sharedOrdersSnapshot: Order[] | null = null;
let sharedOrdersRequest: Promise<void> | null = null;
let sharedOrdersRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let sharedOrdersReconnectPending = false;
let pendingHiddenRefresh = false;
let pendingHiddenSignal: 'change' | 'reconnected' | null = null;
let visibilityListenerAttached = false;

const isTabHidden = () =>
  typeof document !== 'undefined' && document.visibilityState === 'hidden';

const emitOrderSignal = (signal: OrdersRealtimeSignal) => {
  if ((signal === 'change' || signal === 'reconnected') && isTabHidden()) {
    pendingHiddenSignal = signal === 'reconnected' || pendingHiddenSignal === 'reconnected'
      ? 'reconnected'
      : 'change';
    return;
  }
  orderSignalSubscribers.forEach((callback) => callback(signal));
};

const notifyOrdersSubscribers = () => {
  if (!sharedOrdersSnapshot) return;
  ordersSubscribers.forEach((callback) => callback(sharedOrdersSnapshot!));
};

const fetchSharedOrders = async () => {
  if (sharedOrdersRequest || ordersSubscribers.size === 0) return sharedOrdersRequest;

  sharedOrdersRequest = (async () => {
    const startedAt = performance.now();
    try {
      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select(ORDER_LIST_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) {
        console.error('[OrdersSync] Fetch error:', error);
        return;
      }

      const rows = Array.isArray(data) ? data : [];
      recordOrdersReadMetric(rows, startedAt);
      const mappedOrders = rows.filter(isValidOrderRow).map((row: any) => {
        try {
          return mapOrderFromDatabase(row);
        } catch {
          return capitalizeOrder({ ...(row.order_data || {}), id: String(row.id) } as Order);
        }
      });

      sharedOrdersSnapshot = await enrichOrdersWithPeopleOrigins(mappedOrders);
      notifyOrdersSubscribers();
    } catch (error) {
      console.error('[OrdersSync] Exception fetching orders:', error);
    } finally {
      sharedOrdersRequest = null;
    }
  })();

  return sharedOrdersRequest;
};

const scheduleSharedOrdersRefresh = (reconnected = false) => {
  if (ordersSubscribers.size === 0 && orderChangeSubscribers.size === 0) return;
  if (reconnected) sharedOrdersReconnectPending = true;
  if (isTabHidden()) {
    pendingHiddenRefresh = true;
    if (sharedOrdersRefreshTimer) {
      clearTimeout(sharedOrdersRefreshTimer);
      sharedOrdersRefreshTimer = null;
    }
    return;
  }
  if (sharedOrdersRefreshTimer) return;
  sharedOrdersRefreshTimer = setTimeout(() => {
    sharedOrdersRefreshTimer = null;
    if (isTabHidden()) {
      pendingHiddenRefresh = true;
      return;
    }
    const event: OrdersChangeEvent = {
      reason: sharedOrdersReconnectPending ? 'reconnected' : 'change',
    };
    sharedOrdersReconnectPending = false;
    orderChangeSubscribers.forEach((callback) => callback(event));
    if (ordersSubscribers.size > 0) void fetchSharedOrders();
  }, 3000);
};

const visibility = createOrderRealtimeVisibility(
  () => {
    // A retomada inclui todas as mudanças acumuladas durante a pausa.
    pendingHiddenSignal = null;
    pendingHiddenRefresh = false;
    detachSharedOrdersChannel();
    emitOrderSignal('disconnected');
  },
  () => ensureSharedOrdersChannel(),
  () => {
    scheduleSharedOrdersRefresh(true);
    emitOrderSignal('change');
  },
);

const handleOrdersVisibilityChange = () => {
  if (!hasSubscribers()) return;
  visibility.setBackground(isTabHidden());
  if (isTabHidden()) return;
  if (pendingHiddenSignal) {
    const signal = pendingHiddenSignal;
    pendingHiddenSignal = null;
    orderSignalSubscribers.forEach((callback) => callback(signal));
  }
  if (pendingHiddenRefresh) {
    const reconnected = sharedOrdersReconnectPending;
    pendingHiddenRefresh = false;
    scheduleSharedOrdersRefresh(reconnected);
  }
};

const ensureVisibilityListener = () => {
  if (visibilityListenerAttached || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', handleOrdersVisibilityChange);
  visibilityListenerAttached = true;
  visibility.setBackground(isTabHidden());
};

const removeVisibilityListener = () => {
  if (!visibilityListenerAttached || typeof document === 'undefined') return;
  document.removeEventListener('visibilitychange', handleOrdersVisibilityChange);
  visibilityListenerAttached = false;
};

const hasSubscribers = () =>
  ordersSubscribers.size > 0 || orderChangeSubscribers.size > 0 || orderSignalSubscribers.size > 0;

const ensureSharedOrdersChannel = () => {
  if (sharedOrdersChannel || sharedOrdersChannelRemoval || visibility.isPaused() || !hasSubscribers()) return;
  ensureVisibilityListener();
  const version = ++sharedOrdersChannelVersion;
  let hasSubscribedOnce = false;
  let hadIssueBeforeFirstSubscription = false;
  sharedOrdersChannel = supabase
    .channel(OPERATIONAL_REFRESH_TOPICS.ORDERS, { config: { private: true } })
    // Todos os leitores usam o sinal de Broadcast e consultam seu próprio recorte.
    .on('broadcast', { event: OPERATIONAL_REFRESH_EVENT }, () => {
      if (version !== sharedOrdersChannelVersion) return;
      scheduleSharedOrdersRefresh();
      emitOrderSignal('change');
    })
    .subscribe((status) => {
      if (version !== sharedOrdersChannelVersion) return;
      if (status === 'SUBSCRIBED') {
        const reconnected = visibility.confirmSubscription() || hasSubscribedOnce || hadIssueBeforeFirstSubscription;
        hasSubscribedOnce = true;
        sharedOrdersChannelReady = true;
        if (reconnected) scheduleSharedOrdersRefresh(true);
        emitOrderSignal(reconnected ? 'reconnected' : 'subscribed');
        return;
      }

      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        sharedOrdersChannelReady = false;
        hadIssueBeforeFirstSubscription = true;
        emitOrderSignal('disconnected');
      }
    });
};

const detachSharedOrdersChannel = () => {
  if (sharedOrdersChannel) {
    const channel = sharedOrdersChannel;
    sharedOrdersChannel = null;
    sharedOrdersChannelReady = false;
    sharedOrdersChannelVersion += 1;
    // Supabase reuses channels with the same topic until the previous one leaves.
    sharedOrdersChannelRemoval = supabase.removeChannel(channel);
    const finishRemoval = () => {
      sharedOrdersChannelRemoval = null;
      ensureSharedOrdersChannel();
    };
    void sharedOrdersChannelRemoval.then(finishRemoval, finishRemoval);
  }
};

const releaseSharedOrdersChannelIfUnused = () => {
  if (hasSubscribers()) return;
  if (sharedOrdersRefreshTimer) {
    clearTimeout(sharedOrdersRefreshTimer);
    sharedOrdersRefreshTimer = null;
  }
  sharedOrdersReconnectPending = false;
  pendingHiddenRefresh = false;
  pendingHiddenSignal = null;
  removeVisibilityListener();
  visibility.reset();
  detachSharedOrdersChannel();
  sharedOrdersSnapshot = null;
};

export const subscribeToOrders = (callback: OrdersSubscriber) => {
  ordersSubscribers.add(callback);
  ensureSharedOrdersChannel();

  if (sharedOrdersSnapshot) {
    callback(sharedOrdersSnapshot);
  } else {
    void fetchSharedOrders();
  }

  return () => {
    ordersSubscribers.delete(callback);
    releaseSharedOrdersChannelIfUnused();
  };
};

// Para telas que já possuem sua própria consulta paginada, o Realtime deve
// apenas sinalizar uma mudança. Isso evita baixar a lista completa sem usar os
// dados recebidos.
export const subscribeToOrderChanges = (callback: OrdersChangeSubscriber) => {
  orderChangeSubscribers.add(callback);
  ensureSharedOrdersChannel();

  return () => {
    orderChangeSubscribers.delete(callback);
    releaseSharedOrdersChannelIfUnused();
  };
};

/** Para leitores que agrupam eventos e controlam a primeira leitura. */
export const subscribeToOrderSignals = (callback: (signal: OrdersRealtimeSignal) => void) => {
  orderSignalSubscribers.add(callback);
  if (sharedOrdersChannelReady) callback('subscribed');
  ensureSharedOrdersChannel();

  return () => {
    orderSignalSubscribers.delete(callback);
    releaseSharedOrdersChannelIfUnused();
  };
};
