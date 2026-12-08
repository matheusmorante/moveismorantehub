export type DeliveryChecklistItem = { id: string; label: string };

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * O pedido pode trazer os mesmos itens tanto em `order_data.items` quanto em
 * `order.items`. Usamos a lista interna como fonte principal e removemos
 * repetições antes de montar o checklist.
 */
const collectOrderItems = (order: any): any[] => {
  const data = order?.order_data || order || {};
  const dataItems = Array.isArray(data.items) ? data.items : [];
  const orderItems = Array.isArray(order?.items) ? order.items : [];
  const primaryItems = dataItems.length > 0 ? dataItems : orderItems;
  const assistanceItems = Array.isArray(data.assistanceItems) ? data.assistanceItems : [];
  const uniqueItems = new Map<string, any>();

  [...primaryItems, ...assistanceItems].forEach((item, index) => {
    const productId =
      item?.id || item?.product_id || item?.productId || item?.variation_id || item?.variationId;
    const name = normalize(item?.description || item?.name || item?.title);
    const quantity = Number(item?.quantity || item?.qty || 1);
    const key = productId
      ? `id:${productId}`
      : `item:${name}|${quantity}|${String(item?.volumes || '')}`;

    if (!uniqueItems.has(key)) uniqueItems.set(key, item || { description: `Item ${index + 1}` });
  });

  return [...uniqueItems.values()];
};

const collectRawNotes = (order: any): string => {
  const data = order?.order_data || order || {};
  const shipping = data?.shipping || order?.shipping || {};
  const address = shipping?.deliveryAddress || shipping?.address || {};
  const customer = data?.customerData || order?.customerData || {};
  return [
    order?.observation,
    order?.observations,
    order?.notes,
    data.observation,
    data.observations,
    data.notes,
    shipping.observation,
    shipping.observations,
    shipping.notes,
    shipping.deliveryObservation,
    shipping.operationNotices?.instructions,
    shipping.notices?.instructions,
    address.observation,
    address.notes,
    customer.observation,
    customer.notes,
  ]
    .filter(Boolean)
    .join(' ');
};

const extractCallAdvanceTime = (rawText: string): string | null => {
  if (!rawText) return null;
  // Procura padrões de tempo antes da entrega (ex: "30 min antes", "1 hora antes", "15 minutos antes")
  const match =
    rawText.match(
      /(\d+\s*(?:minutos?|mins?|m\b|horas?|hrs?|h\b))\s*(?:antes|de anteced[eê]ncia)/i
    ) ||
    rawText.match(/(?:com|em|de)\s*(\d+\s*(?:minutos?|mins?|m\b|horas?|hrs?|h\b))\s*antes/i) ||
    rawText.match(/(\d+)\s*(?:minutos?|mins?|m\b|horas?|hrs?|h\b)\s*antes/i);
  if (match && match[1]) {
    let t = match[1].trim();
    if (/^\d+\s*m$/i.test(t) || /^\d+\s*min$/i.test(t)) {
      t = t.replace(/\D/g, '') + ' minutos';
    } else if (/^\d+\s*h$/i.test(t)) {
      t = t.replace(/\D/g, '') + ' hora(s)';
    }
    return t;
  }
  return null;
};

const isTruthy = (value: unknown): boolean =>
  value === true || value === 'true' || value === 1 || value === '1';

const getPendingCardInfo = (
  order: any
): { hasPending: boolean; methods: string[]; pendingAmount: number } => {
  const data = order?.order_data || order || {};
  const operationId = order?.scheduleAppointment?.appointmentId;
  const sourceData = order?._sourceOrderData || data;
  const appointments = sourceData?.shipping?.scheduling?.appointments;
  const operation = operationId && Array.isArray(appointments)
    ? appointments.find((entry: any) => String(entry?.id) === String(operationId))
    : undefined;
  const payments = Array.isArray(operation?.payments)
    ? operation.payments
    : Array.isArray(data.payments)
      ? data.payments
      : Array.isArray(order?.payments)
        ? order.payments
        : [];
  let pendingAmount = 0;
  const methodsFound: string[] = [];

  payments.forEach((payment: any) => {
    const method = normalize(payment.method || payment.paymentMethod || payment.type);
    const status = normalize(payment.status || payment.paymentStatus);
    const amount = Number(payment.amount || payment.value || 0);

    const isCard = /credito|debito|cartao|credit|debit/.test(method);
    const isPending =
      /pendente|pending|a receber|aguardando/.test(status) ||
      (!/pago|recebido|concluido|aprovado/.test(status) && status.length > 0);

    if (isCard && isPending) {
      methodsFound.push(String(payment.method || payment.paymentMethod || 'Cartão').trim());
      if (amount > 0) pendingAmount += amount;
    }
  });

  if (methodsFound.length === 0 && payments.length === 0) {
    const fallbackMethod = normalize(
      data.paymentMethod || data.payment_method || order?.paymentMethod || order?.payment_method
    );
    const orderStatus = normalize(data.status || order?.status);
    if (
      /credito|debito|cartao/.test(fallbackMethod) &&
      !/pago|recebido|concluido/.test(orderStatus)
    ) {
      methodsFound.push(
        String(
          data.paymentMethod ||
            data.payment_method ||
            order?.paymentMethod ||
            order?.payment_method ||
            'Cartão'
        ).trim()
      );
      pendingAmount = Number(data.total || order?.total || 0);
    }
  }

  const uniqueMethods = [...new Set(methodsFound)];
  return {
    hasPending: uniqueMethods.length > 0,
    methods: uniqueMethods,
    pendingAmount,
  };
};

const hasCardMachineRequired = (
  order: any,
  rawNotes: string,
  cardInfo: { hasPending: boolean }
): boolean => {
  const data = order?.order_data || order || {};
  const shipping = data?.shipping || order?.shipping || {};
  const operationNotices = shipping?.operationNotices || shipping?.notices;

  // New sales use each appointment's payments; legacy orders keep their shared order-level list.
  if (cardInfo?.hasPending) return true;
  if (typeof operationNotices?.bringCardMachine === 'boolean') {
    return operationNotices.bringCardMachine;
  }

  const flag =
    isTruthy(shipping?.bringCardMachine) ||
    isTruthy(shipping?.bring_card_machine) ||
    isTruthy(shipping?.takeCardMachine) ||
    isTruthy(shipping?.needCardMachine) ||
    isTruthy(shipping?.cardMachine) ||
    isTruthy(data?.bringCardMachine) ||
    isTruthy(data?.bring_card_machine) ||
    isTruthy(order?.bringCardMachine) ||
    isTruthy(order?.bring_card_machine);

  if (flag) return true;

  const normalizedNotes = normalize(rawNotes);
  return /levar m[aá]quina de cart[aã]o|maquininha de cart[aã]o|levar maquina/i.test(normalizedNotes);
};

const hasCallBeforeLeavingRequired = (order: any, rawNotes: string): boolean => {
  const data = order?.order_data || order || {};
  const shipping = data?.shipping || order?.shipping || {};
  const operationNotices = shipping?.operationNotices || shipping?.notices;
  if (typeof operationNotices?.callBeforeDelivery === 'boolean') {
    return operationNotices.callBeforeDelivery;
  }

  const flag =
    isTruthy(shipping?.callBeforeDelivery) ||
    isTruthy(shipping?.call_before_delivery) ||
    isTruthy(shipping?.callBeforeLeaving) ||
    isTruthy(shipping?.call_before_leaving) ||
    isTruthy(shipping?.callBefore) ||
    isTruthy(data?.callBeforeDelivery) ||
    isTruthy(data?.call_before_delivery) ||
    isTruthy(data?.callBeforeLeaving) ||
    isTruthy(order?.callBeforeDelivery) ||
    isTruthy(order?.callBeforeLeaving);

  if (flag) return true;
  if (extractCallAdvanceTime(rawNotes)) return true;

  const normalizedNotes = normalize(rawNotes);
  return /(?:ligar|avisar|chamar|whatsapp|msg|mensagem).{0,30}antes/i.test(normalizedNotes);
};

const checkHoleSawRequirement = (
  order: any,
  rawNotes: string
): { needed: boolean; detail?: string } => {
  const normalizedNotes = normalize(rawNotes);
  if (/serra[ -]?copo|cerra[ -]?copo/.test(normalizedNotes)) {
    return { needed: true, detail: 'solicitado nas observações' };
  }

  const items = collectOrderItems(order);

  for (const item of items) {
    const desc = normalize(
      [item.description, item.name, item.handlingType, item.observation, item.notes]
        .filter(Boolean)
        .join(' ')
    );

    if (/serra[ -]?copo|cerra[ -]?copo/.test(desc)) {
      return { needed: true, detail: String(item.description || item.name || 'item do pedido') };
    }
    if (/passa[ -]?fio|passa fio|recorte/.test(desc)) {
      return {
        needed: true,
        detail: `recorte/passa-fio (${item.description || item.name || 'item'})`,
      };
    }
  }

  return { needed: false };
};

export const buildDeliveryChecklist = (order: any): DeliveryChecklistItem[] => {
  const rawNotes = collectRawNotes(order);
  const itemsList = collectOrderItems(order);

  const checklist: DeliveryChecklistItem[] = [];

  // 1. Checkbox individual para cada item/volume que precisa ser carregado
  if (itemsList.length > 0) {
    itemsList.forEach((it, idx) => {
      const qty = Number(it.quantity || it.qty || 1);
      const name = String(it.description || it.name || it.title || `Item ${idx + 1}`).trim();
      const qtyText = qty > 1 ? `${qty}x ` : '';
      const volText = it.volumes ? ` (${it.volumes} vol)` : '';

      checklist.push({
        id: `item_${it.id || idx}_${name.slice(0, 12)}`,
        label: `Carregado: ${qtyText}${name}${volText}`,
      });
    });
  } else {
    checklist.push({
      id: 'loaded',
      label: 'Conferir e carregar os itens do pedido',
    });
  }

  // 2. Máquina de Cartão se marcado em logística, pendente ou solicitado em observações
  const cardInfo = getPendingCardInfo(order);
  if (hasCardMachineRequired(order, rawNotes, cardInfo)) {
    checklist.push({
      id: 'card_machine',
      label: 'Carregado: Máquina de cartão',
    });
  }

  // 3. Ligar antes de sair se marcado em logística ou solicitado em observações
  if (hasCallBeforeLeavingRequired(order, rawNotes)) {
    const advanceTime = extractCallAdvanceTime(rawNotes);
    const label = advanceTime
      ? `Ligar antes de sair (${advanceTime} de antecedência)`
      : 'Ligar antes de sair';
    checklist.push({ id: 'call_customer', label });
  }

  // 4. Serra-copo se mencionado nos itens ou observações
  const holeSaw = checkHoleSawRequirement(order, rawNotes);
  if (holeSaw.needed) {
    checklist.push({
      id: 'hole_saw',
      label: holeSaw.detail
        ? `Levar serra-copo — ${holeSaw.detail}`
        : 'Levar serra-copo para recortes / montagem',
    });
  }

  return checklist;
};
