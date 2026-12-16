import { AppState, type AppStateStatus } from 'react-native';
import { supabase } from '../supabaseClient';
import type { OrderScheduleScope } from '../../../../shared-utils/orderScheduleServerQuery';
import { createOrderRealtimeVisibility } from '../../../../shared-utils/core/orderRealtimeVisibility';

type ChangeHandler = () => void;
type ChangeSource = 'orders' | 'settings';
type LogisticsChannel = ReturnType<typeof supabase.channel>;

// O SDK móvel repassa o filtro inteiro ao Realtime. A agenda usa apenas o sinal.
const orderChanges = { event: '*' as const, schema: 'public', table: 'orders', select: ['id'] };

// Os demais escopos não usam as opções de manuseio para selecionar pedidos no RPC.
const scopesUsingHandlingOptions = new Set<OrderScheduleScope>(['assembly_web', 'assembly_mobile', 'erp_schedule']);
const subscribers = new Set<{ onChange: ChangeHandler; scope: OrderScheduleScope }>();
let channel: LogisticsChannel | null = null;
let channelRemoval: Promise<unknown> | null = null;
let channelVersion = 0;
let ordersChanged = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let appStateListener: ReturnType<typeof AppState.addEventListener> | undefined;

const requestRefresh = (source: ChangeSource) => {
  if (source === 'settings' && ![...subscribers].some(({ scope }) => scopesUsingHandlingOptions.has(scope))) {
    return;
  }
  if (source === 'orders') ordersChanged = true;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined;
    const refreshAll = ordersChanged;
    ordersChanged = false;
    const callbacks = new Set<ChangeHandler>();
    for (const { onChange, scope } of subscribers) {
      if (refreshAll || scopesUsingHandlingOptions.has(scope)) callbacks.add(onChange);
    }
    callbacks.forEach((onChange) => onChange());
  }, 3000);
};

const visibility = createOrderRealtimeVisibility(
  () => detachChannel(),
  () => startChannel(),
  () => requestRefresh('orders'),
);
const handleAppState = (state: AppStateStatus) => {
  visibility.setBackground(state === 'background' || state === 'inactive');
};

const startChannel = () => {
  if (channel || channelRemoval || visibility.isPaused() || subscribers.size === 0) return;
  const version = ++channelVersion;
  let hasSubscribed = false;
  let hadConnectionIssue = false;
  const handleChange = (source: ChangeSource) => {
    if (channelVersion === version) requestRefresh(source);
  };
  channel = supabase
    .channel('mobile-logistics-sync')
    .on('postgres_changes', orderChanges, () => handleChange('orders'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => handleChange('settings'))
    .subscribe((status) => {
      if (version !== channelVersion) return;
      if (status === 'SUBSCRIBED') {
        if (visibility.confirmSubscription() || hasSubscribed || hadConnectionIssue) requestRefresh('orders');
        hasSubscribed = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        hadConnectionIssue = true;
      }
    });
};

const detachChannel = () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = undefined;
  ordersChanged = false;
  if (!channel) return;
  channelVersion += 1;

  const channelToRemove = channel;
  channel = null;
  channelRemoval = supabase.removeChannel(channelToRemove);
  const finishRemoval = () => {
    channelRemoval = null;
    startChannel();
  };
  void channelRemoval.then(finishRemoval, finishRemoval);
};

/** Compartilha um único canal e distribui mudanças aos consumidores ativos. */
export const subscribeToLogisticsChanges = (onChange: ChangeHandler, scope: OrderScheduleScope) => {
  const subscriber = { onChange, scope };
  subscribers.add(subscriber);
  if (!appStateListener) {
    appStateListener = AppState.addEventListener('change', handleAppState);
    if (AppState.currentState) handleAppState(AppState.currentState);
  }
  startChannel();

  return () => {
    if (!subscribers.delete(subscriber) || subscribers.size > 0) return;
    appStateListener?.remove();
    appStateListener = undefined;
    visibility.reset();
    detachChannel();
  };
};
