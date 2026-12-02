import type Order from '../../types/order.type';
import type FullAddress from '../../types/fullAddress.type';

/** Resolve o endereço de destino selecionado no pedido de venda. */
export const getEffectiveOrderDeliveryAddress = (
  order: Pick<Order, 'customerData' | 'shipping'>
): FullAddress | undefined =>
  order.shipping?.useCustomerAddress === false
    ? order.shipping.deliveryAddress
    : order.customerData?.fullAddress;

/** Retorna o link manual associado a um endereço, incluindo nomes legados do campo. */
export const getAddressMapUrl = (address: FullAddress | undefined): string => {
  const candidate = address as
    | (FullAddress & { googleMapsUrl?: string; mapsLink?: string })
    | undefined;
  return (candidate?.mapsUrl || candidate?.googleMapsUrl || candidate?.mapsLink || '').trim();
};

/** Retorna apenas a URL manual da rota; endereço sem link não gera URL automaticamente. */
export const getEffectiveOrderDeliveryMapUrl = (
  order: Pick<Order, 'customerData' | 'shipping'>
): string => {
  if (order.shipping?.noAddress || order.shipping?.deliveryMethod === 'pickup') return '';

  return getAddressMapUrl(getEffectiveOrderDeliveryAddress(order));
};
