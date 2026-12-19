import { useEffect, useMemo, useState } from 'react';
import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/pages/utils/supabaseConfig';
import type { GeoMapOrderProjection } from '../../../types/dashboardOrderProjection.type';
import { fetchGeoMapOrders } from '../../../utils/orderHistoryService';
import { subscribeToOrderSignals } from '../../../utils/orderSyncQueries/sharedOrdersRealtime';
import {
  OPERATIONAL_REFRESH_EVENT,
  OPERATIONAL_REFRESH_TOPICS,
} from '../../../../../../shared-utils/realtime/operationalRefreshTopics';
import { fetchDashboardMetrics, type DashboardMetricsRange } from '../dashboardMetrics';

const EMPTY_GEO: GeoMapOrderProjection[] = [];
const REALTIME_READY_TIMEOUT_MS = 1_000;

/** Consultas independentes permitem trocar o período sem recarregar os outros painéis. */
export function useDashboardQueries(range: DashboardMetricsRange) {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? '';
  const roleScope = [profile?.role ?? '', ...(profile?.roles ?? [])].sort().join(',');
  const scopeKey = useMemo(() => ['dashboard-metrics', userId, roleScope] as const, [userId, roleScope]);
  const identityReady = Boolean(userId && profile?.id === userId);
  const scopeId = `${userId}:${roleScope}`;
  const [realtimeGate, setRealtimeGate] = useState<{ scopeId: string; ready: boolean }>({ scopeId: '', ready: false });
  const realtimeReady = realtimeGate.scopeId === scopeId && realtimeGate.ready;
  const enabled = identityReady && realtimeReady;
  const options = {
    enabled,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: false,
  };

  const metrics = useQuery({
    ...options,
    queryKey: [...scopeKey, 'period', range.previousStart.toISOString(), range.previousEnd.toISOString(),
      range.currentStart.toISOString(), range.currentEnd.toISOString(), range.bucket, range.timezone],
    queryFn: ({ signal }) => fetchDashboardMetrics(range, signal),
  });
  const geo = useQuery({
    ...options,
    queryKey: [...scopeKey, 'geo'],
    queryFn: ({ signal }) => fetchGeoMapOrders(50, { throwOnError: true, signal }),
  });

  useEffect(() => {
    if (!identityReady) {
      setRealtimeGate({ scopeId: '', ready: false });
      return;
    }

    setRealtimeGate({ scopeId, ready: false });

    // Ao voltar à tela, revalida o que pode ter mudado enquanto não havia assinatura.
    if (queryClient.getQueriesData({ queryKey: scopeKey }).some(([, data]) => data !== undefined)) {
      void queryClient.invalidateQueries({ queryKey: scopeKey });
    }

    const metricsQueryKey = [...scopeKey, 'period'] as const;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let ready = false;
    let ordersSubscribed = false;
    let itemsSubscribed = false;
    let fullScopeInvalidationPending = false;
    const invalidate = (includeOrderLists = false) => {
      if (stopped) return;
      if (includeOrderLists) fullScopeInvalidationPending = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const queryKey = fullScopeInvalidationPending ? scopeKey : metricsQueryKey;
        fullScopeInvalidationPending = false;
        void queryClient.cancelQueries({ queryKey }).then(() => {
          if (stopped) return;
          // Em segundo plano, os próximos eventos só mantêm a consulta inválida.
          // refetchOnWindowFocus recupera os dados quando a aba volta a ficar visível.
          void queryClient.invalidateQueries({
            queryKey,
            refetchType: focusManager.isFocused() ? 'active' : 'none',
          });
        });
      }, 150);
    };
    const openGate = () => {
      if (stopped || ready) return;
      ready = true;
      setRealtimeGate({ scopeId, ready: true });
    };
    const readyFallback = setTimeout(openGate, REALTIME_READY_TIMEOUT_MS);
    const openGateWhenBothSubscribed = () => {
      if (!ordersSubscribed || !itemsSubscribed) return;
      clearTimeout(readyFallback);
      openGate();
    };
    const stopOrders = subscribeToOrderSignals((signal) => {
      if (stopped) return;
      if (signal === 'change') {
        invalidate(true);
        return;
      }
      if (signal === 'disconnected') {
        ordersSubscribed = false;
        return;
      }
      // Quando a primeira leitura já começou, conferimos a lacuna de eventos.
      if (ready) invalidate(true);
      ordersSubscribed = true;
      openGateWhenBothSubscribed();
    });
    const itemsChannel = supabase
      .channel(OPERATIONAL_REFRESH_TOPICS.ORDER_ITEMS, { config: { private: true } })
      .on('broadcast', { event: OPERATIONAL_REFRESH_EVENT }, () => invalidate())
      .subscribe((status) => {
        if (stopped) return;
        if (status !== 'SUBSCRIBED') {
          itemsSubscribed = false;
          return;
        }
        if (ready) invalidate();
        itemsSubscribed = true;
        openGateWhenBothSubscribed();
      });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      clearTimeout(readyFallback);
      stopOrders();
      void supabase.removeChannel(itemsChannel);
    };
  }, [identityReady, queryClient, scopeId, scopeKey]);

  return {
    metrics: metrics.data,
    geoMapOrders: geo.data ?? EMPTY_GEO,
    ordersQueryError: [metrics, geo].some((query) => query.isError),
    retryOrderQueries: () => Promise.all([
      metrics.refetch(), geo.refetch(),
    ]),
    loading: (identityReady && !realtimeReady) || [metrics, geo].some((query) => query.isLoading),
  };
}
