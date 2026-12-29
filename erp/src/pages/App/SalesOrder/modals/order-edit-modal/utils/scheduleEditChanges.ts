import type Order from '@/pages/types/order.type';
import {
  getOperationScheduleLabel,
  getOrderOperations,
  type OrderOperationEntry,
} from '../../../OrderActions/operationActionScope';

export const SCHEDULE_EDIT_ALERT_MIN_AGE_MS = 15 * 60 * 1000;
export const SCHEDULE_EDIT_ALERT_LOCK_SECONDS = 5;

export type ChangedOperationReason = 'added' | 'updated' | 'removed';

export interface ChangedOperationEntry {
  entry: OrderOperationEntry;
  reason: ChangedOperationReason;
  summary: string;
  currentScheduleLabel: string;
  previousScheduleLabel?: string;
  modality: 'Entrega' | 'Retirada';
}

const normalizeText = (value: unknown): string => String(value ?? '').trim();

const normalizeAddressFingerprint = (address: unknown): string => {
  if (!address || typeof address !== 'object') return '';
  const addr = address as Record<string, unknown>;
  return JSON.stringify({
    zipCode: normalizeText(addr.zipCode || addr.cep),
    street: normalizeText(addr.street || addr.rua),
    number: normalizeText(addr.number || addr.numero),
    neighborhood: normalizeText(addr.neighborhood || addr.bairro),
    city: normalizeText(addr.city || addr.cidade),
    state: normalizeText(addr.state || addr.uf),
    complement: normalizeText(addr.complement || addr.complemento),
    observation: normalizeText(addr.observation || addr.observacao),
  });
};

const normalizeAlternatives = (scheduling: Record<string, unknown>): unknown[] => {
  const raw =
    (Array.isArray(scheduling.alternativeOptions) && scheduling.alternativeOptions) ||
    (Array.isArray(scheduling.alternatives) && scheduling.alternatives) ||
    [];
  return raw.map((option) => {
    if (!option || typeof option !== 'object') return normalizeText(option);
    const opt = option as Record<string, unknown>;
    return {
      dateType: normalizeText(opt.dateType),
      date: normalizeText(opt.date),
      endDate: normalizeText(opt.endDate),
      type: normalizeText(opt.type),
      startTime: normalizeText(opt.startTime),
      endTime: normalizeText(opt.endTime),
      time: normalizeText(opt.time),
      period: normalizeText(opt.period),
    };
  });
};

const getScheduleOnlyFingerprint = (entry: OrderOperationEntry, order: Order): string => {
  const sched = (entry.appointment.scheduling || {}) as Record<string, unknown>;
  const deliveryMethod = entry.appointment.deliveryMethod ?? order.shipping?.deliveryMethod ?? 'delivery';
  return JSON.stringify({
    deliveryMethod: normalizeText(deliveryMethod),
    dateType: normalizeText(sched.dateType),
    date: normalizeText(sched.date),
    endDate: normalizeText(sched.endDate),
    type: normalizeText(sched.type),
    startTime: normalizeText(sched.startTime),
    endTime: normalizeText(sched.endTime),
    time: normalizeText(sched.time),
    period: normalizeText(sched.period),
    pendingScheduling: Boolean(sched.pendingScheduling),
    notInformed: Boolean(sched.notInformed),
    immediatePickup: Boolean(sched.immediatePickup),
    alternatives: normalizeAlternatives(sched),
  });
};

const getOperationFingerprint = (entry: OrderOperationEntry, order: Order): string => {
  const { appointment } = entry;
  const deliveryMethod = appointment.deliveryMethod ?? order.shipping?.deliveryMethod ?? 'delivery';
  const useCustomerAddress = appointment.useCustomerAddress ??
    (entry.index === 0 ? order.shipping?.useCustomerAddress !== false : true);
  const deliveryAddress = appointment.deliveryAddress ??
    (entry.index === 0 && order.shipping?.useCustomerAddress === false
      ? order.shipping?.deliveryAddress
      : undefined);
  const notices = appointment.notices || {};
  const itemIds = [...(appointment.itemIds || [])].map(normalizeText).sort();
  const itemQuantities = itemIds.map((id) => [id, Number(appointment.itemQuantities?.[id] ?? 0)]);

  return JSON.stringify({
    schedule: getScheduleOnlyFingerprint(entry, order),
    useCustomerAddress: Boolean(useCustomerAddress),
    address:
      deliveryMethod === 'delivery' && !useCustomerAddress
        ? normalizeAddressFingerprint(deliveryAddress)
        : deliveryMethod === 'delivery'
          ? normalizeAddressFingerprint(order.customerData?.fullAddress)
          : '',
    notices: {
      callBeforeDelivery: Boolean(notices.callBeforeDelivery),
      bringCardMachine: Boolean(notices.bringCardMachine),
      callOnArrival: Boolean(notices.callOnArrival),
    },
    items: itemQuantities,
  });
};

const getModality = (entry: OrderOperationEntry, order: Order): 'Entrega' | 'Retirada' =>
  (entry.appointment.deliveryMethod ?? order.shipping?.deliveryMethod) === 'pickup'
    ? 'Retirada'
    : 'Entrega';

/** Verifica se a venda já foi registrada ou editada há pelo menos 15 minutos. */
export function isOrderEligibleForScheduleEditAlert(
  previousOrder: Partial<Order> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!previousOrder) return false;
  if ((previousOrder.orderType ?? 'sale') !== 'sale') return false;
  if (String(previousOrder.status || '').trim().toLowerCase() === 'draft') return false;

  const referenceTimestamp = previousOrder.updatedAt || previousOrder.date;
  if (!referenceTimestamp) return false;
  const referenceMs = Date.parse(referenceTimestamp);
  if (!Number.isFinite(referenceMs)) return false;

  return nowMs - referenceMs >= SCHEDULE_EDIT_ALERT_MIN_AGE_MS;
}

/** Detecta quais operações tiveram o agendamento ou dados operacionais alterados. */
export function detectChangedScheduleOperations(
  previousOrder: Order,
  updatedOrder: Order,
): ChangedOperationEntry[] {
  const prevOperations = getOrderOperations(previousOrder);
  const nextOperations = getOrderOperations(updatedOrder);
  const changes: ChangedOperationEntry[] = [];

  const isSingleToSingle = prevOperations.length === 1 && nextOperations.length === 1;
  const prevById = new Map(prevOperations.map((entry) => [entry.id, entry]));
  const matchedPrevIds = new Set<string>();

  for (const nextEntry of nextOperations) {
    const prevEntry = prevById.get(nextEntry.id) ?? (isSingleToSingle ? prevOperations[0] : undefined);
    const modality = getModality(nextEntry, updatedOrder);
    const currentScheduleLabel = getOperationScheduleLabel(
      nextEntry,
      updatedOrder.shipping?.deliveryMethod,
    );

    if (!prevEntry) {
      changes.push({
        entry: nextEntry,
        reason: 'added',
        summary: 'Nova operação adicionada ao agendamento',
        currentScheduleLabel,
        modality,
      });
      continue;
    }

    matchedPrevIds.add(prevEntry.id);
    const prevFp = getOperationFingerprint(prevEntry, previousOrder);
    const nextFp = getOperationFingerprint(nextEntry, updatedOrder);

    if (prevFp !== nextFp) {
      const scheduleChanged =
        getScheduleOnlyFingerprint(prevEntry, previousOrder) !==
        getScheduleOnlyFingerprint(nextEntry, updatedOrder);
      const previousScheduleLabel = getOperationScheduleLabel(
        prevEntry,
        previousOrder.shipping?.deliveryMethod,
      );

      changes.push({
        entry: nextEntry,
        reason: 'updated',
        summary: scheduleChanged
          ? 'Agendamento da operação alterado'
          : 'Endereço, avisos ou itens da operação alterados',
        currentScheduleLabel,
        previousScheduleLabel: scheduleChanged ? previousScheduleLabel : undefined,
        modality,
      });
    }
  }

  for (const prevEntry of prevOperations) {
    if (matchedPrevIds.has(prevEntry.id)) continue;
    changes.push({
      entry: prevEntry,
      reason: 'removed',
      summary: 'Operação removida da programação',
      currentScheduleLabel: getOperationScheduleLabel(
        prevEntry,
        previousOrder.shipping?.deliveryMethod,
      ),
      modality: getModality(prevEntry, previousOrder),
    });
  }

  return changes;
}

/** Retorna as operações alteradas quando o modal de aviso de agendamento deve abrir. */
export function getScheduleEditAlertChanges(
  previousOrder: Order,
  updatedOrder: Order,
  nowMs: number = Date.now(),
): ChangedOperationEntry[] {
  if (!isOrderEligibleForScheduleEditAlert(previousOrder, nowMs)) return [];
  return detectChangedScheduleOperations(previousOrder, updatedOrder);
}
