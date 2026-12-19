import { getOperationalScheduleDate } from '../../../utils/operationalSchedule';
import {
  addDaysToLocalDateString,
  getLocationMapsUrl,
  parseCoordinatesFromMapsUrl,
  isCancelledOrder,
  formatOrderCode,
} from '../../../utils/orderUtils';
import { getDeliverySchedulePeriod } from '../utils/deliverySchedulePeriod';
import { countDeliveryObservations } from '../utils/countDeliveryObservations';
import {
  getOperationActivityPresentation,
  type OperationActivityType,
} from '../../schedule/utils/operationActivity';
import { classifyDeliveryService } from './deliveryServiceClassification';
import { resolveOperationAddress } from '../../../../../shared-utils/orders/operationAddress';
import { collectOrderImportantNotices } from '../../../../../shared-utils/orders/orderNotices';
import { isBudgetOrder, isDraftOrder } from '../../../../../shared-utils/orderAppointmentOccurrences';

export interface DeliveryRouteItem {
  id: string;
  order: any;
  orderIndex?: string;
  customerName: string;
  fullAddress: string;
  mapsUrl?: string | null;
  itemsCount: number;
  sequence: number;
  status:
    | 'pending'
    | 'in_progress'
    | 'arrived'
    | 'in_service'
    | 'completed'
    | 'unattended'
    | 'cancelled';
  coords: { latitude: number; longitude: number } | null;
  hasValidCoords: boolean;
  distanceKm?: number;
  durationMin?: number;
  phone?: string;
  observations?: string;
  observationCount?: number;
  isCurrent: boolean;
  isNext: boolean;
  periodLabel: string;
  isFixedTime: boolean;
  windowStart?: string;
  windowEnd?: string;
  isSuggestedFirst?: boolean;
  restrictionLevel?: 'free' | 'priority' | 'fixed';
  activityType: OperationActivityType;
  activityLabel: string;
  activityColor: string;
  activityBackgroundColor: string;
}

const getRouteOccurrenceId = (order: any): string =>
  order?.scheduleAppointment?.key || order?.id || '';

export type DeliveryRouteDateScope = 'today' | 'tomorrow' | 'next_days';

/** Identifica o responsável principal salvo no fluxo operacional. */
export const getPrimaryDeliveryResponsibleId = (
  delivery: DeliveryRouteItem | null | undefined
): string | null => {
  const order = delivery?.order || {};
  const orderData = order.order_data || order;
  const primaryId =
    orderData.deliveryResponsibleId ||
    order.deliveryResponsibleId ||
    orderData.deliveryResponsibles?.[0]?.id ||
    order.deliveryResponsibles?.[0]?.id;

  return typeof primaryId === 'string' && primaryId.trim() ? primaryId.trim() : null;
};

const filterOrdersByDateScope = (
  orders: any[],
  dateScope: DeliveryRouteDateScope,
  todayStr: string
): any[] => {
  const tomorrowStr = addDaysToLocalDateString(todayStr, 1);
  return orders.filter((o) => {
    const oData = o.order_data || {};
    if (oData.deleted || o.deleted || isCancelledOrder(o) || isBudgetOrder(o)) return false;

    const shipping = oData.shipping || o.shipping || {};
    const sched = shipping.scheduling || oData.schedule || oData.scheduling || o.schedule || {};
    if (
      isDraftOrder(o) &&
      (sched.pendingScheduling ||
        oData.pendingScheduling ||
        o.pending_scheduling ||
        (sched.notInformed && !sched.immediatePickup))
    ) {
      return false;
    }
    const isLegacyPickup = String(shipping.deliveryType || '')
      .toLowerCase()
      .includes('retirada');
    if (classifyDeliveryService(o).isPickup || isLegacyPickup) return false;

    const rawSchedDate = getOperationalScheduleDate(o);
    if (dateScope === 'today') return rawSchedDate === todayStr;
    if (dateScope === 'tomorrow') return rawSchedDate === tomorrowStr;
    return Boolean(rawSchedDate && rawSchedDate > tomorrowStr);
  });
};

export const countDeliveryRouteOrders = (
  orders: any[],
  dateScope: DeliveryRouteDateScope,
  todayStr: string
): number => filterOrdersByDateScope(orders, dateScope, todayStr).length;

export const buildDeliveryRouteItems = (
  orders: any[],
  dateScope: DeliveryRouteDateScope,
  todayStr: string
): DeliveryRouteItem[] => {
  const scopedOrders = filterOrdersByDateScope(orders, dateScope, todayStr);

  const sorted = [...scopedOrders].sort((a, b) => {
    const seqA = a.order_data?.routeSequence ?? 9999;
    const seqB = b.order_data?.routeSequence ?? 9999;
    if (seqA !== seqB) return seqA - seqB;

    const shippingA = a.order_data?.shipping || {};
    const shippingB = b.order_data?.shipping || {};
    const periodA = getDeliverySchedulePeriod(shippingA);
    const periodB = getDeliverySchedulePeriod(shippingB);

    if (periodA.sortWeight !== periodB.sortWeight) {
      return periodA.sortWeight - periodB.sortWeight;
    }

    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  let firstInProgressId: string | null = null;
  let firstPendingId: string | null = null;

  for (const o of sorted) {
    const dStatus =
      o.order_data?.deliveryStatus ||
      o.delivery_status ||
      (o.status === 'fulfilled' ? 'completed' : 'pending');
    if (dStatus === 'in_progress' || dStatus === 'arrived' || dStatus === 'in_service') {
      if (!firstInProgressId) firstInProgressId = getRouteOccurrenceId(o);
    } else if (dStatus !== 'completed' && dStatus !== 'unattended') {
      if (!firstPendingId) firstPendingId = getRouteOccurrenceId(o);
    }
  }

  const activeTargetId = firstInProgressId || firstPendingId;

  const topPendingItem = sorted.find((o) => {
    const dStatus =
      o.order_data?.deliveryStatus ||
      o.delivery_status ||
      (o.status === 'fulfilled' ? 'completed' : 'pending');
    return (
      dStatus !== 'completed' &&
      dStatus !== 'unattended' &&
      dStatus !== 'in_progress' &&
      dStatus !== 'arrived' &&
      dStatus !== 'in_service'
    );
  });
  const topPendingId = topPendingItem ? getRouteOccurrenceId(topPendingItem) : undefined;

  return sorted.map((o, idx) => {
    const oData = o.order_data || {};
    const customer = oData.customerData || o.customer || {};
    const shipping = oData.shipping || {};
    const address = resolveOperationAddress(shipping, customer);
    const dCoords = shipping.destinationCoords;
    const mapsUrl = getLocationMapsUrl(o);

    let coords: { latitude: number; longitude: number } | null = null;
    let hasValidCoords = false;

    if (mapsUrl) {
      const parsedCoords = parseCoordinatesFromMapsUrl(mapsUrl);
      if (parsedCoords) {
        coords = parsedCoords;
        hasValidCoords = true;
      }
    }

    if (
      !hasValidCoords &&
      Array.isArray(dCoords) &&
      dCoords.length === 2 &&
      dCoords[0] !== 0 &&
      dCoords[1] !== 0
    ) {
      coords = { latitude: Number(dCoords[1]), longitude: Number(dCoords[0]) };
      hasValidCoords = true;
    }

    const rawDeliveryStatus = oData.deliveryStatus || o.delivery_status;
    let status: DeliveryRouteItem['status'] = 'pending';
    if (
      o.status === 'fulfilled' ||
      rawDeliveryStatus === 'completed' ||
      rawDeliveryStatus === 'fulfilled'
    ) {
      status = 'completed';
    } else if (rawDeliveryStatus === 'unattended') {
      status = 'unattended';
    } else if (rawDeliveryStatus === 'in_service') {
      status = 'in_service';
    } else if (rawDeliveryStatus === 'arrived') {
      status = 'arrived';
    } else if (rawDeliveryStatus === 'in_progress') {
      status = 'in_progress';
    }

    const items = oData.items || o.items || oData.assistanceItems || [];
    const itemCount = Array.isArray(items) ? items.length : 0;
    const importantNotices = collectOrderImportantNotices(o);
    const observation = importantNotices.join('\n');
    const deliveryAddressObservation = address?.observation || address?.observations || address?.notes;
    const isCurrent =
      status === 'in_progress' || status === 'arrived' || status === 'in_service';
    const occurrenceId = getRouteOccurrenceId(o);
    const isNext = !firstInProgressId && occurrenceId === activeTargetId;

    const periodInfo = getDeliverySchedulePeriod(shipping);
    const isSuggestedFirst = occurrenceId === topPendingId;
    const activity = getOperationActivityPresentation(o);

    let restrictionLevel: DeliveryRouteItem['restrictionLevel'] = 'free';
    if (periodInfo.isFixed) {
      restrictionLevel = 'fixed';
    } else if (periodInfo.label.includes('⚠️') || periodInfo.label.includes('URGENTE')) {
      restrictionLevel = 'priority';
    }

    return {
      id: occurrenceId,
      order: o,
      orderIndex: formatOrderCode(o),
      customerName: (customer.fullName || o.customer_name || 'Consumidor').toUpperCase(),
      fullAddress: typeof address === 'string' ? address : [
        address?.street || address?.logradouro || address?.rua,
        address?.number || address?.numero,
        address?.neighborhood || address?.bairro,
        address?.city || address?.cidade,
      ].filter(Boolean).join(', ') || address?.formattedAddress || '',
      mapsUrl,
      itemsCount: itemCount,
      sequence: idx + 1,
      status,
      coords,
      hasValidCoords,
      distanceKm: shipping.distance ? Number(Number(shipping.distance).toFixed(1)) : undefined,
      durationMin: shipping.durationMinutes ? Number(shipping.durationMinutes) : undefined,
      phone: customer.phone,
      observations: observation || undefined,
      observationCount:
        importantNotices.length + countDeliveryObservations([deliveryAddressObservation]),
      isCurrent,
      isNext,
      periodLabel: periodInfo.label,
      isFixedTime: periodInfo.isFixed,
      windowStart: periodInfo.windowStart,
      windowEnd: periodInfo.windowEnd,
      isSuggestedFirst,
      restrictionLevel,
      activityType: activity.type,
      activityLabel: activity.label,
      activityColor: activity.color,
      activityBackgroundColor: activity.backgroundColor,
    };
  });
};

export const computeDeliveryRouteStats = (routeItems: DeliveryRouteItem[]) => {
  const total = routeItems.length;
  const completed = routeItems.filter((i) => i.status === 'completed').length;
  const unattended = routeItems.filter((i) => i.status === 'unattended').length;
  const pending = total - completed - unattended;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    unattended,
    pending,
    percent,
  };
};
