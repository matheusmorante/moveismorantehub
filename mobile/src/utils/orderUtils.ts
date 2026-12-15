// Fachada de helpers de formatação, localização, agendamento e utilitários de pedidos

export {
  formatItemNameExact,
  formatItemDisplayName,
  formatItemsListSummary,
  simplifyProductName,
} from './productNameFormatters';

export {
  formatOrderCode,
  getOrderTotalValue,
  formatOrderTotal,
  numWord,
  isCancelledOrder,
  toTitleCase,
} from './order-utils/orderPresentationUtils';

export {
  formatFullAddress,
  parseCoordinatesFromMapsUrl,
  getLocationMapsUrl,
} from './order-utils/orderLocationUtils';

export {
  getLocalDateString,
  addDaysToLocalDateString,
  parseOrderDateStr,
  type DateGroupedOrders,
  formatGroupDateLabel,
  groupOrdersByDate,
  isDateInPeriod,
  formatOrderDate,
  formatOrderSchedulingText,
} from './order-utils/orderSchedulingUtils';
