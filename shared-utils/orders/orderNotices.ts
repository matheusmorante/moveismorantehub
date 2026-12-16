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
  {
    field: 'callOnArrival',
    label: `${CALL_ON_ARRIVAL_NOTICE}?`,
    notice: CALL_ON_ARRIVAL_NOTICE,
  },
] as const;

export type DeliveryNoticeField = (typeof DELIVERY_NOTICE_OPTIONS)[number]['field'];

export interface OperationNoticesLike {
  callBeforeDelivery?: boolean;
  bringCardMachine?: boolean;
  callOnArrival?: boolean;
  instructions?: string;
}

const normalizeTag = (value: string): string => value.trim();

/** Normaliza texto de aviso preservando acentos para comparações locais. */
export const normalizeNotice = (notice: string): string => notice.trim().toLocaleLowerCase('pt-BR');

/** Normaliza texto de aviso sem acentos para deduplicação consistente. */
export const normalizeNoticeKey = (notice: string): string =>
  notice
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

const MANAGED_DELIVERY_NOTICE_BY_KEY = new Map<string, DeliveryNoticeField>(
  DELIVERY_NOTICE_OPTIONS.map((option) => [normalizeNoticeKey(option.notice), option.field]),
);

/**
 * Registros antigos usam ponto e vírgula ou marcador de lista; os novos usam
 * quebra de linha para preservar ponto e vírgula dentro de um mesmo aviso.
 */
export const splitNoticeTags = (value?: unknown): string[] => {
  if (typeof value !== 'string' || !value) return [];
  const separator = value.includes('\n') ? /\r?\n|•/ : /[;•]/;
  return value.split(separator).map(normalizeTag).filter(Boolean);
};

/** Une tags de aviso usando quebra de linha no formato padrão atual. */
export const joinNoticeTags = (tags: readonly string[]): string =>
  tags.map(normalizeTag).filter(Boolean).join('\n');

/** Remove as 3 tags gerenciadas pelos rádios para manter somente observações livres. */
export const stripManagedDeliveryNotices = (value?: unknown): string => {
  const custom = splitNoticeTags(value).filter(
    (tag) => !MANAGED_DELIVERY_NOTICE_BY_KEY.has(normalizeNoticeKey(tag)),
  );
  return joinNoticeTags(custom);
};

/**
 * Sincroniza as opções booleanas (Ligar antes, Máquina de cartão, Ligar ao chegar)
 * com as instruções livres de uma operação ou assistência.
 */
export const syncManagedOperationNotices = (
  notices: OperationNoticesLike = {},
  cardMachineRequired = false,
): {
  selectedNoticeLabels: string[];
  customInstructions: string[];
  instructionsValue: string;
} => {
  const selectedNoticeLabels = DELIVERY_NOTICE_OPTIONS.filter(
    (option) =>
      notices[option.field] === true ||
      (option.field === 'bringCardMachine' && cardMachineRequired),
  ).map((option) => option.notice);

  const customInstructions = splitNoticeTags(notices.instructions).filter(
    (instruction) => !MANAGED_DELIVERY_NOTICE_BY_KEY.has(normalizeNoticeKey(instruction)),
  );

  return {
    selectedNoticeLabels,
    customInstructions,
    instructionsValue: joinNoticeTags([...selectedNoticeLabels, ...customInstructions]),
  };
};

/**
 * Hidrata o objeto `notices` a partir de registros legados que possuíam apenas
 * `observation` e/ou flags na raiz de `shipping`.
 */
export const hydrateOperationNoticesFromObservation = (
  rawObservation?: unknown,
  existingNotices?: OperationNoticesLike,
  shippingFlags?: Pick<
    OperationNoticesLike,
    'callBeforeDelivery' | 'bringCardMachine' | 'callOnArrival'
  >,
): OperationNoticesLike => {
  const observationTags = splitNoticeTags(rawObservation);
  const observationKeys = new Set(observationTags.map(normalizeNoticeKey));

  const resolveFlag = (field: DeliveryNoticeField, noticeText: string): boolean | undefined => {
    if (typeof existingNotices?.[field] === 'boolean') return existingNotices[field];
    if (typeof shippingFlags?.[field] === 'boolean') return shippingFlags[field];
    if (observationKeys.has(normalizeNoticeKey(noticeText))) return true;
    return undefined;
  };

  const merged: OperationNoticesLike = {
    callBeforeDelivery: resolveFlag('callBeforeDelivery', CALL_BEFORE_DELIVERY_NOTICE),
    bringCardMachine: resolveFlag('bringCardMachine', BRING_CARD_MACHINE_NOTICE),
    callOnArrival: resolveFlag('callOnArrival', CALL_ON_ARRIVAL_NOTICE),
  };

  const seen = new Set<string>();
  const combinedCustom = [...splitNoticeTags(existingNotices?.instructions), ...observationTags].filter(
    (tag) => {
      const key = normalizeNoticeKey(tag);
      if (!key || MANAGED_DELIVERY_NOTICE_BY_KEY.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  );

  const synced = syncManagedOperationNotices({
    ...merged,
    instructions: joinNoticeTags(combinedCustom),
  });

  return {
    ...merged,
    instructions: synced.instructionsValue,
  };
};

const isManagedNoticeDisabled = (
  notice: string,
  sources: Array<OperationNoticesLike | undefined>,
): boolean => {
  const field = MANAGED_DELIVERY_NOTICE_BY_KEY.get(normalizeNoticeKey(notice));
  if (!field) return false;
  return (
    sources.some((source) => source?.[field] === false) &&
    !sources.some((source) => source?.[field] === true)
  );
};

/**
 * Extrai e deduplica os avisos importantes de um pedido (venda, assistência ou
 * operação projetada), combinando `observation`, flags booleanas e `instructions`.
 */
export const collectOrderImportantNotices = (order: unknown): string[] => {
  if (!order || typeof order !== 'object') return [];
  const rawOrder = order as Record<string, any>;
  const data =
    rawOrder.order_data && typeof rawOrder.order_data === 'object'
      ? (rawOrder.order_data as Record<string, any>)
      : rawOrder;
  const shipping = (data.shipping || rawOrder.shipping || {}) as Record<string, any>;
  const operationNotices = (shipping.operationNotices || shipping.notices) as
    | OperationNoticesLike
    | undefined;
  const appointments = Array.isArray(shipping.scheduling?.appointments)
    ? (shipping.scheduling.appointments as Array<{ notices?: OperationNoticesLike }>)
    : [];

  const noticeSources: Array<OperationNoticesLike | undefined> = [
    operationNotices,
    shipping as OperationNoticesLike,
    ...appointments.map((appointment) => appointment?.notices).filter(Boolean),
  ];

  const orderObservationCandidates = [
    rawOrder.observation,
    data.observation,
    rawOrder.observations,
    data.observations,
    rawOrder.notes,
    data.notes,
  ];

  const instructionCandidates = [
    shipping.notes,
    shipping.instructions,
    data.deliveryNotes,
    operationNotices?.instructions,
    ...appointments.map((appointment) => appointment?.notices?.instructions),
  ];

  const collected: string[] = [];

  for (const raw of orderObservationCandidates) {
    for (const tag of splitNoticeTags(raw)) {
      if (!isManagedNoticeDisabled(tag, noticeSources)) {
        collected.push(tag);
      }
    }
  }

  for (const source of noticeSources) {
    if (!source) continue;
    for (const option of DELIVERY_NOTICE_OPTIONS) {
      if (source[option.field] === true) {
        collected.push(option.notice);
      }
    }
  }

  for (const raw of instructionCandidates) {
    for (const tag of splitNoticeTags(raw)) {
      if (!isManagedNoticeDisabled(tag, noticeSources)) {
        collected.push(tag);
      }
    }
  }

  const unique = new Map<string, string>();
  for (const tag of collected) {
    const key = normalizeNoticeKey(tag);
    if (key && !unique.has(key)) {
      unique.set(key, tag.trim());
    }
  }

  return [...unique.values()];
};
