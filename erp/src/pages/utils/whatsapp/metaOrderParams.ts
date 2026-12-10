import Order from '../../types/order.type';
import {
  stringifyFullAddressWithObservation,
  formatDate,
  formatCurrency,
} from '../shared/formatters';
import { calcItemTotalValue, calcPaymentTotalValue } from '../sales/calculations';
import { getEffectiveOrderDeliveryAddress } from '../orderDeliveryAddress';
import { cleanOrderConfirmationText } from './orderConfirmationText';
import { getItemsForOperation } from './orderOperationsMessageBlocks';

/**
 * Monta e sanitiza os parâmetros para modelos de mensagem (Templates) da Meta Cloud API.
 * Em conformidade estrita com o Erro 132018 da Meta:
 * Parâmetros de texto NÃO podem conter quebras de linha (\n ou \r), tabs (\t) nem 4 ou mais espaços.
 */
export const buildOrderMetaTemplateParams = (order: Order, config?: any): string[] => {
  const customer = order.customerData;
  const sched = order.shipping?.scheduling;
  const isPendingScheduling = Boolean(sched?.pendingScheduling);

  let date = 'A confirmar';
  if (isPendingScheduling) {
    date = 'A combinar';
  } else if (sched?.dateType === 'range' && sched?.endDate) {
    date = `de ${formatDate(sched.date)} até ${formatDate(sched.endDate)}`;
  } else if (sched?.date) {
    const formatted = formatDate(sched.date);
    date = formatted !== '-' ? formatted : 'A confirmar';
  }

  let time = 'A combinar';
  if (isPendingScheduling) {
    time = 'A combinar';
  } else if (sched) {
    if (sched.notInformed) {
      time = 'Não informado';
    } else if (
      sched.type === 'range' &&
      sched.startTime?.trim() &&
      sched.endTime?.trim() &&
      sched.startTime.trim() !== 'às'
    ) {
      time = `${sched.startTime.trim()} às ${sched.endTime.trim()}`;
    } else if (sched.startTime?.trim() && sched.startTime.trim() !== 'às') {
      time = sched.startTime.trim();
    } else if (sched.time?.trim() && sched.time.trim() !== 'às') {
      time = sched.time.trim();
    }
  }

  const isPickup = order.shipping?.deliveryMethod === 'pickup';
  const actionType = isPickup ? 'retirada' : 'entrega';

  // Lista de itens formatada com pipe ' | ' para atributos (idêntico ao wa.me) e ' • ' entre múltiplos itens (sem \n)
  const formatItem = (item: Order['items'][number]) => {
    const totalVal = calcItemTotalValue(item);
    const obs = item.observation?.trim() ? ` - ${item.observation.trim()}` : '';
    const valStr = totalVal > 0 ? ` | ${formatCurrency(totalVal)}` : '';
    return `${item.description}${obs} | ${item.quantity} UN${valStr}`;
  };
  const appointments = order.shipping?.scheduling?.appointments || [];
  const itemsList = appointments.length > 1
    ? (() => {
        const counts = appointments.reduce(
          (result, appointment) => {
            if ((appointment.deliveryMethod ?? order.shipping.deliveryMethod) === 'pickup') result.pickup += 1;
            else result.delivery += 1;
            return result;
          },
          { delivery: 0, pickup: 0 },
        );
        const positions = { delivery: 0, pickup: 0 };
        const groups = appointments.map((appointment, index) => {
          const method = appointment.deliveryMethod ?? order.shipping.deliveryMethod ?? 'delivery';
          const isPickupOperation = method === 'pickup';
          const methodKey = isPickupOperation ? 'pickup' : 'delivery';
          positions[methodKey] += 1;
          const methodLabel = isPickupOperation ? 'Retirada' : 'Entrega';
          const ordinal = counts[methodKey] > 1 ? ` ${positions[methodKey]}` : '';
          const items = getItemsForOperation(order, appointment, appointments.length).map(formatItem);
          const freightValue = appointment.freightValue ?? (index === 0 ? order.shipping.value : 0);
          if (freightValue > 0) items.push(`Frete: ${formatCurrency(freightValue)}`);
          return `${methodLabel}${ordinal}: ${items.join(' • ') || 'Nenhum item atribuído'}`;
        });
        return [`Itens por operação: ${groups.join(' | ')}`];
      })()
    : (order.items || []).map(formatItem);
  if (appointments.length <= 1 && order.shipping?.value && order.shipping.value > 0) {
    itemsList.push(`Frete: ${formatCurrency(order.shipping.value)}`);
  }
  const operationPrefix = order.operationContext
    ? `Operação ${order.operationContext.operationNumber}/${order.operationContext.operationCount} · `
    : '';
  const itemsBlock = `${operationPrefix}${itemsList.length > 0 ? itemsList.join(' • ') : 'Produtos do pedido'}`;

  const addressStr = order.shipping?.noAddress
    ? isPickup
      ? 'Retirada em loja'
      : 'Não informado'
    : order.operationContext && order.shipping?.deliveryMethod === 'delivery'
      ? order.shipping.useCustomerAddress !== false
        ? 'No mesmo endereço do cliente'
        : stringifyFullAddressWithObservation(getEffectiveOrderDeliveryAddress(order))
      : stringifyFullAddressWithObservation(customer?.fullAddress);

  const cleanTotalVal = (order.paymentsSummary?.totalOrderValue || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  // Lista de pagamentos formatada com pipe ' | ' e status (idêntico ao wa.me) e ' • ' entre múltiplos pagamentos
  const paymentsList = (order.payments || []).map((p) => {
    const totalVal = calcPaymentTotalValue(p);
    const valStr = totalVal > 0 ? ` | ${formatCurrency(totalVal)}` : '';
    const statusStr = p.status ? ` | Status: ${p.status}` : '';
    return `${p.method || 'Pagamento'}${valStr}${statusStr}`;
  });
  const paymentsStr = paymentsList.length > 0 ? paymentsList.join(' • ') : 'Não informado';

  const cleanParam = (val: unknown): string => {
    return (
      cleanOrderConfirmationText(String(val ?? ''))
        .replace(/[\r\n\t]+/g, ' • ')
        .replace(/\s{2,}/g, ' ')
        .trim() || '-'
    );
  };

  const varCount =
    typeof config?.templateVariableCount === 'number' ? config.templateVariableCount : 7;

  if (varCount === 0) return [];

  // Se o modelo configurado tiver 8 variáveis (padrão com tipo dinâmico 'entrega' ou 'retirada'):
  // {{1}}: Nome do Cliente
  // {{2}}: Tipo ('entrega' ou 'retirada')
  // {{3}}: Data
  // {{4}}: Horário
  // {{5}}: Endereço
  // {{6}}: Itens
  // {{7}}: Valor Total
  // {{8}}: Pagamento
  if (varCount >= 8) {
    const params8 = [
      customer?.fullName || 'Cliente',
      actionType,
      date || 'A confirmar',
      time || 'A combinar',
      addressStr || 'Não informado',
      itemsBlock,
      cleanTotalVal || '0,00',
      paymentsStr,
    ].map(cleanParam);
    return params8.slice(0, varCount);
  }

  // Modelos com 7 variáveis ou menos (legado):
  // {{1}}: Nome
  // {{2}}: Data
  // {{3}}: Horário
  // {{4}}: Endereço
  // {{5}}: Itens
  // {{6}}: Valor Total
  // {{7}}: Pagamento
  const legacyParams = [
    customer?.fullName || 'Cliente',
    date || 'A confirmar',
    time || 'A combinar',
    addressStr || 'Não informado',
    itemsBlock,
    cleanTotalVal || '0,00',
    paymentsStr,
  ].map(cleanParam);

  return legacyParams.slice(0, varCount);
};
