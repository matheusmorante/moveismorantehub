export type WeatherKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export type DayWeatherPeriod = 'morning' | 'afternoon';

export interface PeriodWeatherForecast {
  period: DayWeatherPeriod;
  label: 'Manhã' | 'Tarde';
  weatherCode: number;
  kind: WeatherKind;
  conditionLabel: string;
  rainProbability: number;
  precipitationMm: number;
}

export interface FullDayWeatherForecast {
  label: string;
  weatherCode: number;
  kind: WeatherKind;
  conditionLabel: string;
  rainProbability: number;
  precipitationMm: number;
}

export interface DailyWeatherForecast {
  isoDate: string;
  weatherCode: number;
  kind: WeatherKind;
  label: string;
  rainProbability: number;
  precipitationMm: number;
  morning?: PeriodWeatherForecast | null;
  afternoon?: PeriodWeatherForecast | null;
  fullDay?: FullDayWeatherForecast | null;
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

export interface OperationWeatherTimeSelection {
  mode?: 'morning' | 'afternoon' | 'full_day' | 'custom_time' | 'custom_time_range' | null;
  time?: string;
  startTime?: string;
  endTime?: string;
}

const parseTimeToMinutes = (value?: string): number | null => {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
};

const toPeriodDailyForecast = (
  base: DailyWeatherForecast,
  periodForecast: Pick<
    PeriodWeatherForecast,
    'label' | 'weatherCode' | 'kind' | 'conditionLabel' | 'rainProbability' | 'precipitationMm'
  >,
): DailyWeatherForecast => ({
  isoDate: base.isoDate,
  weatherCode: periodForecast.weatherCode,
  kind: periodForecast.kind,
  label: `${periodForecast.label} · ${periodForecast.conditionLabel}`,
  rainProbability: periodForecast.rainProbability,
  precipitationMm: periodForecast.precipitationMm,
});

/**
 * Resolve a previsão exibida no card do dia de acordo com o período escolhido na operação.
 * Manhã/Tarde (ou horário/faixa contidos neles) usam o resumo do respectivo período;
 * dia todo (comercial, 09h às 18h), faixas cruzando meio-dia ou ausência de horário usam
 * o resumo comercial 09h–18h (com fallback para o consolidado diário).
 */
export function resolveWeatherForOperationPeriod(
  forecast?: DailyWeatherForecast | null,
  selection?: OperationWeatherTimeSelection | null,
): DailyWeatherForecast | null {
  if (!forecast) return null;

  const pickFullDay = (): DailyWeatherForecast =>
    forecast.fullDay ? toPeriodDailyForecast(forecast, forecast.fullDay) : forecast;

  if (!selection?.mode || selection.mode === 'full_day') return pickFullDay();

  const pickPeriod = (period: DayWeatherPeriod): DailyWeatherForecast => {
    const entry = period === 'morning' ? forecast.morning : forecast.afternoon;
    return entry ? toPeriodDailyForecast(forecast, entry) : pickFullDay();
  };

  if (selection.mode === 'morning') return pickPeriod('morning');
  if (selection.mode === 'afternoon') return pickPeriod('afternoon');

  if (selection.mode === 'custom_time') {
    const minutes = parseTimeToMinutes(selection.time);
    if (minutes === null) return pickFullDay();
    return pickPeriod(minutes < AFTERNOON_START_HOUR * 60 ? 'morning' : 'afternoon');
  }

  if (selection.mode === 'custom_time_range') {
    const startMinutes = parseTimeToMinutes(selection.startTime);
    const endMinutes = parseTimeToMinutes(selection.endTime);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return pickFullDay();
    }
    const noonMinutes = AFTERNOON_START_HOUR * 60;
    if (endMinutes <= noonMinutes) return pickPeriod('morning');
    if (startMinutes >= noonMinutes) return pickPeriod('afternoon');
    return pickFullDay();
  }

  return pickFullDay();
}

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

const WEATHER_SEVERITY_BY_KIND: Record<WeatherKind, number> = {
  clear: 0,
  partly_cloudy: 1,
  cloudy: 2,
  fog: 3,
  drizzle: 4,
  rain: 5,
  snow: 6,
  storm: 7,
};

const MORNING_START_HOUR = 6;
const MORNING_END_HOUR = 11;
const AFTERNOON_START_HOUR = 12;
const AFTERNOON_END_HOUR = 17;
const FULL_DAY_START_HOUR = 9;
const FULL_DAY_END_HOUR = 17;

interface HourlySample {
  weatherCode: number;
  rainProbability: number;
  precipitationMm: number;
}

function summarizeHourlySamples(samples: HourlySample[]): {
  weatherCode: number;
  kind: WeatherKind;
  conditionLabel: string;
  rainProbability: number;
  precipitationMm: number;
} | null {
  if (samples.length === 0) return null;

  let maxProbability = 0;
  let totalMm = 0;
  let dominantCode = samples[0].weatherCode;
  let dominantSeverity = WEATHER_SEVERITY_BY_KIND[mapWmoCodeToWeather(dominantCode).kind];

  for (const sample of samples) {
    if (sample.rainProbability > maxProbability) maxProbability = sample.rainProbability;
    totalMm += sample.precipitationMm;
    const sampleSeverity = WEATHER_SEVERITY_BY_KIND[mapWmoCodeToWeather(sample.weatherCode).kind];
    if (
      sampleSeverity > dominantSeverity ||
      (sampleSeverity === dominantSeverity && sample.weatherCode > dominantCode)
    ) {
      dominantCode = sample.weatherCode;
      dominantSeverity = sampleSeverity;
    }
  }

  const { kind, label: conditionLabel } = mapWmoCodeToWeather(dominantCode);
  return {
    weatherCode: dominantCode,
    kind,
    conditionLabel,
    rainProbability: Math.max(0, Math.min(100, Math.round(maxProbability))),
    precipitationMm: Math.round(totalMm * 10) / 10,
  };
}

function summarizePeriodSamples(
  period: DayWeatherPeriod,
  samples: HourlySample[],
): PeriodWeatherForecast | null {
  const summary = summarizeHourlySamples(samples);
  if (!summary) return null;
  return {
    period,
    label: period === 'morning' ? 'Manhã' : 'Tarde',
    ...summary,
  };
}

function summarizeFullDaySamples(samples: HourlySample[]): FullDayWeatherForecast | null {
  const summary = summarizeHourlySamples(samples);
  if (!summary) return null;
  return {
    label: 'Dia todo (09h–18h)',
    ...summary,
  };
}

function parseOpenMeteoHourlyPeriods(
  payload: unknown,
): Record<
  string,
  {
    morning: PeriodWeatherForecast | null;
    afternoon: PeriodWeatherForecast | null;
    fullDay: FullDayWeatherForecast | null;
  }
> {
  if (!payload || typeof payload !== 'object') return {};
  const hourly = (payload as { hourly?: Record<string, unknown> }).hourly;
  if (!hourly || typeof hourly !== 'object') return {};

  const times = Array.isArray(hourly.time) ? hourly.time : [];
  const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
  const probabilities = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability
    : [];
  const precipitations = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];

  const buckets = new Map<
    string,
    { morning: HourlySample[]; afternoon: HourlySample[]; fullDay: HourlySample[] }
  >();

  for (let index = 0; index < times.length; index += 1) {
    const rawTime = typeof times[index] === 'string' ? times[index].trim() : '';
    const match = rawTime.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):/);
    if (!match) continue;

    const isoDate = match[1];
    const hour = Number(match[2]);
    const period: DayWeatherPeriod | null =
      hour >= MORNING_START_HOUR && hour <= MORNING_END_HOUR
        ? 'morning'
        : hour >= AFTERNOON_START_HOUR && hour <= AFTERNOON_END_HOUR
          ? 'afternoon'
          : null;
    const isFullDayCommercialHour = hour >= FULL_DAY_START_HOUR && hour <= FULL_DAY_END_HOUR;
    if (!period && !isFullDayCommercialHour) continue;

    const rawCode = Number(codes[index]);
    const rawProbability = probabilities[index];
    const probability =
      typeof rawProbability === 'number' && Number.isFinite(rawProbability)
        ? Math.max(0, Math.min(100, rawProbability))
        : null;
    const rawMm = precipitations[index];
    const precipitationMm =
      typeof rawMm === 'number' && Number.isFinite(rawMm) && rawMm > 0 ? rawMm : 0;

    if (!Number.isFinite(rawCode) || probability === null) continue;

    let bucket = buckets.get(isoDate);
    if (!bucket) {
      bucket = { morning: [], afternoon: [], fullDay: [] };
      buckets.set(isoDate, bucket);
    }
    const sample: HourlySample = {
      weatherCode: rawCode,
      rainProbability: probability,
      precipitationMm,
    };
    if (period) bucket[period].push(sample);
    if (isFullDayCommercialHour) bucket.fullDay.push(sample);
  }

  const periodsByDate: Record<
    string,
    {
      morning: PeriodWeatherForecast | null;
      afternoon: PeriodWeatherForecast | null;
      fullDay: FullDayWeatherForecast | null;
    }
  > = {};

  for (const [isoDate, bucket] of buckets.entries()) {
    periodsByDate[isoDate] = {
      morning: summarizePeriodSamples('morning', bucket.morning),
      afternoon: summarizePeriodSamples('afternoon', bucket.afternoon),
      fullDay: summarizeFullDaySamples(bucket.fullDay),
    };
  }

  return periodsByDate;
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
  const periodsByDate = parseOpenMeteoHourlyPeriods(payload);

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
    const periods = periodsByDate[isoDate];
    map[isoDate] = {
      isoDate,
      weatherCode: rawCode,
      kind,
      label,
      rainProbability: probability,
      precipitationMm,
      ...(periods
        ? {
            morning: periods.morning,
            afternoon: periods.afternoon,
            fullDay: periods.fullDay,
          }
        : {}),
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
    `&hourly=weather_code,precipitation_probability,precipitation` +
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
