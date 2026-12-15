import { resolveEffectiveSchedule } from '../../../../shared-utils/commercialOrderRules';
import { getOperationalScheduleDate } from '../operationalSchedule';

export const getLocalDateString = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const addDaysToLocalDateString = (dateString: string, days: number): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match || !Number.isInteger(days)) return '';

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days, 12);
  return getLocalDateString(date);
};

export const parseOrderDateStr = (rawDate: any): string => {
  if (!rawDate) return '';
  const str = String(rawDate).trim();
  if (!str || str === 'sem_data' || str === 'null' || str === 'undefined') return '';

  if (str.includes('/')) {
    const parts = str.split('/');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      }
      const day = parts[0].padStart(2, '0');
      const month = parts[1].padStart(2, '0');
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
  }

  const isoDate = str.split('T')[0];
  const isoParts = isoDate.split('-');
  if (isoParts.length === 3) {
    return `${isoParts[0]}-${isoParts[1].padStart(2, '0')}-${isoParts[2].padStart(2, '0')}`;
  }

  return isoDate;
};

export interface DateGroupedOrders {
  dateKey: string;
  dateLabel: string;
  orders: any[];
}

export const formatGroupDateLabel = (dateStr: string): string => {
  if (!dateStr || dateStr === 'sem_data') return 'Data não definida';

  const clean = parseOrderDateStr(dateStr);
  if (!clean) return 'Data não definida';

  const [year, month, day] = clean.split('-').map(Number);
  if (!year || !month || !day) return dateStr;

  const d = new Date(year, month - 1, day, 12, 0, 0);
  const now = new Date();
  const todayStr = getLocalDateString(now);

  const formattedDate = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  const dayOfWeekNames = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
  ];
  const dayName = dayOfWeekNames[d.getDay()] || '';

  if (clean === todayStr) {
    return `Hoje (${dayName}, ${formattedDate})`;
  }

  return `${dayName}, ${formattedDate}`;
};

export const groupOrdersByDate = (ordersList: any[]): DateGroupedOrders[] => {
  const groupsMap: Record<string, any[]> = {};

  ordersList.forEach((o) => {
    const oData = o.order_data || {};
    const shipping = oData.shipping || {};
    const sched = shipping.scheduling || oData.schedule || oData.scheduling || o.schedule || {};

    const isPendingScheduling =
      sched.pendingScheduling === true ||
      (sched.notInformed === true && sched.immediatePickup !== true) ||
      oData.pendingScheduling === true ||
      o.pending_scheduling === true ||
      o.pendingScheduling === true;

    const operationalDate = isPendingScheduling ? '' : getOperationalScheduleDate(o);
    const rawDate = isPendingScheduling
      ? 'sem_data'
      : operationalDate || sched.date || sched.startDate || o.scheduled_date || o.date || '';
    const dateKey = isPendingScheduling ? 'sem_data' : parseOrderDateStr(rawDate) || 'sem_data';

    if (!groupsMap[dateKey]) {
      groupsMap[dateKey] = [];
    }
    groupsMap[dateKey].push(o);
  });

  const keys = Object.keys(groupsMap).sort((a, b) => {
    if (a === 'sem_data') return -1;
    if (b === 'sem_data') return 1;
    return a.localeCompare(b);
  });

  return keys.map((key) => ({
    dateKey: key,
    dateLabel: key === 'sem_data' ? 'Agendamentos Pendentes' : formatGroupDateLabel(key),
    orders: groupsMap[key],
  }));
};

/** Verifica se a data do pedido pertence ao período selecionado. */
export const isDateInPeriod = (rawDate: string | undefined, period: string): boolean => {
  if (!rawDate) return false;
  const cleanDateStr = parseOrderDateStr(rawDate);
  if (!cleanDateStr) return false;

  const targetDate = new Date(cleanDateStr + 'T12:00:00Z');
  if (isNaN(targetDate.getTime())) return false;

  const now = new Date();
  const todayStr = getLocalDateString(now);

  if (period === 'default') {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return cleanDateStr >= getLocalDateString(yesterday);
  }
  if (period === 'today_and_following') return cleanDateStr >= todayStr;
  if (period === 'today') return cleanDateStr === todayStr;

  if (period === 'tomorrow') {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return cleanDateStr === getLocalDateString(tomorrow);
  }

  if (period === 'this_week') {
    const cur = new Date(now);
    const day = cur.getDay();
    const diffToMonday = cur.getDate() - day + (day === 0 ? -6 : 1);
    const startOfWeek = new Date(cur.setDate(diffToMonday));
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    return targetDate >= startOfWeek && targetDate <= endOfWeek;
  }

  if (period === 'this_month') {
    const curMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return cleanDateStr.startsWith(curMonthStr);
  }

  if (period === 'last_30_days') {
    const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    past30.setHours(0, 0, 0, 0);
    return targetDate >= past30 && targetDate <= now;
  }

  if (period === 'this_quarter') {
    const month = now.getMonth();
    const qStartMonth = Math.floor(month / 3) * 3;
    const startOfQuarter = new Date(now.getFullYear(), qStartMonth, 1);
    const endOfQuarter = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59);

    return targetDate >= startOfQuarter && targetDate <= endOfQuarter;
  }

  return true;
};

export const formatOrderDate = (rawDate?: string): string => {
  if (!rawDate) return '';
  if (rawDate.includes('/')) return rawDate;
  const clean = rawDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return clean;
};

export const formatOrderSchedulingText = (shipping: any, item: any): string => {
  const sched = shipping?.scheduling || {};

  if (sched.pendingScheduling) return '📅 Agendamento Pendente (Marcar depois)';
  if (sched.notInformed) return '📅 Agendamento: Não informado';

  const resolution = resolveEffectiveSchedule(item || { shipping });
  const effective = resolution.effective;

  let datePart = '';
  if (effective?.formattedDate) datePart = effective.formattedDate;
  else if (sched.date) datePart = formatOrderDate(sched.date);
  else if (sched.endDate) datePart = `Até ${formatOrderDate(sched.endDate)}`;
  else if (item?.scheduled_date) datePart = formatOrderDate(item.scheduled_date);

  let shiftPart = '';
  if (effective?.formattedTime) shiftPart = effective.formattedTime;
  else if (sched.type === 'morning' || sched.period === 'morning') shiftPart = 'Manhã (09h-12h)';
  else if (sched.type === 'afternoon' || sched.period === 'afternoon') shiftPart = 'Tarde (13h-18h)';
  else if (sched.type === 'full_day' || sched.period === 'full_day') {
    shiftPart = 'Comercial (09h-18h)';
  } else if (sched.startTime && sched.endTime) {
    shiftPart = `${sched.startTime} às ${sched.endTime}`;
  } else if (sched.startTime) {
    shiftPart = `A partir das ${sched.startTime}`;
  }

  const altSuffix =
    resolution.alternatives.length > 0 && !resolution.isUsingAlternative
      ? ` • Alt: ${resolution.alternativesSummaryText}`
      : resolution.isUsingAlternative && effective
        ? ` • (${effective.label})`
        : '';

  if (datePart && shiftPart) return `📅 Agendado para ${datePart} (${shiftPart})${altSuffix}`;
  if (datePart) return `📅 Agendado para ${datePart}${altSuffix}`;
  if (shiftPart) return `📅 Agendamento: ${shiftPart}${altSuffix}`;

  return '';
};
