import type Shipping from '../../types/Shipping.type';
import type Item from '../../types/items.type';
import type FullAddress from '../../types/fullAddress.type';
import { formatDate, stringifyFullAddress, stringifyFullAddressWithObservation, toTitleCase } from '../../utils/shared/formatters';
import { splitNoticeTags } from '../../utils/shared/noticeTags';
import { getAddressMapUrl } from '../../utils/order/orderDeliveryAddress';
import {
  BRING_CARD_MACHINE_NOTICE,
  DELIVERY_NOTICE_OPTIONS,
  RECEIVE_PAYMENT_NOTICE,
  hasPendingCardPaymentSelected,
  hasPendingPaymentSelected,
  normalizeNotice,
} from '@/pages/App/SalesOrder/components/steps/logisticsNoticeRules';

export interface ShippingDataProps {
  shipping: Shipping;
  isBudget?: boolean;
  itemsTotalValue?: number;
  routeUrl?: string;
  customerAddress?: FullAddress;
  isOperationInfo?: boolean;
  isSalesDocument?: boolean;
  isSale?: boolean;
  operationNumber?: number;
  legacyNoticeTags?: string[];
  orderItems?: Item[];
}

export type PrintedSchedule = Partial<Omit<Shipping['scheduling'], 'appointments'>>;
export type PrintedOperation = NonNullable<Shipping['scheduling']['appointments']>[number];

export interface PrintedOperationDetails {
  id: string;
  index: number;
  deliveryMethod: PrintedOperation['deliveryMethod'];
  mapsUrl: string;
  mainSchedule: string;
  alternatives: string[];
  addressText: string;
  addressFields: { label: string; value: string }[];
  isSameAsCustomerAddress: boolean;
  distance: number | undefined;
  durationMinutes: number | undefined;
  freightValue: number | undefined;
  notices: string[];
  items: Item[];
}

const formatSchedule = (schedule: PrintedSchedule) => {
  const date = schedule.dateType === 'range' && schedule.date && schedule.endDate
    ? `de ${formatDate(schedule.date)} até ${formatDate(schedule.endDate)}`
    : schedule.date
      ? formatDate(schedule.date)
      : 'Data não definida';
  const time = schedule.type === 'range' && schedule.startTime && schedule.endTime
    ? `${schedule.startTime} às ${schedule.endTime}`
    : schedule.startTime || schedule.time || 'Horário não definido';
  return `${date} · ${time}`;
};

const normalizeAddress = (address: FullAddress | undefined, includeObservation = true) =>
  (includeObservation
    ? stringifyFullAddressWithObservation(address)
    : stringifyFullAddress(address))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]/g, '');

const getOperationAddressFields = (address: FullAddress | undefined, includeObservation = true) => {
  const fields = [
    {
      label: 'Logradouro',
      value: [toTitleCase(address?.street || ''), address?.number].filter(Boolean).join(', ') ||
        address?.formattedAddress || stringifyFullAddress(address) || '—',
    },
    { label: 'Bairro', value: toTitleCase(address?.neighborhood || '') || '—' },
    {
      label: 'Cidade',
      value: [toTitleCase(address?.city || ''), address?.state?.trim().toLocaleUpperCase('pt-BR')]
        .filter(Boolean)
        .join(' - ') || '—',
    },
  ];
  const complement = toTitleCase(address?.complement || '').trim();
  if (complement) fields.splice(1, 0, { label: 'Complemento', value: complement });

  const observation = includeObservation ? address?.observation?.trim() : '';
  if (observation) fields.push({ label: 'Observações', value: observation });
  return fields;
};

/** Deriva endereços, agendamentos, avisos e itens normalizados para todas as operações de entrega/retirada. */
export function buildShippingOperationDetails({
  shipping,
  routeUrl,
  customerAddress,
  isOperationInfo,
  isSalesDocument,
  isSale = false,
  operationNumber,
  legacyNoticeTags = [],
  orderItems = [],
}: Pick<
  ShippingDataProps,
  | 'shipping'
  | 'routeUrl'
  | 'customerAddress'
  | 'isOperationInfo'
  | 'isSalesDocument'
  | 'isSale'
  | 'operationNumber'
  | 'legacyNoticeTags'
  | 'orderItems'
>): PrintedOperationDetails[] {
  const appointments = shipping.scheduling?.appointments || [];
  const customerAddressText = isOperationInfo
    ? stringifyFullAddress(customerAddress)
    : stringifyFullAddressWithObservation(customerAddress);
  const legacyOperation: PrintedOperation = {
    id: 'legacy-operation',
    itemIds: [],
    deliveryMethod: shipping.deliveryMethod,
    scheduling: shipping.scheduling,
    useCustomerAddress: shipping.useCustomerAddress,
    deliveryAddress: shipping.deliveryAddress,
    freightValue: shipping.value,
    distance: shipping.distance,
    durationMinutes: shipping.durationMinutes,
    notices: {
      callBeforeDelivery: shipping.callBeforeDelivery,
      bringCardMachine: shipping.bringCardMachine,
      callOnArrival: shipping.callOnArrival,
    },
  };
  const operations: PrintedOperation[] = appointments.length ? appointments : [legacyOperation];
  const operationCount = operations.length;

  return operations.map((operation, index) => {
    const deliveryMethod = operation.deliveryMethod ?? shipping.deliveryMethod;
    const isDelivery = deliveryMethod === 'delivery';
    const useCustomerAddress = operation.useCustomerAddress ?? shipping.useCustomerAddress !== false;
    const address = useCustomerAddress
      ? customerAddress || operation.deliveryAddress || shipping.deliveryAddress
      : operation.deliveryAddress || shipping.deliveryAddress;
    const addressText = !shipping.noAddress && isDelivery
      ? isOperationInfo
        ? stringifyFullAddress(address)
        : stringifyFullAddressWithObservation(address)
      : '';
    const mapsUrl = !shipping.noAddress && isDelivery
      ? getAddressMapUrl(address) || (operationCount === 1 ? routeUrl?.trim() || '' : '')
      : '';
    const usesCustomerAddress = useCustomerAddress || Boolean(
      addressText && normalizeAddress(address, !isOperationInfo) === normalizeAddress(customerAddress, !isOperationInfo)
    );
    const isSameAsCustomerAddress = Boolean(
      !shipping.noAddress && deliveryMethod === 'delivery' && customerAddressText && usesCustomerAddress
    );
    const schedule = operation.scheduling;
    const receivePaymentRequired = isSale && hasPendingPaymentSelected(operation.payments);
    const cardMachineRequired = isSale && hasPendingCardPaymentSelected(operation.payments);
    const showCardMachineNotice = cardMachineRequired || operation.notices?.bringCardMachine === true;
    const isImmediatePickup = deliveryMethod === 'pickup' && Boolean(schedule.immediatePickup);
    const mainSchedule = isImmediatePickup
      ? 'Retirada imediata'
      : schedule.pendingScheduling
        ? 'Agendamento pendente'
        : schedule.notInformed
          ? 'Programação não informada'
          : formatSchedule(schedule);
    const alternatives = schedule.pendingScheduling || isImmediatePickup || schedule.notInformed
      ? []
      : (schedule.alternatives || []).map((alternative) => formatSchedule(alternative));
    const notices = [
      ...((isSalesDocument && index === 0) || (isOperationInfo && (operationNumber ?? 1) === 1)
        ? legacyNoticeTags
        : []),
      ...(receivePaymentRequired ? [RECEIVE_PAYMENT_NOTICE] : []),
      ...DELIVERY_NOTICE_OPTIONS
        .filter((option) => option.field === 'bringCardMachine'
          ? showCardMachineNotice
          : operation.notices?.[option.field] === true)
        .map((option) => option.notice),
      ...splitNoticeTags(operation.notices?.instructions).filter((notice) =>
        (normalizeNotice(notice) !== normalizeNotice(RECEIVE_PAYMENT_NOTICE) || receivePaymentRequired) &&
        (normalizeNotice(notice) !== normalizeNotice(BRING_CARD_MACHINE_NOTICE) || showCardMachineNotice)
      ),
    ];
    const noticeByNormalizedText = new Map<string, string>();
    notices.forEach((notice) => {
      const normalized = notice.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
      if (normalized && !noticeByNormalizedText.has(normalized)) noticeByNormalizedText.set(normalized, notice.trim());
    });

    const operationItems = isSalesDocument
      ? operationCount === 1 && !(operation.itemIds || []).length
        ? orderItems
        : orderItems.flatMap((item) => {
            const itemId = item.orderItemId;
            if (!itemId || !(operation.itemIds || []).includes(itemId)) return [];
            return [{ ...item, quantity: operation.itemQuantities?.[itemId] ?? item.quantity }];
          })
      : [];

    return {
      id: operation.id || `operation-${index + 1}`,
      index,
      deliveryMethod,
      mapsUrl,
      mainSchedule,
      alternatives,
      addressText: addressText && !usesCustomerAddress ? addressText : '',
      addressFields: getOperationAddressFields(address, !isOperationInfo),
      isSameAsCustomerAddress,
      distance: operation.distance ?? (operationCount === 1 ? shipping.distance : undefined),
      durationMinutes: operation.durationMinutes ?? (operationCount === 1 ? shipping.durationMinutes : undefined),
      freightValue: operation.freightValue ?? (operationCount === 1 ? shipping.value : undefined),
      notices: [...noticeByNormalizedText.values()],
      items: operationItems,
    };
  });
}
