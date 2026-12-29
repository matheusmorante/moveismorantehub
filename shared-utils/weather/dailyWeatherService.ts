export type WeatherKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export interface DailyWeatherForecast {
  isoDate: string;
  weatherCode: number;
  kind: WeatherKind;
  label: string;
  rainProbability: number;
  precipitationMm: number;
}

export interface WeatherCoords {
  latitude: number;
  longitude: number;
}

export type WeatherCoordsInput =
  | WeatherCoords
  | readonly [number, number]
  | null
  | undefined;

export type DailyWeatherMap = Record<string, DailyWeatherForecast>;

/** Coordenadas padrão da loja (Colombo/PR - Região Metropolitana de Curitiba). */
export const DEFAULT_WEATHER_COORDS: WeatherCoords = {
  latitude: -25.35205,
  longitude: -49.16948,
};

const OPEN_METEO_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const FORECAST_DAYS = 16;
const CACHE_TTL_MS = 30 * 60 * 1000;
const ERROR_COOLDOWN_MS = 2 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8_000;

interface CacheEntry {
  data: DailyWeatherMap;
  expiresAt: number;
}

const forecastCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<DailyWeatherMap>>();

const roundCoord = (value: number): number => Math.round(value * 100) / 100;

const isValidLatLng = (latitude: number, longitude: number): boolean =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180 &&
  !(latitude === 0 && longitude === 0);

/**
 * Normaliza coordenadas aceitando `{ latitude, longitude }` ou tupla GeoJSON `[longitude, latitude]`.
 * Arredonda para 2 casas decimais (~1,1 km) para maximizar reuso de cache entre entregas próximas.
 */
export function normalizeWeatherCoords(input?: WeatherCoordsInput): WeatherCoords {
  if (Array.isArray(input) && input.length >= 2) {
    const [longitude, latitude] = input;
    if (isValidLatLng(Number(latitude), Number(longitude))) {
      return {
        latitude: roundCoord(Number(latitude)),
        longitude: roundCoord(Number(longitude)),
      };
    }
  } else if (input && typeof input === 'object' && 'latitude' in input && 'longitude' in input) {
    const latitude = Number(input.latitude);
    const longitude = Number(input.longitude);
    if (isValidLatLng(latitude, longitude)) {
      return {
        latitude: roundCoord(latitude),
        longitude: roundCoord(longitude),
      };
    }
  }

  return {
    latitude: roundCoord(DEFAULT_WEATHER_COORDS.latitude),
    longitude: roundCoord(DEFAULT_WEATHER_COORDS.longitude),
  };
}

export function getWeatherCacheKey(input?: WeatherCoordsInput): string {
  const { latitude, longitude } = normalizeWeatherCoords(input);
  return `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

export function extractIsoDateKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export function mapWmoCodeToWeather(weatherCode: number): { kind: WeatherKind; label: string } {
  if (weatherCode === 0) return { kind: 'clear', label: 'Céu limpo' };
  if (weatherCode === 1 || weatherCode === 2) {
    return { kind: 'partly_cloudy', label: 'Parcialmente nublado' };
  }
  if (weatherCode === 3) return { kind: 'cloudy', label: 'Nublado' };
  if (weatherCode === 45 || weatherCode === 48) return { kind: 'fog', label: 'Neblina' };
  if (weatherCode >= 51 && weatherCode <= 57) return { kind: 'drizzle', label: 'Garoa' };
  if ((weatherCode >= 61 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) {
    return { kind: 'rain', label: 'Chuva' };
  }
  if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
    return { kind: 'snow', label: 'Frio intenso' };
  }
  if (weatherCode >= 95 && weatherCode <= 99) {
    return { kind: 'storm', label: 'Tempestade' };
  }
  return { kind: 'cloudy', label: 'Tempo instável' };
}

export function formatPrecipitationMm(precipitationMm: number): string {
  const safe = Number.isFinite(precipitationMm) && precipitationMm > 0 ? precipitationMm : 0;
  return `${safe.toFixed(1).replace('.', ',')} mm`;
}

export function parseOpenMeteoDailyResponse(payload: unknown): DailyWeatherMap {
  if (!payload || typeof payload !== 'object') return {};
  const daily = (payload as { daily?: Record<string, unknown> }).daily;
  if (!daily || typeof daily !== 'object') return {};

  const times = Array.isArray(daily.time) ? daily.time : [];
  const codes = Array.isArray(daily.weather_code) ? daily.weather_code : [];
  const probabilities = Array.isArray(daily.precipitation_probability_max)
    ? daily.precipitation_probability_max
    : [];
  const precipitations = Array.isArray(daily.precipitation_sum) ? daily.precipitation_sum : [];

  const map: DailyWeatherMap = {};

  for (let index = 0; index < times.length; index += 1) {
    const isoDate = extractIsoDateKey(times[index]);
    const rawCode = Number(codes[index]);
    const rawProbability = probabilities[index];
    const probability =
      typeof rawProbability === 'number' && Number.isFinite(rawProbability)
        ? Math.max(0, Math.min(100, Math.round(rawProbability)))
        : null;
    const rawMm = precipitations[index];
    const precipitationMm =
      typeof rawMm === 'number' && Number.isFinite(rawMm) && rawMm > 0
        ? Math.round(rawMm * 10) / 10
        : 0;

    if (!isoDate || !Number.isFinite(rawCode) || probability === null) continue;

    const { kind, label } = mapWmoCodeToWeather(rawCode);
    map[isoDate] = {
      isoDate,
      weatherCode: rawCode,
      kind,
      label,
      rainProbability: probability,
      precipitationMm,
    };
  }

  return map;
}

export function getCachedDailyWeather(coords?: WeatherCoordsInput): DailyWeatherMap | null {
  const key = getWeatherCacheKey(coords);
  const cached = forecastCache.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    forecastCache.delete(key);
    return null;
  }
  return cached.data;
}

export function clearDailyWeatherCache(): void {
  forecastCache.clear();
  inFlightRequests.clear();
}

export async function fetchDailyWeatherForecast(
  coords?: WeatherCoordsInput,
): Promise<DailyWeatherMap> {
  const key = getWeatherCacheKey(coords);
  const cached = getCachedDailyWeather(coords);
  if (cached) return cached;

  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  if (typeof globalThis.fetch !== 'function') {
    return {};
  }

  const { latitude, longitude } = normalizeWeatherCoords(coords);
  const url =
    `${OPEN_METEO_ENDPOINT}?latitude=${latitude}&longitude=${longitude}` +
    `&daily=weather_code,precipitation_probability_max,precipitation_sum` +
    `&timezone=America%2FSao_Paulo&forecast_days=${FORECAST_DAYS}`;

  const request = (async (): Promise<DailyWeatherMap> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      : undefined;

    try {
      const response = await globalThis.fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (!response.ok) {
        forecastCache.set(key, { data: {}, expiresAt: Date.now() + ERROR_COOLDOWN_MS });
        return {};
      }

      const json = await response.json();
      const parsed = parseOpenMeteoDailyResponse(json);
      forecastCache.set(key, {
        data: parsed,
        expiresAt: Date.now() + (Object.keys(parsed).length > 0 ? CACHE_TTL_MS : ERROR_COOLDOWN_MS),
      });
      return parsed;
    } catch {
      forecastCache.set(key, { data: {}, expiresAt: Date.now() + ERROR_COOLDOWN_MS });
      return {};
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  })();

  inFlightRequests.set(key, request);
  void request.finally(() => {
    if (inFlightRequests.get(key) === request) {
      inFlightRequests.delete(key);
    }
  });
  return request;
}

/** Extrai coordenadas de destino da operação ou do cliente para consulta climática. */
export function resolveOrderWeatherCoords(order: unknown): WeatherCoordsInput {
  if (!order || typeof order !== 'object') return undefined;
  const candidate = order as Record<string, any>;
  const orderData = candidate.order_data && typeof candidate.order_data === 'object'
    ? candidate.order_data
    : candidate;
  const shipping = orderData.shipping || candidate.shipping || {};
  const customer = orderData.customerData || candidate.customerData || candidate.customer || {};
  const useCustomerAddress = shipping.useCustomerAddress !== false;

  const directCoords =
    candidate.coords ||
    shipping.destinationCoords ||
    (useCustomerAddress ? customer.fullAddress?.coords : shipping.deliveryAddress?.coords) ||
    customer.fullAddress?.coords ||
    shipping.deliveryAddress?.coords;

  return directCoords ?? undefined;
}
