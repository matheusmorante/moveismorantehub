import Shipping from '../../types/Shipping.type';
import { resolveEffectiveSchedule } from '../../../../../shared-utils/commercialOrderRules';

export const formatOrderSchedulingText = (shipping: any, order?: any): string => {
  const sched = shipping?.scheduling || {};
  if (sched.pendingScheduling && !sched.immediatePickup) return 'Agendamento: Pendente';

  const resolution = resolveEffectiveSchedule(order || { shipping });
  const effective = resolution.effective;

  const formatDateStr = (dStr: string) => {
    if (!dStr) return '';
    const clean = dStr.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return clean;
  };

  const startDate =
    effective?.date || sched.date || order?.scheduled_date || order?.order_data?.scheduledDate;
  const endDate = effective?.endDate || sched.endDate;

  let dateLabel = '';
  if (effective?.formattedDate) {
    dateLabel = effective.formattedDate;
  } else if (sched.dateType === 'range' && endDate && startDate) {
    dateLabel = `${formatDateStr(startDate)} até ${formatDateStr(endDate)}`;
  } else if (startDate) {
    dateLabel = formatDateStr(startDate);
  }

  let timeLabel = '';
  if (effective?.formattedTime) {
    timeLabel = effective.formattedTime;
  } else if (sched.type === 'range' && sched.startTime && sched.endTime) {
    timeLabel = `${sched.startTime} às ${sched.endTime}`;
  } else if (sched.startTime) {
    timeLabel = sched.startTime;
  } else if (sched.time) {
    timeLabel = sched.time;
  }

  const altSuffix =
    resolution.alternatives.length > 0 && !resolution.isUsingAlternative
      ? ` • Alternativas: ${resolution.alternativesSummaryText}`
      : resolution.isUsingAlternative && effective
        ? ` • (${effective.label})`
        : '';

  if (dateLabel && timeLabel) return `Agendado: ${dateLabel} (${timeLabel})${altSuffix}`;
  if (dateLabel) return `Agendado: ${dateLabel}${altSuffix}`;
  return '';
};

export const resolveCompletedOrderStatus = (order: {
  shipping?: Shipping;
  orderType?: string;
  status?: string;
}, now = new Date()): 'draft' | 'quoted' | 'scheduled' | 'fulfilled' => {
  const orderType = String(order.orderType || 'sale').trim().toLocaleLowerCase('pt-BR');
  if (orderType === 'budget') return 'quoted';

  const shipping = order.shipping;
  const appointments = shipping?.scheduling?.appointments || [];
  if (['sale', 'showroom'].includes(orderType) && appointments.length > 0) {
    const operationStatuses = appointments.map((appointment) =>
      resolveCompletedOrderStatus(
        {
          ...order,
          shipping: {
            ...shipping,
            deliveryMethod: appointment.deliveryMethod ?? shipping?.deliveryMethod,
            scheduling: appointment.scheduling || {},
          },
        },
        now
      )
    );
    return operationStatuses.every((status) => status === 'fulfilled') ? 'fulfilled' : 'scheduled';
  }

  const deliveryMethod = String(shipping?.deliveryMethod || '').trim().toLocaleLowerCase('pt-BR');
  const isPickup = ['pickup', 'retirada', 'retirar', 'pick-up'].includes(deliveryMethod);

  if (isPickup) {
    const scheduling = shipping?.scheduling;
    if (scheduling?.immediatePickup) {
      return 'fulfilled';
    }
    if (scheduling?.pendingScheduling) {
      return 'scheduled';
    }

    const schedDateStr = (
      (scheduling?.dateType === 'range' || scheduling?.type === 'range') && scheduling.endDate
        ? scheduling.endDate
        : scheduling?.date
    )?.trim();
    if (schedDateStr) {
      const cleanDate = schedDateStr.split('T')[0];
      const isBrazilianDate = cleanDate.includes('/');
      const parts = cleanDate.split(isBrazilianDate ? '/' : '-');
      const year = Number(isBrazilianDate ? parts[2] : parts[0]);
      const month = Number(parts[1]);
      const day = Number(isBrazilianDate ? parts[0] : parts[2]);
      const scheduledDate = new Date(year, month - 1, day);
      const isValidDate =
        Number.isInteger(day) && Number.isInteger(month) && Number.isInteger(year) &&
        scheduledDate.getFullYear() === year &&
        scheduledDate.getMonth() === month - 1 &&
        scheduledDate.getDate() === day;
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (isValidDate && scheduledDate < today) {
        return 'fulfilled';
      }
      return 'scheduled';
    }

    return 'fulfilled';
  }

  return 'scheduled';
};

export const shouldAutoFulfillScheduledSaleOnEdit = (
  currentOrder: { status?: string; orderType?: string },
  updatedOrder: { shipping?: Shipping; orderType?: string }
): boolean => {
  const orderType = currentOrder.orderType || updatedOrder.orderType || 'sale';
  return (
    currentOrder.status === 'scheduled' &&
    ['sale', 'showroom'].includes(orderType) &&
    resolveCompletedOrderStatus({ ...updatedOrder, orderType }) === 'fulfilled'
  );
};
