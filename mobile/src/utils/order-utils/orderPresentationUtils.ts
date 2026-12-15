/** Formatação de código, totais monetários, status de cancelamento e texto em pedidos mobile. */

export const formatOrderCode = (order: any): string => {
  if (!order) return '—';
  const data = order?.order_data || order || {};
  const rawValue =
    data.orderIndex ??
    order.orderIndex ??
    order.order_index ??
    data.order_index ??
    order.order_number ??
    data.order_number ??
    order.orderNumber ??
    data.orderNumber;

  if (rawValue == null || rawValue === '') return '—';

  const valStr = String(rawValue).trim();
  const numVal = Number(valStr);
  if (!isNaN(numVal) && numVal > 0 && numVal <= 999999) {
    return String(numVal).padStart(6, '0');
  }

  if (valStr.includes('-') || valStr.length > 20) {
    return '—';
  }

  return valStr;
};

export const getOrderTotalValue = (item: any): number => {
  if (!item) return 0;
  const orderData = item.order_data || {};

  if (
    orderData.paymentsSummary?.totalOrderValue != null &&
    Number(orderData.paymentsSummary.totalOrderValue) > 0
  ) {
    return Number(orderData.paymentsSummary.totalOrderValue);
  }
  if (orderData.totalValue != null && Number(orderData.totalValue) > 0) {
    return Number(orderData.totalValue);
  }
  if (item.total_value != null && Number(item.total_value) > 0) {
    return Number(item.total_value);
  }
  if (item.total_amount != null && Number(item.total_amount) > 0) {
    return Number(item.total_amount);
  }
  if (item.totalAmount != null && Number(item.totalAmount) > 0) {
    return Number(item.totalAmount);
  }
  if (
    orderData.paymentsSummary?.totalAmountPaid != null &&
    Number(orderData.paymentsSummary.totalAmountPaid) > 0
  ) {
    return Number(orderData.paymentsSummary.totalAmountPaid);
  }
  if (orderData.total_amount != null && Number(orderData.total_amount) > 0) {
    return Number(orderData.total_amount);
  }
  if (orderData.total != null && Number(orderData.total) > 0) {
    return Number(orderData.total);
  }

  const items = orderData.items || item.items || [];
  if (Array.isArray(items) && items.length > 0) {
    const sum = items.reduce((acc: number, i: any) => {
      const price = Number(i.unitPrice ?? i.price ?? i.total ?? 0);
      const qty = Number(i.quantity ?? 1);
      return acc + price * qty;
    }, 0);
    if (sum > 0) return sum;
  }

  return 0;
};

export const formatOrderTotal = (item: any): string => {
  const val = getOrderTotalValue(item);
  return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const numWord = (n: number): string => {
  const words = [
    'zero',
    'uma',
    'duas',
    'três',
    'quatro',
    'cinco',
    'seis',
    'sete',
    'oito',
    'nove',
    'dez',
  ];
  return words[n] || String(n);
};

export const isCancelledOrder = (order: any): boolean => {
  if (!order) return false;
  const data = order?.order_data || {};
  const status = String(
    order?.status || data.status || order?.order_status || data.order_status || ''
  )
    .toLowerCase()
    .trim();
  if (
    status === 'cancelled' ||
    status === 'cancelado' ||
    status === 'canceled' ||
    status.includes('cancel')
  ) {
    return true;
  }
  return (
    order.cancelled === true ||
    data.cancelled === true ||
    order.deleted === true ||
    data.deleted === true
  );
};

export const toTitleCase = (str: string): string => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};
