import Order from '../../../types/order.type';
import { getLocalISODate } from '../../../utils/shared/formatters';
import { shouldShowOrderInSchedule } from '@/pages/utils/scheduleOrderVisibility';
import {
  getOperationalScheduleDate,
  normalizeScheduleStatus,
} from '@/pages/utils/operationalSchedule';
import { resolveEffectiveSchedule } from '../../../../../../shared-utils/commercialOrderRules';
import { expandOrderAppointments } from '../../../../../../shared-utils/orderAppointmentOccurrences';

export type ScheduleFilter = 'custom' | 'default' | 'week' | 'month' | 'year' | 'all';
export type OrderTypeFilter = 'delivery' | 'pickup' | 'assistance' | 'assembly';
export type ScheduleType = 'delivery' | 'assembly';

const toISODateString = (dStr: string): string => {
  if (!dStr) return '';
  if (dStr.includes('-')) return dStr.split('T')[0];
  const [d, m, y] = dStr.split('/');
  if (!d || !m || !y) return dStr;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};

const resolveScheduledTaskTime = (task: any, referenceDate: Date): string => {
  const effective = resolveEffectiveSchedule(task, referenceDate).effective;
  return (
    (task.orderType === 'assistance' ? (task as any).scheduledTime : null) ||
    effective?.startTime ||
    effective?.cutoffTime ||
    task.shipping?.scheduling?.startTime ||
    task.shipping?.scheduling?.time ||
    '23:59'
  );
};

/** Converte registros de montagem de mostruário no formato de pedido usado pela Agenda. */
export const mapShowroomToOrder = (as: any): Partial<Order> => ({
  id: `showroom_${as.id}`,
  customerData: { fullName: '🔹 MOSTRUÁRIO' } as any,
  shipping: {
    scheduling: { date: as.date, time: as.time },
    orderType: 'MOSTRUÁRIO',
    deliveryMethod: 'delivery',
  } as any,
  orderType: 'showroom' as any,
  items: [{ description: as.item, quantity: 1 }] as any,
  status: 'scheduled',
});

/** Agrupa e ordena ocorrências agendadas e pendentes por data, tipo de operação e horário. */
export const processDeliveryScheduleOrders = (
  orders: Order[],
  filter: ScheduleFilter,
  typeFilter: OrderTypeFilter[],
  _scheduleType: ScheduleType,
  settings: any,
  customRange?: { start: string; end: string }
) => {
  const now = new Date();
  const todayStr = getLocalISODate(now);

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = getLocalISODate(yesterday);

  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  const allHandlingOptions = [
    ...(settings.deliveryHandlingOptions || []),
    ...(settings.pickupHandlingOptions || []),
  ];
  const tasks: any[] = [];
  orders.flatMap(expandOrderAppointments).forEach((o: any) => {
    if (!shouldShowOrderInSchedule(o) || (o as any).status === 'deleted') return;
    const isAssistance = o.orderType === 'assistance';
    const isShowroom = o.orderType === 'showroom';
    if (o.orderType === 'budget') return;

    const isCompleted = ['fulfilled', 'atendido'].includes(normalizeScheduleStatus(o));
    if (!['draft', 'scheduled'].includes(normalizeScheduleStatus(o)) && !isCompleted) return;

    const rawDateStr = getOperationalScheduleDate(o, now);
    const isPending = !!o.shipping?.scheduling?.pendingScheduling;
    if (!rawDateStr && !isPending) return;

    const orderDateStr = rawDateStr ? toISODateString(rawDateStr) : '';
    if (!isPending) {
      if (filter === 'default' && orderDateStr < yesterdayStr) return;
      if (
        filter === 'week' &&
        (orderDateStr < getLocalISODate(startOfWeek) || orderDateStr > getLocalISODate(endOfWeek))
      ) {
        return;
      }
      if (filter === 'month' && !orderDateStr.startsWith(todayStr.substring(0, 7))) return;
      if (filter === 'year' && !orderDateStr.startsWith(todayStr.substring(0, 4))) return;
      if (
        filter === 'custom' &&
        customRange &&
        (orderDateStr < customRange.start || orderDateStr > customRange.end)
      ) {
        return;
      }
    }

    const isPickup = o.shipping?.deliveryMethod === 'pickup';
    const isDelivery = !isPickup && !isAssistance && !isShowroom;
    const assemblyItems = [
      ...(o.items || []),
      ...((o as any).assistanceItems || []),
    ].filter((item) => {
      if (isShowroom) return true;
      const hLabel = (item.handlingType || '').trim().toLowerCase();
      const foundOpt = allHandlingOptions.find(
        (opt) => (opt?.label || '').trim().toLowerCase() === hLabel
      );
      return foundOpt?.includeInAssemblySchedule === true;
    });
    const hasAssembly = isShowroom || assemblyItems.length > 0;
    const occurrenceKey = o.scheduleAppointment?.key || o.id || 'order';

    const hasDelivery =
      typeFilter.includes('delivery') &&
      (o.shipping?.deliveryMethod === 'delivery' || !o.shipping?.deliveryMethod);
    const hasPickup = typeFilter.includes('pickup') && o.shipping?.deliveryMethod === 'pickup';
    const hasAssistance = typeFilter.includes('assistance') && isAssistance;
    const hasAssemblyFilter = typeFilter.includes('assembly');

    const shouldShowAssembly = hasAssemblyFilter && hasAssembly;
    const shouldShowOriginal =
      (hasDelivery || hasPickup || hasAssistance) && !isAssistance && !isShowroom;
    const shouldShowAssistanceFilter = hasAssistance && isAssistance;
    const shouldShowShowroom = hasAssemblyFilter && isShowroom;

    if (shouldShowOriginal || shouldShowAssistanceFilter) {
      const deliveryTask = {
        ...o,
        taskType: isAssistance
          ? 'assistance'
          : isPickup
            ? 'pickup'
            : isDelivery
              ? 'delivery'
              : 'showroom',
        _taskKey: `${occurrenceKey}_orig`,
        hasLinkedAssembly: hasAssembly || isShowroom,
      };
      if (hasAssembly || isShowroom) (deliveryTask as any).assemblyItems = assemblyItems;
      tasks.push(deliveryTask);
    }

    if (shouldShowAssembly || shouldShowShowroom) {
      const isOriginalShown = shouldShowOriginal || shouldShowAssistanceFilter;
      if (!isOriginalShown) {
        tasks.push({
          ...o,
          ...(o.scheduleAppointment ? { items: assemblyItems } : {}),
          taskType: 'assembly',
          _taskKey: `${occurrenceKey}_assembly`,
          hasLinkedDelivery: isDelivery || isPickup || isAssistance,
        });
      }
    }
  });

  const grouped: Record<string, any[]> = {};
  tasks.forEach((t) => {
    if (t.shipping?.scheduling?.pendingScheduling) return;
    const isAssistance = t.orderType === 'assistance';
    const dateStr =
      getOperationalScheduleDate(t, now) ||
      (isAssistance
        ? (t as any).scheduledDate || t.shipping?.scheduling?.date
        : t.shipping?.scheduling?.date);
    if (!dateStr) return;
    if (!grouped[dateStr]) grouped[dateStr] = [];
    grouped[dateStr].push(t);
  });

  if (filter === 'default' && !grouped[todayStr]) grouped[todayStr] = [];

  Object.entries(grouped).forEach(([date, dayTasks]) => {
    if (dayTasks.length < 2) return;
    const timedTasks = dayTasks.map((task) => ({
      task,
      time: resolveScheduledTaskTime(task, now),
    }));
    timedTasks.sort(({ task: a, time: timeA }, { task: b, time: timeB }) => {
      if (timeA === timeB) {
        if (a.taskType === 'assembly' && b.taskType !== 'assembly') return -1;
        if (a.taskType !== 'assembly' && b.taskType === 'assembly') return 1;
      }
      return timeA.localeCompare(timeB);
    });
    grouped[date] = timedTasks.map(({ task }) => task);
  });

  const sortedGroups: Record<string, any[]> = {};
  Object.keys(grouped)
    .sort()
    .forEach((date) => {
      sortedGroups[date] = grouped[date];
    });

  return {
    scheduled: sortedGroups,
    pending: tasks.filter((t) => t.shipping?.scheduling?.pendingScheduling),
  };
};
