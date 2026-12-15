import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchCalendarEvents,
  type CalendarEventSummary,
} from '../../../services/logistics/scheduleEventsService';
import { useScopedOrderSchedule } from '../../logistics/hooks/useScopedOrderSchedule';
import { connectivityService } from '../../../services/offline/connectivityService';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export function useAgendaData(kind = 'all') {
  const schedule = useScopedOrderSchedule('agenda', { kind });
  const [events, setEvents] = useState<CalendarEventSummary[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsRefreshing, setEventsRefreshing] = useState(false);
  const eventRevision = useRef(0);
  const eventController = useRef<AbortController | null>(null);
  const loadEvents = useCallback(async (syncPending = true, signal?: AbortSignal) => {
    if (!['all', 'events'].includes(kind)) return [];
    return fetchCalendarEvents(undefined, { ...(syncPending ? {} : { syncPending: false }), signal });
  }, [kind]);
  const refreshEvents = useCallback(async (options?: { syncPending?: boolean }) => {
    const revision = ++eventRevision.current;
    eventController.current?.abort();
    const controller = new AbortController();
    eventController.current = controller;
    try {
      const rows = await withTimeout(loadEvents(options?.syncPending !== false, controller.signal), 15_000, null, 'mobile:carregar-eventos');
      if (rows === null) controller.abort();
      if (revision === eventRevision.current && rows !== null) setEvents(rows);
    } catch {
      // Preserve the currently displayed events when refreshing fails.
    } finally {
      if (eventController.current === controller) eventController.current = null;
      if (revision === eventRevision.current) {
        setEventsLoading(false);
        setEventsRefreshing(false);
      }
    }
  }, [loadEvents]);
  useEffect(() => {
    setEventsLoading(kind === 'events');
    setEventsRefreshing(false);
    void refreshEvents();
    return () => {
      eventRevision.current += 1;
      eventController.current?.abort();
      eventController.current = null;
    };
  }, [kind, refreshEvents]);
  useEffect(() => {
    if (kind !== 'all' && kind !== 'events') return;
    let wasConnected = connectivityService.connected;
    return connectivityService.subscribe((connected) => {
      // Ao cair a rede, usa o cache. Na volta, a fila sincroniza pendências.
      if (connected !== wasConnected) void refreshEvents({ syncPending: false });
      wasConnected = connected;
    });
  }, [kind, refreshEvents]);
  const reload = useCallback(async () => {
    await Promise.allSettled([refreshEvents(), schedule.reload()]);
  }, [refreshEvents, schedule.reload]);
  const onRefresh = useCallback(() => {
    if (kind === 'events') setEventsRefreshing(true);
    else schedule.onRefresh();
    void refreshEvents();
  }, [kind, refreshEvents, schedule.onRefresh]);
  return {
    ...schedule,
    events,
    reload,
    refreshEvents,
    loading: kind === 'events' ? eventsLoading : schedule.loading,
    refreshing: kind === 'events' ? eventsRefreshing : schedule.refreshing,
    onRefresh,
  };
}
