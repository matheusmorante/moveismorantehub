import { splitNoticeTags, joinNoticeTags } from '@/pages/utils/shared/noticeTags';
import { requiresAssemblyResponsible } from '../../../../../../../shared-utils/commercialOrderRules';
import { canAssignPaymentToOperation } from './operationPaymentAssignments';
import type { Payment } from '../../../../types/payments.type';

export const CALL_BEFORE_DELIVERY_NOTICE = 'Ligar antes da entrega';
export const BRING_CARD_MACHINE_NOTICE = 'Levar máquina de cartão';
export const CALL_ON_ARRIVAL_NOTICE = 'Ligar ao chegar';
export const RECEIVE_PAYMENT_NOTICE = 'Receber pagamento';

export const DELIVERY_NOTICE_OPTIONS = [
  {
    field: 'callBeforeDelivery',
    label: `${CALL_BEFORE_DELIVERY_NOTICE}?`,
    notice: CALL_BEFORE_DELIVERY_NOTICE,
  },
  {
    field: 'bringCardMachine',
    label: `${BRING_CARD_MACHINE_NOTICE}?`,
    notice: BRING_CARD_MACHINE_NOTICE,
  },
  { field: 'callOnArrival', label: `${CALL_ON_ARRIVAL_NOTICE}?`, notice: CALL_ON_ARRIVAL_NOTICE },
] as const;

export type DeliveryNoticeField = (typeof DELIVERY_NOTICE_OPTIONS)[number]['field'];

export const normalizeNotice = (notice: string) => notice.trim().toLocaleLowerCase('pt-BR');

const SERVICE_TOOLS_NOTICE_PREFIX = 'Verificar se as ferramentas para este serviço estão carregadas:';

export const syncServiceToolNotices = (
  rawInstructions: string | undefined,
  serviceNames: readonly string[]
): { nextInstructions: string; changed: boolean } => {
  const managedPrefix = normalizeNotice(SERVICE_TOOLS_NOTICE_PREFIX);
  const customInstructions = splitNoticeTags(rawInstructions)
    .filter((instruction) => !normalizeNotice(instruction).startsWith(managedPrefix));
  const uniqueServiceNames = [...new Map(
    serviceNames
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => [normalizeNotice(name), name] as const)
  ).values()];
  const generatedNotices = uniqueServiceNames.map(
    (name) => `${SERVICE_TOOLS_NOTICE_PREFIX} ${name}`
  );
  const nextInstructions = joinNoticeTags([...customInstructions, ...generatedNotices]);

  return {
    nextInstructions,
    changed: nextInstructions !== (rawInstructions || ''),
  };
};

export const ASSEMBLY_RESPONSIBLE_NOTICES = {
  'Nossa equipe': 'Montagem na entrega - pela nossa equipe',
  'Montador terceirizado': 'Montagem na entrega - por montador terceirizado',
} as const;

export const hasPendingCardOnDelivery = (
  orderType: string,
  deliveryMethod: string,
  payments: Array<{ method?: string; status?: string }>
) =>
  orderType === 'sale' &&
  deliveryMethod === 'delivery' &&
  payments.some(
    ({ method, status }) =>
      status === 'Pendente' &&
      (method === 'Cartão de Débito' || Boolean(method?.startsWith('Cartão de Crédito')))
  );

export const hasPendingPaymentSelected = (payments: Payment[] = []) =>
  payments.some(canAssignPaymentToOperation);

export const hasPendingCardPaymentSelected = (payments: Payment[] = []) =>
  payments.some((payment) => {
    if (!canAssignPaymentToOperation(payment)) return false;

    const normalizedMethod = (payment.method || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLocaleLowerCase('pt-BR');
    return normalizedMethod === 'cartao de debito' || normalizedMethod.startsWith('cartao de credito');
  });

export const syncReceivePaymentNoticeInstruction = (
  notices: {
    callBeforeDelivery?: boolean;
    bringCardMachine?: boolean;
    callOnArrival?: boolean;
    instructions?: string;
  } | undefined,
  pendingPaymentSelected: boolean,
) => {
  const currentInstructions = splitNoticeTags(notices?.instructions);
  const receivePaymentNotice = normalizeNotice(RECEIVE_PAYMENT_NOTICE);
  const hasReceivePaymentNotice = currentInstructions.some(
    (instruction) => normalizeNotice(instruction) === receivePaymentNotice,
  );

  if (hasReceivePaymentNotice === pendingPaymentSelected) return { notices, changed: false };

  const nextInstructions = pendingPaymentSelected
    ? [...currentInstructions, RECEIVE_PAYMENT_NOTICE]
    : currentInstructions.filter((instruction) => normalizeNotice(instruction) !== receivePaymentNotice);

  return {
    notices: { ...notices, instructions: joinNoticeTags(nextInstructions) },
    changed: true,
  };
};

export const syncCardMachineNoticeInstruction = (
  notices: {
    callBeforeDelivery?: boolean;
    bringCardMachine?: boolean;
    callOnArrival?: boolean;
    instructions?: string;
  } | undefined,
  cardPaymentSelected: boolean,
) => {
  const currentInstructions = splitNoticeTags(notices?.instructions);
  const machineNotice = normalizeNotice(BRING_CARD_MACHINE_NOTICE);
  const hasMachineNotice = currentInstructions.some((instruction) => normalizeNotice(instruction) === machineNotice);
  const shouldShow = cardPaymentSelected || notices?.bringCardMachine === true;

  if (hasMachineNotice === shouldShow) return { notices, changed: false };

  const nextInstructions = shouldShow
    ? [BRING_CARD_MACHINE_NOTICE, ...currentInstructions]
    : currentInstructions.filter((instruction) => normalizeNotice(instruction) !== machineNotice);

  return {
    notices: { ...notices, instructions: joinNoticeTags(nextInstructions) },
    changed: true,
  };
};

export const syncOperationPaymentNotices = (
  notices: {
    callBeforeDelivery?: boolean;
    bringCardMachine?: boolean;
    callOnArrival?: boolean;
    instructions?: string;
  } | undefined,
  payments: Payment[] = [],
) => {
  const receivePaymentSync = syncReceivePaymentNoticeInstruction(
    notices,
    hasPendingPaymentSelected(payments),
  );
  const cardMachineSync = syncCardMachineNoticeInstruction(
    receivePaymentSync.notices ?? notices,
    hasPendingCardPaymentSelected(payments),
  );

  return {
    notices: cardMachineSync.notices ?? receivePaymentSync.notices ?? notices,
    changed: receivePaymentSync.changed || cardMachineSync.changed,
  };
};

export interface SyncNoticesParams {
  rawObservation: string;
  isSaleDelivery: boolean;
  shipping: Record<string, any>;
  items: Array<{ orderItemId?: string; handlingType?: string; assemblyResponsible?: string }>;
}

export const syncDeliveryAndAssemblyNotices = ({
  rawObservation,
  isSaleDelivery,
  shipping,
  items,
}: SyncNoticesParams): { nextObservation: string; changed: boolean } => {
  let notices = splitNoticeTags(rawObservation);
  let noticesChanged = false;

  // These tags represented order-wide radio fields in older sales orders.
  // Their values now live on each operation, so keep only general notes here.
  for (const option of DELIVERY_NOTICE_OPTIONS) {
    if (notices.some((notice) => normalizeNotice(notice) === normalizeNotice(option.notice))) {
      notices = notices.filter(
        (notice) => normalizeNotice(notice) !== normalizeNotice(option.notice)
      );
      noticesChanged = true;
    }
  }

  const appointments = shipping.scheduling?.appointments;
  const assemblyItems: Array<{ handlingType?: string; assemblyResponsible?: string; deliveryMethod?: string }> =
    Array.isArray(appointments) && appointments.length > 0
      ? appointments.flatMap((appointment: any) =>
          (appointment.itemIds || []).flatMap((id: string) => {
            const item = items.find((entry) => entry.orderItemId === id);
            if (!item) return [];
            const handling = appointment.itemHandlings === undefined ? item : appointment.itemHandlings[id];
            return handling ? [{ ...handling, deliveryMethod: appointment.deliveryMethod || shipping.deliveryMethod }] : [];
          })
        )
      : items.map((item) => ({ ...item, deliveryMethod: shipping.deliveryMethod }));
  const assemblyNotices = new Set(
    isSaleDelivery
      ? assemblyItems.flatMap((item) => {
          if (!requiresAssemblyResponsible(item.handlingType, item.deliveryMethod)) {
            return [];
          }
          if (item.assemblyResponsible === 'Nossa equipe') {
            return [ASSEMBLY_RESPONSIBLE_NOTICES['Nossa equipe']];
          }
          if (item.assemblyResponsible === 'Montador terceirizado') {
            return [ASSEMBLY_RESPONSIBLE_NOTICES['Montador terceirizado']];
          }
          return [];
        })
      : []
  );

  for (const managedNotice of Object.values(ASSEMBLY_RESPONSIBLE_NOTICES)) {
    const noticeIndex = notices.findIndex(
      (notice) => normalizeNotice(notice) === normalizeNotice(managedNotice)
    );
    const shouldShowNotice = assemblyNotices.has(managedNotice);

    if (shouldShowNotice && noticeIndex === -1) {
      notices = [...notices, managedNotice];
      noticesChanged = true;
    } else if (shouldShowNotice && notices[noticeIndex] !== managedNotice) {
      notices[noticeIndex] = managedNotice;
      noticesChanged = true;
    } else if (!shouldShowNotice && noticeIndex !== -1) {
      notices = notices.filter(
        (notice) => normalizeNotice(notice) !== normalizeNotice(managedNotice)
      );
      noticesChanged = true;
    }
  }

  return {
    nextObservation: noticesChanged ? joinNoticeTags(notices) : rawObservation,
    changed: noticesChanged,
  };
};
