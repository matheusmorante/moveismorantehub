import { resolveOperationAddress } from '../../../../shared-utils/orders/operationAddress';

function parseValidCoordinates(
  latRaw: string,
  lngRaw: string
): { latitude: number; longitude: number } | null {
  const latitude = parseFloat(latRaw);
  const longitude = parseFloat(lngRaw);
  if (!isNaN(latitude) && !isNaN(longitude) && latitude !== 0 && longitude !== 0) {
    return { latitude, longitude };
  }
  return null;
}

/** Monta o endereço completo de entrega (Rua, Número, Bairro, Complemento, Cidade). */
export const formatFullAddress = (shipping: any, customerData: any): string => {
  const address = resolveOperationAddress(shipping, customerData);
  if (typeof address === 'string') return address.trim();
  const street = String(
    address?.street || address?.logradouro || address?.rua || address?.address || ''
  ).trim();
  const number = String(address?.number || address?.numero || '').trim();
  const neighborhood = String(address?.neighborhood || address?.bairro || '').trim();
  const complement = String(address?.complement || address?.complemento || '').trim();
  const city = String(address?.city || address?.cidade || '').trim();

  const parts: string[] = [];

  if (street) {
    let streetWithNumber = street;
    if (number) streetWithNumber += `, ${number}`;
    parts.push(streetWithNumber);
  }

  if (neighborhood) parts.push(neighborhood);
  if (complement) parts.push(complement);
  if (city) parts.push(city);

  if (parts.length === 0) return String(address?.formattedAddress || '').trim();
  return parts.join(' - ');
};

/** Extrai coordenadas (lat, lng) de URLs do Google Maps ou Apple Maps via regex. */
export const parseCoordinatesFromMapsUrl = (
  url?: string | null
): { latitude: number; longitude: number } | null => {
  if (!url || typeof url !== 'string') return null;
  const cleanUrl = url.trim();
  if (cleanUrl.length < 5) return null;

  const atMatch = cleanUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const coords = parseValidCoordinates(atMatch[1], atMatch[2]);
    if (coords) return coords;
  }

  const queryMatch = cleanUrl.match(
    /(?:q|query|ll|destination)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/i
  );
  if (queryMatch) {
    const coords = parseValidCoordinates(queryMatch[1], queryMatch[2]);
    if (coords) return coords;
  }

  const latParam = cleanUrl.match(/[?&]lat=(-?\d+\.\d+)/i);
  const lngParam = cleanUrl.match(/[?&](?:lng|lon)=(-?\d+\.\d+)/i);
  if (latParam && lngParam) {
    const coords = parseValidCoordinates(latParam[1], lngParam[1]);
    if (coords) return coords;
  }

  return null;
};

/** Extrai o link do Google Maps cadastrado na localização do cliente / entrega com prioridade absoluta. */
export const getLocationMapsUrl = (orderOrData: any): string | null => {
  if (!orderOrData) return null;
  const data = orderOrData.order_data || orderOrData;
  const customer = data.customerData || orderOrData.customerData || {};
  const shipping = data.shipping || {};
  const shippingAddr = shipping.deliveryAddress || shipping.address || {};
  const custAddr =
    shipping.useCustomerAddress === false ? {} : customer.fullAddress || customer.address || {};

  const url =
    shippingAddr.mapsUrl ||
    shippingAddr.googleMapsUrl ||
    shippingAddr.mapsLink ||
    shipping.mapsUrl ||
    shipping.googleMapsUrl ||
    shipping.mapsLink ||
    custAddr.mapsUrl ||
    custAddr.googleMapsUrl ||
    custAddr.mapsLink ||
    (shipping.useCustomerAddress === false ? '' : customer.mapsUrl) ||
    (shipping.useCustomerAddress === false ? '' : customer.googleMapsUrl) ||
    (shipping.useCustomerAddress === false ? '' : customer.mapsLink) ||
    (shipping.useCustomerAddress === false ? '' : data.mapsUrl) ||
    (shipping.useCustomerAddress === false ? '' : orderOrData.mapsUrl) ||
    '';

  return url && typeof url === 'string' && url.trim().length > 5 ? url.trim() : null;
};
