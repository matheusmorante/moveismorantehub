import type Order from '@/pages/types/order.type';
import type FullAddress from '@/pages/types/fullAddress.type';
import { geocodeAddress } from '@/pages/utils/maps/addressGeocoding';
import { calculateRouteViaGoogleMaps } from '@/pages/utils/maps/routeCalculation';
import { parseCoordinatesFromMapsUrl } from '@/pages/utils/mapCoordinates';
import { getSettings } from '@/pages/utils/settingsService';

const ESTIMATE_CACHE_KEY = 'morantehub:print-route-duration:v1';
const ESTIMATE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

type EstimateCacheEntry = { durationMinutes: number; savedAt: number };
type AddressWithMapLinks = FullAddress & {
  googleMapsUrl?: string;
  mapsLink?: string;
};

const normalizeCoordinates = (value: unknown): [number, number] | null => {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const coords = [Number(value[0]), Number(value[1])] as [number, number];
  return coords.every(Number.isFinite) && (coords[0] !== 0 || coords[1] !== 0)
    ? coords
    : null;
};

const fingerprint = (value: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
};

const getCacheKey = (
  order: Order,
  operationId: string,
  address: AddressWithMapLinks,
  origin: [number, number]
) => {
  const addressIdentity = JSON.stringify([
    address.coords,
    address.mapsUrl,
    address.googleMapsUrl,
    address.mapsLink,
    address.placeId,
    address.street,
    address.number,
    address.city,
    address.state,
    origin,
  ]);
  return [
    order.id || order.orderNumber || 'sem-pedido',
    operationId,
    order.updatedAt || 'sem-versao',
    fingerprint(addressIdentity),
  ].join(':');
};

const readCachedDuration = (cacheKey: string): number | undefined => {
  try {
    const raw = window.localStorage.getItem(ESTIMATE_CACHE_KEY);
    if (!raw) return undefined;
    const cache = JSON.parse(raw) as Record<string, EstimateCacheEntry>;
    const entry = cache[cacheKey];
    if (
      !entry ||
      !Number.isFinite(entry.durationMinutes) ||
      entry.durationMinutes <= 0 ||
      Date.now() - entry.savedAt > ESTIMATE_CACHE_TTL_MS
    ) {
      return undefined;
    }
    return entry.durationMinutes;
  } catch {
    return undefined;
  }
};

const saveCachedDuration = (cacheKey: string, durationMinutes: number) => {
  try {
    const raw = window.localStorage.getItem(ESTIMATE_CACHE_KEY);
    const current = raw ? (JSON.parse(raw) as Record<string, EstimateCacheEntry>) : {};
    const now = Date.now();
    const entries = Object.entries(current)
      .filter(([, entry]) => now - entry.savedAt <= ESTIMATE_CACHE_TTL_MS)
      .sort((a, b) => a[1].savedAt - b[1].savedAt)
      .slice(-(MAX_CACHE_ENTRIES - 1));
    const next = Object.fromEntries(entries);
    next[cacheKey] = { durationMinutes, savedAt: now };
    window.localStorage.setItem(ESTIMATE_CACHE_KEY, JSON.stringify(next));
  } catch {
    // A estimativa continua disponível para esta impressão mesmo sem cache local.
  }
};

const resolveDestinationCoordinates = async (
  address: AddressWithMapLinks
): Promise<[number, number] | null> => {
  const directCoords = normalizeCoordinates(address.coords);
  if (directCoords) return directCoords;

  const mapUrl = address.mapsUrl || address.googleMapsUrl || address.mapsLink;
  const parsedUrlCoords = mapUrl ? parseCoordinatesFromMapsUrl(mapUrl) : null;
  if (parsedUrlCoords) return [parsedUrlCoords.longitude, parsedUrlCoords.latitude];

  const geocoded = await geocodeAddress(address);
  return normalizeCoordinates(geocoded?.coords);
};

const resolveSelectedDeliveryOperation = (order: Order) => {
  const shipping = order.shipping;
  const appointments = shipping.scheduling?.appointments || [];
  const context = order.operationContext;
  const index = Math.max(0, (context?.operationNumber || 1) - 1);
  const appointment = context
    ? appointments.find((entry) => entry.id === context.appointmentId) || appointments[index]
    : appointments.length === 1
      ? appointments[0]
      : undefined;
  if (appointments.length > 1 && !context) return null;

  const deliveryMethod = appointment?.deliveryMethod ?? shipping.deliveryMethod;
  if (deliveryMethod !== 'delivery' || shipping.noAddress) return null;

  const useCustomerAddress = appointment?.useCustomerAddress ??
    (index === 0 ? shipping.useCustomerAddress !== false : true);
  const address = useCustomerAddress
    ? order.customerData?.fullAddress
    : appointment?.deliveryAddress ?? (index === 0 ? shipping.deliveryAddress : undefined);
  const operationId = appointment?.id || context?.appointmentId || `operation-${index + 1}`;
  const durationMinutes = appointment?.durationMinutes ??
    (index === 0 ? shipping.durationMinutes : undefined);

  return {
    appointment,
    appointmentIndex: appointment ? appointments.indexOf(appointment) : -1,
    appointments,
    address: address as AddressWithMapLinks | undefined,
    durationMinutes,
    operationId,
  };
};

/** Calculates a missing duration for the selected delivery paper without mutating the saved sale. */
export const resolveMissingDeliveryDurationForPrint = async (order: Order): Promise<Order> => {
  const operation = resolveSelectedDeliveryOperation(order);
  const existingDuration = Number(operation?.durationMinutes);
  if (
    !operation ||
    (Number.isFinite(existingDuration) && existingDuration > 0) ||
    !operation.address
  ) return order;

  const settings = getSettings();
  const origin: [number, number] =
    normalizeCoordinates(settings.storeOriginCoords) ?? [-49.16948, -25.35205];
  const cacheKey = getCacheKey(order, operation.operationId, operation.address, origin);
  let durationMinutes = readCachedDuration(cacheKey);

  if (durationMinutes === undefined) {
    const destination = await resolveDestinationCoordinates(operation.address);
    if (!destination) return order;
    const route = await calculateRouteViaGoogleMaps(origin, destination, undefined, { includePath: false });
    const resolved = Number(route?.durationMinutes);
    if (!Number.isFinite(resolved) || resolved <= 0) return order;
    durationMinutes = Math.ceil(resolved);
    saveCachedDuration(cacheKey, durationMinutes);
  }

  if (!operation.appointment || operation.appointmentIndex < 0) {
    return {
      ...order,
      shipping: { ...order.shipping, durationMinutes },
    };
  }

  const appointments = operation.appointments.map((appointment, index) =>
    index === operation.appointmentIndex ? { ...appointment, durationMinutes } : appointment
  );
  return {
    ...order,
    shipping: {
      ...order.shipping,
      scheduling: { ...order.shipping.scheduling, appointments },
    },
  };
};
