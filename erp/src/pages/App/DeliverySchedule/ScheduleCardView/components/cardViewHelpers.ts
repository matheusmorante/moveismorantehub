import Order from '../../../../types/order.type';
import { resolveEffectiveSchedule } from '../../../../../../../shared-utils/commercialOrderRules';

export const getStatusIcon = (id: string): string => {
  switch (id) {
    case 'draft':
      return 'bi-file-earmark-text-fill';
    case 'scheduled':
      return 'bi-calendar-check-fill';
    case 'fulfilled':
      return 'bi-check-circle-fill';
    case 'cancelled':
      return 'bi-x-circle-fill';
    default:
      return 'bi-circle-fill';
  }
};

export const resolveCardDisplayTime = (
  order: Order,
  isAssistance: boolean,
  effectiveFormattedTime?: string
): string => {
  const scheduling = order.shipping?.scheduling;
  if (isAssistance) {
    return (order as any).scheduledTime || effectiveFormattedTime || 'Horário não definido';
  }
  if (effectiveFormattedTime) {
    return effectiveFormattedTime;
  }
  if (scheduling) {
    const isRangeVisible = scheduling.type === 'range';
    return isRangeVisible
      ? `${scheduling.startTime} - ${scheduling.endTime}`
      : scheduling.startTime || scheduling.time || 'Horário não definido';
  }
  return 'Horário não definido';
};
