import { supabase } from '../supabaseClient';
import type { OrderScheduleScope } from '../../../../shared-utils/orderScheduleServerQuery';

type ChangeHandler = () => void;
type ChangeSource = 'orders' | 'settings';
type LogisticsChannel = ReturnType<typeof supabase.channel>;

// Os demais escopos não usam as opções de manuseio para selecionar pedidos no RPC.
const scopesUsingHandlingOptions = new Set<OrderScheduleScope>(['assembly_web', 'assembly_mobile', 'erp_schedule']);
const subscribers = new Set<{ onChange: ChangeHandler; scope: OrderScheduleScope }>();
let channel: LogisticsChannel | null = null;
let channelRemoval: Promise<unknown> | null = null;
let channelVersion = 0;
let ordersChanged = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;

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

const startChannel = () => {
  if (channel || channelRemoval || subscribers.size === 0) return;
  const version = ++channelVersion;
  let hasSubscribed = false;
  let hadConnectionIssue = false;
  const handleChange = (source: ChangeSource) => {
    if (channelVersion === version) requestRefresh(source);
  };
  channel = supabase
    .channel('mobile-logistics-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => handleChange('orders'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => handleChange('settings'))
    .subscribe((status) => {
      if (version !== channelVersion) return;
      if (status === 'SUBSCRIBED') {
        if (hasSubscribed || hadConnectionIssue) requestRefresh('orders');
        hasSubscribed = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        hadConnectionIssue = true;
      }
    });
};

/** Compartilha um único canal e distribui mudanças aos consumidores ativos. */
export const subscribeToLogisticsChanges = (onChange: ChangeHandler, scope: OrderScheduleScope) => {
  const subscriber = { onChange, scope };
  subscribers.add(subscriber);
  startChannel();

  return () => {
    if (!subscribers.delete(subscriber) || subscribers.size > 0 || !channel) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = undefined;
    ordersChanged = false;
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
};
