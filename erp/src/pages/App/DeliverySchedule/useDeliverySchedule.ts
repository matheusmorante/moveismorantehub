import { useState, useEffect, useMemo, useRef } from 'react';
import Order from '../../types/order.type';
import {
  subscribeToOrderChanges,
  fetchScheduledAndDraftOrders,
} from '../../utils/orderHistoryService';
import { getLocalISODate } from '../../utils/shared/formatters';
import { getSettings, subscribeToSettings } from '@/pages/utils/settingsService';
import { supabase } from '@/pages/utils/supabaseConfig';
import { schedulePeriodFilters } from '../../../../../shared-utils/scheduling/schedulePeriodFilters';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import {
  mapShowroomToOrder,
  processDeliveryScheduleOrders,
  type OrderTypeFilter,
  type ScheduleFilter,
  type ScheduleType,
} from './schedule/deliveryScheduleOrderGrouping';

export type { OrderTypeFilter, ScheduleFilter, ScheduleType };

export const useDeliverySchedule = () => {
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [showroomAssemblies, setShowroomAssemblies] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<Record<string, Order[]>>({});
  const [pendingOrders, setPendingOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'table' | 'timeline'>('timeline');
  const [filter, setFilter] = useState<ScheduleFilter>('default');
  const [todayKey, setTodayKey] = useState(() => getLocalISODate());
  const [typeFilter, setTypeFilter] = useState<OrderTypeFilter[]>([
    'delivery',
    'pickup',
    'assistance',
  ]);
  const [startDate, setStartDate] = useState(getLocalISODate(new Date()));
  const [endDate, setEndDate] = useState(getLocalISODate(new Date()));
  const [scheduleType, setScheduleType] = useState<ScheduleType>('delivery');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState(getSettings());

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => {
      const currentDay = getLocalISODate();
      setTodayKey((previousDay) => (previousDay === currentDay ? previousDay : currentDay));
    }, nextMidnight.getTime() - now.getTime() + 25);

    return () => clearTimeout(timer);
  }, [todayKey]);

  const defaultDateKey = filter === 'default' ? todayKey : '';
  const queryFilters = useMemo(() => ({
    ...schedulePeriodFilters(
      filter,
      defaultDateKey ? new Date(`${defaultDateKey}T12:00:00`) : new Date(),
      { start: startDate, end: endDate }
    ),
    types: typeFilter,
  }), [filter, startDate, endDate, typeFilter, defaultDateKey]);
  const lastLoadedQueryKey = useRef<string | null>(null);
  const queryFiltersKey = JSON.stringify(queryFilters);
  const showShowroomAssemblies = typeFilter.includes('assembly');

  useEffect(() => {
    const unsubscribe = subscribeToSettings((newSettings) => {
      setSettings(newSettings);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let isMounted = true;
    let latestLoadSequence = 0;
    let controller: AbortController | undefined;

    const loadOrders = async (silent = false) => {
      const sequence = ++latestLoadSequence;
      controller?.abort();
      controller = new AbortController();
      if (!silent) setLoading(true);
      setOrdersError('');
      try {
        const orders = await fetchScheduledAndDraftOrders({
          filters: queryFilters,
          signal: controller.signal,
          throwOnError: true,
        });
        if (!isMounted || sequence !== latestLoadSequence || controller.signal.aborted) return;
        setAllOrders(orders);
        lastLoadedQueryKey.current = queryFiltersKey;
      } catch (error) {
        if (!isMounted || sequence !== latestLoadSequence || controller.signal.aborted) return;
        console.error('[Agenda] Não foi possível atualizar os pedidos:', error);
        if (lastLoadedQueryKey.current !== queryFiltersKey) {
          lastLoadedQueryKey.current = null;
          setAllOrders([]);
        }
        setOrdersError('Não foi possível atualizar os pedidos. A lista atual pode estar desatualizada.');
      } finally {
        if (isMounted && sequence === latestLoadSequence) setLoading(false);
      }
    };

    loadOrders();

    const unsubscribe = subscribeToOrderChanges(() => {
      loadOrders(true);
    });

    return () => {
      isMounted = false;
      latestLoadSequence += 1;
      controller?.abort();
      unsubscribe();
    };
  }, [queryFilters, queryFiltersKey]);

  useEffect(() => {
    if (!showShowroomAssemblies) {
      setShowroomAssemblies([]);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const fetchShowroom = async () => {
      try {
        let query = supabase.from('showroom_assemblies').select('id,date,time,item');
        if (queryFilters.startDate) query = query.gte('date', queryFilters.startDate);
        if (queryFilters.endDate) query = query.lte('date', queryFilters.endDate);
        const { data, error } = await withAbortTimeout(query, 'agenda:montagens-mostruario', 15_000, controller.signal);
        if (active && !error && data) setShowroomAssemblies(data);
      } catch (error) {
        if (active) console.error('[Agenda] Falha ao consultar mostruário:', error);
      }
    };
    void fetchShowroom();

    return () => {
      active = false;
      controller.abort();
    };
  }, [queryFilters.startDate, queryFilters.endDate, showShowroomAssemblies]);

  useEffect(() => {
    if (!loading) {
      const showroomOrders = showroomAssemblies.map(mapShowroomToOrder) as Order[];
      const { scheduled, pending } = processDeliveryScheduleOrders(
        [...allOrders, ...showroomOrders],
        filter,
        typeFilter,
        scheduleType,
        settings,
        { start: startDate, end: endDate }
      );
      setSchedule(scheduled);
      setPendingOrders(pending);
    }
  }, [
    filter,
    typeFilter,
    scheduleType,
    startDate,
    endDate,
    allOrders,
    showroomAssemblies,
    loading,
    settings,
  ]);

  const handleShare = () => {
    const PRODUCTION_URL = 'https://morantehub.vercel.app';
    const scheduleUrl = `${PRODUCTION_URL}/schedule`;
    const shareText = encodeURIComponent(
      `📦 Agenda (${viewMode === 'card' ? 'Lista' : 'Grade'})\n` +
        `🔗 Acesse online agora: ${scheduleUrl}`
    );

    window.open(`https://api.whatsapp.com/send?text=${shareText}`, '_blank');
  };

  const openOrderDetails = (order: Order) => setSelectedOrder(order);
  const closeOrderDetails = () => setSelectedOrder(null);

  return {
    schedule,
    pendingOrders,
    loading,
    ordersError,
    viewMode,
    setViewMode,
    filter,
    setFilter,
    scheduleType,
    setScheduleType,
    typeFilter,
    setTypeFilter,
    selectedOrder,
    openOrderDetails,
    closeOrderDetails,
    handleShare,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
  };
};
