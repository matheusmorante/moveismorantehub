import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Order from '@/pages/types/order.type';
import {
  fetchScheduledAndDraftOrders,
  subscribeToOrderChanges,
} from '@/pages/utils/orderHistoryService';
import { getSettings, subscribeToSettings } from '@/pages/utils/settingsService';
import {
  processDeliveryScheduleOrders,
  type OrderTypeFilter,
} from '@/pages/App/DeliverySchedule/schedule/deliveryScheduleOrderGrouping';

const DEFAULT_SCHEDULE_TYPES: OrderTypeFilter[] = ['delivery', 'pickup', 'assistance'];
const CACHE_TTL_MS = 60_000;
const REALTIME_RELOAD_DEBOUNCE_MS = 400;

interface CacheEntry {
  orders: Order[];
  fetchedAt: number;
}

const ordersCacheByRange = new Map<string, CacheEntry>();
const inFlightByRange = new Map<string, Promise<Order[]>>();
let cacheEpoch = 0;

/** Formata a contagem diária de operações no singular ou plural. */
export const formatOperationsCountLabel = (count: number): string =>
  `${count} ${count === 1 ? 'operação' : 'operações'}`;

/** Limpa o cache em memória de operações por dia (útil em testes ou invalidação manual). */
export const clearScheduledDayOperationsCache = () => {
  cacheEpoch += 1;
  ordersCacheByRange.clear();
  inFlightByRange.clear();
};

const getFreshCacheEntry = (rangeKey: string): CacheEntry | undefined => {
  const entry = ordersCacheByRange.get(rangeKey);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) return undefined;
  return entry;
};

const loadOrdersForRange = (
  startDate: string,
  endDate: string,
  rangeKey: string,
  forceRefresh = false,
): Promise<Order[]> => {
  if (!forceRefresh) {
    const cached = getFreshCacheEntry(rangeKey);
    if (cached) return Promise.resolve(cached.orders);

    const existing = inFlightByRange.get(rangeKey);
    if (existing) return existing;
  }

  const requestEpoch = cacheEpoch;
  const request = fetchScheduledAndDraftOrders({
    filters: {
      startDate,
      endDate,
      types: DEFAULT_SCHEDULE_TYPES,
    },
    throwOnError: true,
  })
    .then((orders) => {
      if (requestEpoch === cacheEpoch) {
        ordersCacheByRange.set(rangeKey, { orders, fetchedAt: Date.now() });
      }
      return orders;
    })
    .finally(() => {
      if (inFlightByRange.get(rangeKey) === request) {
        inFlightByRange.delete(rangeKey);
      }
    });

  inFlightByRange.set(rangeKey, request);
  return request;
};

export interface ScheduledDayOperationsState {
  operationsByDate: Record<string, Order[]>;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string;
  reload: () => void;
}

/**
 * Busca em uma única consulta as operações agendadas (entregas, retiradas e assistências)
 * para a janela visível dos cards de data, reaproveitando as regras oficiais da Agenda.
 */
export function useScheduledDayOperations(
  startDate: string,
  endDate: string,
  enabled = true,
): ScheduledDayOperationsState {
  const rangeKey = startDate && endDate ? `${startDate}..${endDate}` : '';
  const [settings, setSettings] = useState(getSettings);
  const [rawOrders, setRawOrders] = useState<Order[]>(() => {
    if (!enabled || !rangeKey) return [];
    return getFreshCacheEntry(rangeKey)?.orders ?? [];
  });
  const [loadedRangeKey, setLoadedRangeKey] = useState<string>(() => {
    if (!enabled || !rangeKey) return '';
    return getFreshCacheEntry(rangeKey) ? rangeKey : '';
  });
  const loadedRangeKeyRef = useRef<string>(loadedRangeKey);
  loadedRangeKeyRef.current = loadedRangeKey;
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  useEffect(() => {
    return subscribeToSettings((nextSettings) => {
      setSettings(nextSettings);
    });
  }, []);

  useEffect(() => {
    if (!enabled || !rangeKey) {
      setIsLoading(false);
      return;
    }

    let active = true;
    const isForced = refreshTick > 0;
    const cached = !isForced ? getFreshCacheEntry(rangeKey) : undefined;

    if (cached) {
      setRawOrders(cached.orders);
      setLoadedRangeKey(rangeKey);
      setError('');
      setIsLoading(false);
      return () => {
        active = false;
      };
    }

    const hasSameRangeData = loadedRangeKeyRef.current === rangeKey;
    if (!hasSameRangeData) {
      setIsLoading(true);
    }
    setError('');

    void loadOrdersForRange(startDate, endDate, rangeKey, isForced)
      .then((orders) => {
        if (!active) return;
        setRawOrders(orders);
        setLoadedRangeKey(rangeKey);
        setError('');
      })
      .catch((cause) => {
        if (!active) return;
        console.error('[Agendamento] Não foi possível carregar as operações dos dias:', cause);
        setError('Não foi possível carregar as operações deste período.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, startDate, endDate, rangeKey, refreshTick]);

  useEffect(() => {
    if (!enabled || !rangeKey) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToOrderChanges(() => {
      clearScheduledDayOperationsCache();
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        setRefreshTick((current) => current + 1);
      }, REALTIME_RELOAD_DEBOUNCE_MS);
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [enabled, rangeKey]);

  const reload = useCallback(() => {
    if (!rangeKey) return;
    ordersCacheByRange.delete(rangeKey);
    inFlightByRange.delete(rangeKey);
    setIsLoading(true);
    setError('');
    setRefreshTick((current) => current + 1);
  }, [rangeKey]);

  const hasLoaded = Boolean(rangeKey && loadedRangeKey === rangeKey);

  const operationsByDate = useMemo(() => {
    if (!hasLoaded || rawOrders.length === 0) {
      return {};
    }
    return processDeliveryScheduleOrders(
      rawOrders,
      'custom',
      DEFAULT_SCHEDULE_TYPES,
      'delivery',
      settings,
      { start: startDate, end: endDate },
    ).scheduled;
  }, [hasLoaded, rawOrders, settings, startDate, endDate]);

  return {
    operationsByDate,
    isLoading,
    hasLoaded,
    error,
    reload,
  };
}
