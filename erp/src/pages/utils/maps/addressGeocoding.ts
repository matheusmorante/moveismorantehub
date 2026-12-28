import CustomerData from '../../types/customerData.type';
import { ApiUsageGuard } from '@/services/apiMonitoring/apiUsageGuard';
import { ApiUsageTracker } from '@/services/apiMonitoring/apiUsageTracker';
import { parseCoordinatesFromMapsUrl } from '../mapCoordinates';
import { removeAccents } from '../formatting/textUtils';
import { isGoogleQuotaError, loadGoogleMapsApi } from './googleMapsLoader';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export interface GeocodeResponse {
  coords: [number, number];
  isPrecision: boolean;
}

const STORAGE_KEY = 'morante_geocode_cache_v2';
const NEGATIVE_GEOCODE_TTL_MS = 5 * 60 * 1000;
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const failedGeocodeCache = new Map<string, { timestamp: number; reason: string }>();
let geocodeQuotaBlockedUntil = 0;

const loadPersistedGeocodeCache = (): Map<string, GeocodeResponse> => {
  const map = new Map<string, GeocodeResponse>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(([k, v]) => {
          if (k && v && Array.isArray(v.coords)) map.set(k, v);
        });
      }
    }
  } catch (e) {
    console.warn('[addressGeocoding] Falha ao carregar cache do localStorage:', e);
  }
  return map;
};

export const geocodeCache = loadPersistedGeocodeCache();

let persistTimer: any = null;
export const schedulePersistGeocodeCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const entries = Array.from(geocodeCache.entries()).slice(-500);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (e) {
      console.warn('[addressGeocoding] Falha ao persistir cache no localStorage:', e);
    }
  }, 1000);
};

export const geocodeRequests = new Map<
  string,
  { promise: Promise<GeocodeResponse | null>; failureReason: string }
>();

export const getGeocodeRequestKey = (address: any): string => {
  if (typeof address === 'string') {
    return address.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  }
  if (!address) return '';

  const mapsUrl = address.mapsUrl || address.googleMapsUrl || address.mapsLink || '';
  const coords = Array.isArray(address.coords) ? address.coords.join(',') : '';
  const placeId = address.placeId || '';
  if (![mapsUrl, address.street, address.number, address.city, address.state, placeId, coords].some(
    (value) => String(value || '').trim()
  )) {
    return '';
  }

  return [
    String(mapsUrl).trim(),
    address.street,
    address.number,
    address.city,
    address.state || 'PR',
    placeId,
    coords,
  ]
    .map((value, index) =>
      index === 0
        ? String(value || '').trim()
        : String(value || '')
            .trim()
            .replace(/\s+/g, ' ')
            .toLocaleLowerCase()
    )
    .join('|');
};

export const normalizeGeocodeCacheKey = (query: string): string =>
  removeAccents(String(query || ''))
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/,\s*brasil\s*$/i, '')
    .replace(/,\s*brazil\s*$/i, '')
    .toLocaleLowerCase('pt-BR');

export const clearGeocodeCache = (): void => {
  geocodeCache.clear();
  geocodeRequests.clear();
  failedGeocodeCache.clear();
  geocodeQuotaBlockedUntil = 0;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
};

export const getCachedGeocode = (query: string): GeocodeResponse | undefined => {
  const normalized = normalizeGeocodeCacheKey(query);
  if (!normalized) return undefined;
  return geocodeCache.get(normalized) ?? geocodeCache.get(query.trim());
};

export const seedGeocodeCache = (query: string, result: GeocodeResponse): void => {
  const normalized = normalizeGeocodeCacheKey(query);
  if (normalized && result) {
    geocodeCache.set(normalized, result);
    schedulePersistGeocodeCache();
  }
};

/**
 * Remove duplicação de número no final da rua caso já esteja presente no campo número.
 * Ex: street: "Rua XV de Novembro, 100", number: "100" -> cleanStreet: "Rua XV de Novembro"
 */
export const normalizeStreetAndNumber = (
  rawStreet: string,
  rawNumber: string
): { cleanStreet: string; cleanNumber: string } => {
  let cleanStreet = String(rawStreet || '').trim();
  const cleanNumber = String(rawNumber || '').trim();

  if (cleanNumber) {
    const escapedNumber = cleanNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleanStreet = cleanStreet
      .replace(new RegExp(`[,\\s]+${escapedNumber}\\s*$`, 'i'), '')
      .trim();
  }

  return { cleanStreet, cleanNumber };
};

/**
 * Busca a rua pelo endereço principal e deixa bairro, CEP e país fora da consulta.
 */
export const buildGeocodeCandidateQueries = (params: {
  cleanStreet: string;
  cleanNumber: string;
  city: string;
  state: string;
}): string[] => {
  const { cleanStreet, cleanNumber } = params;
  const targetCity = String(params.city || '').trim();
  const targetState = String(params.state || 'PR').trim();
  if (!cleanStreet.trim() || !targetCity) return [];

  const streetWithNumber = cleanStreet
    ? `${cleanStreet}${cleanNumber ? ', ' + cleanNumber : ''}`
    : '';
  return [[streetWithNumber, targetCity, targetState].filter(Boolean).join(', ')];
};

export const geocodeAddressUncached = async (
  address: CustomerData['fullAddress'] | string | any,
  onFailure?: (reason: string) => void
): Promise<GeocodeResponse | null> => {
  let street = '',
    city = '',
    number = '',
    state = 'PR',
    placeId = '';

  if (typeof address === 'string') {
    street = address;
  } else if (address) {
    // 0. Coordenadas diretas no objeto (preservadas do autocomplete ou GPS)
    if (
      Array.isArray(address.coords) &&
      address.coords.length === 2 &&
      Number.isFinite(address.coords[0]) &&
      Number.isFinite(address.coords[1]) &&
      (address.coords[0] !== 0 || address.coords[1] !== 0)
    ) {
      return {
        coords: [Number(address.coords[0]), Number(address.coords[1])],
        isPrecision: true,
      };
    }

    // PRIORIDADE ABSOLUTA: Se a localização contiver URL (mapsUrl), tenta extrair coordenadas diretas primeiro!
    const mapsUrl = address.mapsUrl || address.googleMapsUrl || address.mapsLink;
    if (mapsUrl) {
      const parsed = parseCoordinatesFromMapsUrl(mapsUrl);
      if (parsed) {
        console.info(
          '[geocodeAddress] Coordenadas extraídas com precisão direta da URL do Google Maps:',
          parsed
        );
        return {
          coords: [parsed.longitude, parsed.latitude] as [number, number],
          isPrecision: true,
        };
      }
      if (!address.street && !address.city && !address.placeId) {
        onFailure?.(
          'A URL de localização não contém coordenadas reconhecíveis. Confira o link do Google Maps ou informe rua, número, cidade e UF.'
        );
        return null;
      }
    }

    street = address.street || '';
    city = address.city || '';
    number = address.number || '';
    state = address.state || 'PR';
    placeId = address.placeId || '';
  }

  if ((!String(street).trim() || !String(city).trim()) && !placeId) {
    onFailure?.(
      'Endereço insuficiente para geocodificação. Informe rua, número, cidade e UF.'
    );
    return null;
  }

  const { cleanStreet, cleanNumber } = normalizeStreetAndNumber(street, number);
  const candidateQueries = buildGeocodeCandidateQueries({
    cleanStreet,
    cleanNumber,
    city,
    state,
  });

  // Verificar se placeId ou alguma das queries já está em cache (normalizado e legado)
  if (placeId) {
    const cachedByPlaceId = getCachedGeocode(`placeid:${placeId}`);
    if (cachedByPlaceId) return cachedByPlaceId;
  }
  for (const query of candidateQueries) {
    const cached = getCachedGeocode(query);
    if (cached) return cached;
  }

  // Evitar repetir buscas recentes sem resultado ou sob cooldown de cota
  if (Date.now() < geocodeQuotaBlockedUntil) {
    onFailure?.(
      'A cota diária do Google Maps foi atingida. O pedido pode ser salvo, mas a localização e o cálculo da rota ficarão pendentes até a cota ser renovada.'
    );
    return null;
  }
  const negativeKey = normalizeGeocodeCacheKey(placeId ? `placeid:${placeId}` : candidateQueries[0] || '');
  if (negativeKey) {
    const failedEntry = failedGeocodeCache.get(negativeKey);
    if (failedEntry && Date.now() - failedEntry.timestamp < NEGATIVE_GEOCODE_TTL_MS) {
      onFailure?.(failedEntry.reason);
      return null;
    }
    if (failedEntry) failedGeocodeCache.delete(negativeKey);
  }

  let active = true;
  const run = async (): Promise<GeocodeResponse | null> => {
    // Verificar limites operacionais (Usage Guard)
    const guard = await ApiUsageGuard.check('google_geocoding');
    if (!active) return null;
    if (!guard.allowed) {
      console.warn(`[ApiUsageGuard] Chamada a Geocoding bloqueada: ${guard.reason}`);
      onFailure?.(`A busca do endereço foi bloqueada: ${guard.reason}`);
      return null;
    }

    const startTime = Date.now();
    let lastGeocodeStatus = '';
    try {
      await loadGoogleMapsApi();
      if (!active) return null;
      const google = (window as any).google;
      const geocoder = new google.maps.Geocoder();

      const runGeocode = async (requestParam: any): Promise<any> => {
        return new Promise((resolve, reject) => {
          geocoder.geocode(
            typeof requestParam === 'string'
              ? { address: requestParam }
              : requestParam,
            (results: any, status: any) => {
              if (status === 'OK' && results && results.length > 0) resolve(results[0]);
              else reject(status);
            }
          );
        });
      };

      let r: any = null;
      let isPrimarySuccess = false;

      // Se temos o placeId do Google Places, resolver diretamente por ele é 100% infalível
      if (placeId) {
        try {
          r = await runGeocode({ placeId });
          isPrimarySuccess = true;
        } catch (placeErr) {
          lastGeocodeStatus = String(placeErr);
        }
        if (!active) return null;
      }

      // Se não resolveu por placeId, percorre a lista inteligente de queries
      if (!r) {
        for (let i = 0; i < candidateQueries.length; i++) {
          if (!active) return null;
          const query = candidateQueries[i];
          try {
            r = await runGeocode(query);
            isPrimarySuccess = i === 0;
            break;
          } catch (err) {
            lastGeocodeStatus = String(err);
            // Erros de cota ou autorização não serão corrigidos tentando outras queries
            if (isGoogleQuotaError(err)) {
              break;
            }
          }
        }
      }

      if (!active) return null;
      if (r?.geometry?.location) {
        ApiUsageTracker.record({
          provider: 'google',
          service: 'google_geocoding',
          operation: 'geocode',
          units: 1,
          status: 'SUCCESS',
          response_time_ms: Date.now() - startTime,
          module_source: 'sales_order',
        });
        const result: GeocodeResponse = {
          coords: [
            typeof r.geometry.location.lng === 'function'
              ? r.geometry.location.lng()
              : r.geometry.location.lng,
            typeof r.geometry.location.lat === 'function'
              ? r.geometry.location.lat()
              : r.geometry.location.lat,
          ],
          isPrecision: isPrimarySuccess,
        };

        // Alimenta o cache com chaves normalizadas (placeId + query primária + endereço formatado)
        if (placeId) geocodeCache.set(normalizeGeocodeCacheKey(`placeid:${placeId}`), result);
        candidateQueries.forEach((q) => geocodeCache.set(normalizeGeocodeCacheKey(q), result));
        if (r.formatted_address) geocodeCache.set(normalizeGeocodeCacheKey(r.formatted_address), result);
        schedulePersistGeocodeCache();

        return result;
      }
    } catch (e) {
      if (!active) return null;
      console.error('Google Maps Geocoder error:', e);
      onFailure?.(`Falha no serviço de geocodificação do Google Maps: ${String(e)}`);
      ApiUsageTracker.record({
        provider: 'google',
        service: 'google_geocoding',
        operation: 'geocode',
        units: 1,
        status: 'ERROR',
        response_time_ms: Date.now() - startTime,
        module_source: 'sales_order',
        error_message: String(e),
      });
      return null;
    }

    if (isGoogleQuotaError(lastGeocodeStatus)) {
      geocodeQuotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS;
      onFailure?.(
        'A cota diária do Google Maps foi atingida. O pedido pode ser salvo, mas a localização e o cálculo da rota ficarão pendentes até a cota ser renovada.'
      );
    } else {
      const failureReason = `O Google Maps não localizou o endereço informado${lastGeocodeStatus ? ` (${lastGeocodeStatus})` : ''}. Confira rua, número, cidade e UF.`;
      if (negativeKey && String(lastGeocodeStatus).toUpperCase().includes('ZERO_RESULTS')) {
        failedGeocodeCache.set(negativeKey, { timestamp: Date.now(), reason: failureReason });
      }
      onFailure?.(failureReason);
    }
    return null;
  };

  // O SDK não oferece aborto neste contrato; descartar conclusões após o prazo.
  try {
    const result = await withTimeout<GeocodeResponse | null | undefined>(
      run(), 15_000, undefined, 'maps:geocodificar-endereco',
    );
    active = false;
    if (result === undefined) onFailure?.('A busca do endereço excedeu o tempo de espera.');
    return result ?? null;
  } finally {
    active = false;
  }
};

export const geocodeAddress = async (
  address: CustomerData['fullAddress'] | string | any,
  onFailure?: (reason: string) => void
): Promise<GeocodeResponse | null> => {
  const requestKey = getGeocodeRequestKey(address);
  if (!requestKey) return geocodeAddressUncached(address, onFailure);

  const existingRequest = geocodeRequests.get(requestKey);
  if (existingRequest) {
    const result = await existingRequest.promise;
    if (!result && existingRequest.failureReason) onFailure?.(existingRequest.failureReason);
    return result;
  }

  const request = { promise: Promise.resolve<GeocodeResponse | null>(null), failureReason: '' };
  request.promise = geocodeAddressUncached(address, (reason) => {
    request.failureReason = reason;
    onFailure?.(reason);
  });
  geocodeRequests.set(requestKey, request);

  try {
    return await request.promise;
  } finally {
    if (geocodeRequests.get(requestKey) === request) geocodeRequests.delete(requestKey);
  }
};
