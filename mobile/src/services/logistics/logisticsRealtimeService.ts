import { AppState, type AppStateStatus } from 'react-native';
import { supabase } from '../supabaseClient';
import type { OrderScheduleScope } from '../../../../shared-utils/orderScheduleServerQuery';
import { createOrderRealtimeVisibility } from '../../../../shared-utils/core/orderRealtimeVisibility';
import {
  OPERATIONAL_REFRESH_EVENT,
  OPERATIONAL_REFRESH_TOPICS,
} from '../../../../shared-utils/realtime/operationalRefreshTopics';

type ChangeHandler = () => void;
type LogisticsChannel = ReturnType<typeof supabase.channel>;

const subscribers = new Set<{ onChange: ChangeHandler; scope: OrderScheduleScope }>();
let channel: LogisticsChannel | null = null;
let channelRemoval: Promise<unknown> | null = null;
let channelVersion = 0;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let appStateListener: ReturnType<typeof AppState.addEventListener> | undefined;

const requestRefresh = () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined;
    const callbacks = new Set<ChangeHandler>();
    for (const { onChange } of subscribers) {
      callbacks.add(onChange);
    }
    callbacks.forEach((onChange) => onChange());
  }, 3000);
};

const visibility = createOrderRealtimeVisibility(
  () => detachChannel(),
  () => startChannel(),
  () => requestRefresh(),
);
const handleAppState = (state: AppStateStatus) => {
  visibility.setBackground(state === 'background' || state === 'inactive');
};

const startChannel = () => {
  if (channel || channelRemoval || visibility.isPaused() || subscribers.size === 0) return;
  const version = ++channelVersion;
  let hasSubscribed = false;
  let hadConnectionIssue = false;
  channel = supabase
    .channel(OPERATIONAL_REFRESH_TOPICS.ORDERS, { config: { private: true } })
    .on('broadcast', { event: OPERATIONAL_REFRESH_EVENT }, () => {
      if (channelVersion === version) requestRefresh();
    })
    .subscribe((status) => {
      if (version !== channelVersion) return;
      if (status === 'SUBSCRIBED') {
        if (visibility.confirmSubscription() || hasSubscribed || hadConnectionIssue) requestRefresh();
        hasSubscribed = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        hadConnectionIssue = true;
      }
    });
};

const detachChannel = () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = undefined;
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
