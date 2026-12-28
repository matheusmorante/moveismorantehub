import { ApiUsageGuard } from '@/services/apiMonitoring/apiUsageGuard';
import { ApiUsageTracker } from '@/services/apiMonitoring/apiUsageTracker';
import { normalizeUf, parseAddressPrediction } from '../addressParsing';
import { getSettings } from '../settingsService';
import { removeAccents } from '../formatting/textUtils';
import { seedGeocodeCache } from './addressGeocoding';
import { isGoogleQuotaError, loadGoogleMapsApi } from './googleMapsLoader';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

const SUGGESTION_CACHE_STORAGE_KEY = 'morante_address_suggestions_cache_v1';
const SUGGESTION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const NEGATIVE_SUGGESTION_TTL_MS = 5 * 60 * 1000; // 5 minutos para ZERO_RESULTS
const MAX_SUGGESTION_CACHE_ENTRIES = 200;

const PLACE_DETAILS_STORAGE_KEY = 'morante_place_details_cache_v1';
const MAX_PLACE_DETAILS_CACHE_ENTRIES = 200;
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

type SuggestionCacheEntry = { results: any[]; timestamp: number };

const loadPersistedSuggestionCache = (): Map<string, SuggestionCacheEntry> => {
  const map = new Map<string, SuggestionCacheEntry>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = localStorage.getItem(SUGGESTION_CACHE_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      parsed.forEach(([key, entry]) => {
        if (
          key &&
          entry &&
          Array.isArray(entry.results) &&
          entry.results.length > 0 &&
          typeof entry.timestamp === 'number' &&
          now - entry.timestamp < SUGGESTION_CACHE_TTL_MS
        ) {
          map.set(key, entry);
        }
      });
    }
  } catch {
    /* ignore corrupted cache */
  }
  return map;
};

const loadPersistedPlaceDetailsCache = (): Map<string, any> => {
  const map = new Map<string, any>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = localStorage.getItem(PLACE_DETAILS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(([k, v]) => {
          if (k && v && typeof v === 'object') map.set(k, v);
        });
      }
    }
  } catch {
    /* ignore corrupted cache */
  }
  return map;
};

const suggestionMemoryCache = loadPersistedSuggestionCache();
const suggestionInFlight = new Map<string, Promise<any[]>>();
const placeDetailsCache = loadPersistedPlaceDetailsCache();
const placeDetailsInFlight = new Map<string, Promise<any | null>>();
let activeSessionToken: any = null;
let placesQuotaBlockedUntil = 0;

let persistSuggestionsTimer: ReturnType<typeof setTimeout> | null = null;
const schedulePersistSuggestionCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (persistSuggestionsTimer) clearTimeout(persistSuggestionsTimer);
  persistSuggestionsTimer = setTimeout(() => {
    try {
      const now = Date.now();
      const entries = Array.from(suggestionMemoryCache.entries())
        .filter(([, entry]) => entry.results.length > 0 && now - entry.timestamp < SUGGESTION_CACHE_TTL_MS)
        .slice(-MAX_SUGGESTION_CACHE_ENTRIES);
      localStorage.setItem(SUGGESTION_CACHE_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      /* ignore quota errors */
    }
  }, 1000);
};

const persistPlaceDetailsCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const entries = Array.from(placeDetailsCache.entries()).slice(-MAX_PLACE_DETAILS_CACHE_ENTRIES);
    localStorage.setItem(PLACE_DETAILS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* ignore quota errors */
  }
};

export const clearPlacesCache = () => {
  suggestionMemoryCache.clear();
  suggestionInFlight.clear();
  placeDetailsCache.clear();
  placeDetailsInFlight.clear();
  activeSessionToken = null;
  placesQuotaBlockedUntil = 0;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(SUGGESTION_CACHE_STORAGE_KEY);
      localStorage.removeItem(PLACE_DETAILS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
};

const getOrCreateSessionToken = (google: any) => {
  if (!activeSessionToken && google?.maps?.places?.AutocompleteSessionToken) {
    activeSessionToken = new google.maps.places.AutocompleteSessionToken();
  }
  return activeSessionToken;
};

const resetSessionToken = () => {
  activeSessionToken = null;
};

const normalizeSuggestionKeyPart = (value: string): string =>
  removeAccents(String(value || ''))
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const seedGeocodeFromPlaceDetails = (
  placeId: string,
  details: {
    street?: string;
    number?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    formattedAddress?: string;
    coords?: [number, number];
  }
) => {
  if (!Array.isArray(details.coords) || details.coords.length !== 2) return;
  const geocodeValue = { coords: details.coords, isPrecision: true };
  const street = String(details.street || '').trim();
  const number = String(details.number || '').trim();
  const neighborhood = String(details.neighborhood || '').trim();
  const city = String(details.city || '').trim();
  const state = String(details.state || '').trim();
  const streetWithNumber = street && number ? `${street}, ${number}` : '';

  const cacheEntries = [
    `placeid:${placeId}`,
    streetWithNumber && city ? [streetWithNumber, city, state].filter(Boolean).join(', ') : '',
    street && city ? [street, city, state].filter(Boolean).join(', ') : '',
    street && neighborhood && city ? [street, neighborhood, city, state].filter(Boolean).join(', ') : '',
    details.formattedAddress || '',
  ];

  cacheEntries.forEach((key) => {
    if (key) seedGeocodeCache(key, geocodeValue);
  });
};

const searchAddressSuggestionsRequest = async (
  query: string,
  city: string | undefined,
  state: string,
  isActive: () => boolean
): Promise<any[]> => {
  if (!query || query.trim().length < 3) return [];

  const settings = getSettings();
  const stateTarget = (state || 'PR').trim().toUpperCase();
  const stateLabel = stateTarget === 'PR' ? 'Paraná' : stateTarget;
  const cleanQuery = query
    .replace(
      /^(rua|travessa|avenida|trav|r\.|av\.|aven|rod\.|rodovia|prefeito|pref\.|gov\.|governador|pres\.|presidente)\s+/i,
      ''
    )
    .replace(/\s(da|do|de|das|dos|d')\s/gi, ' ')
    .trim();

  const normalizedQuery = normalizeSuggestionKeyPart(cleanQuery || query);
  const normalizedCity = normalizeSuggestionKeyPart(city || '');
  const cacheQueryKey = `v7_street_${stateTarget.toLowerCase()}_${normalizedQuery}_${normalizedCity}`;

  const memCached = suggestionMemoryCache.get(cacheQueryKey);
  if (memCached) {
    const ttl = memCached.results.length > 0 ? SUGGESTION_CACHE_TTL_MS : NEGATIVE_SUGGESTION_TTL_MS;
    if (Date.now() - memCached.timestamp < ttl) {
      return memCached.results;
    }
    suggestionMemoryCache.delete(cacheQueryKey);
  }

  if (Date.now() < placesQuotaBlockedUntil) {
    return [];
  }

  if (!isActive()) return [];
  const guard = await ApiUsageGuard.check('google_places');
  if (!isActive()) return [];
  if (!guard.allowed) {
    console.warn(`[ApiUsageGuard] Busca de sugestões bloqueada: ${guard.reason}`);
    return [];
  }

  const startTime = Date.now();

  try {
    await loadGoogleMapsApi();
    if (!isActive()) return [];
    const google = (window as any).google;

    if (google?.maps?.places?.AutocompleteService) {
      try {
        const autocompleteService = new google.maps.places.AutocompleteService();
        const originCoords = settings.storeOriginCoords || [-49.16948, -25.35205];
        const locationLatLng = google?.maps?.LatLng
          ? new google.maps.LatLng(originCoords[1], originCoords[0])
          : undefined;

        const searchInput = city
          ? `${query.trim()}, ${city}, ${stateLabel}`
          : `${query.trim()}, ${stateLabel}`;

        const predictionResponse: { predictions: any[]; status: string } = await new Promise((resolve) => {
          const reqOpts: any = {
            input: searchInput,
            types: ['address'],
            componentRestrictions: { country: 'br' },
          };
          const sessionToken = getOrCreateSessionToken(google);
          if (sessionToken) {
            reqOpts.sessionToken = sessionToken;
          }
          if (locationLatLng) {
            reqOpts.location = locationLatLng;
            reqOpts.radius = 60000; // 60 km ao redor da loja
          }

          autocompleteService.getPlacePredictions(reqOpts, (res: any, status: any) => {
            if (!isActive()) {
              resolve({ predictions: [], status: 'CANCELLED' });
              return;
            }
            const isOk =
              status === 'OK' || status === google?.maps?.places?.PlacesServiceStatus?.OK;
            if (isOk && res && res.length > 0) {
              resolve({ predictions: res, status: 'OK' });
            } else {
              const statusStr = String(status || 'UNKNOWN');
              if (isGoogleQuotaError(statusStr)) {
                placesQuotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS;
              }
              if (statusStr !== 'ZERO_RESULTS') {
                console.error(
                  `[Google Maps Places] Busca de endereços falhou (${statusStr}). Confira se Places API está habilitada, a chave permite este domínio e o faturamento está ativo.`
                );
              }
              resolve({ predictions: [], status: statusStr });
            }
          });
        });

        if (!isActive()) return [];
        const { predictions, status } = predictionResponse;
        if (predictions.length > 0) {
          const streetPredictions = predictions.filter((pred: any) => {
            const types = pred.types || [];
            const isEstablishment = types.some((t: string) =>
              [
                'establishment',
                'point_of_interest',
                'store',
                'restaurant',
                'food',
                'lodging',
              ].includes(t)
            );
            return !isEstablishment;
          });

          const placesMapped = (streetPredictions.length > 0 ? streetPredictions : predictions).map(
            (pred: any) => {
              const parsed = parseAddressPrediction(pred, city, stateTarget);

              return {
                display_name: pred.description,
                place_id: pred.place_id,
                lat: 0,
                lon: 0,
                address: {
                  road: parsed.road,
                  suburb: parsed.neighborhood,
                  neighbourhood: parsed.neighborhood,
                  city: parsed.city,
                  state: parsed.state,
                  postcode: '',
                },
              };
            }
          );

          if (placesMapped.length > 0) {
            suggestionMemoryCache.set(cacheQueryKey, { results: placesMapped, timestamp: Date.now() });
            schedulePersistSuggestionCache();
          }

          ApiUsageTracker.record({
            provider: 'google',
            service: 'google_places',
            operation: 'places_autocomplete',
            units: 1,
            status: 'SUCCESS',
            cache_hit: false,
            response_time_ms: Date.now() - startTime,
            module_source: 'registrations',
          });

          return placesMapped;
        }

        if (status === 'ZERO_RESULTS') {
          suggestionMemoryCache.set(cacheQueryKey, { results: [], timestamp: Date.now() });
        }
      } catch (autoErr) {
        if (!isActive()) return [];
        console.warn('Places AutocompleteService warning:', autoErr);
      }
    }
  } catch (error) {
    if (!isActive()) return [];
    console.error('Erro na API do Google Maps:', error);
    ApiUsageTracker.record({
      provider: 'google',
      service: 'google_places',
      operation: 'search_address',
      units: 1,
      status: 'ERROR',
      cache_hit: false,
      response_time_ms: Date.now() - startTime,
      module_source: 'registrations',
      error_message: String(error),
    });
  }

  return [];
};

const resolvePlaceViaDetailsOrGeocoder = async (
  google: any,
  placeId: string,
  isActive: () => boolean
): Promise<any | null> => {
  // Encerrar a sessão do Autocomplete via PlacesService.getDetails com fields mínimos (Essentials/Basic)
  // evita a cobrança avulsa por tecla (Autocomplete Per Request) + chamada separada de Geocoding.
  if (google?.maps?.places?.PlacesService && typeof document !== 'undefined') {
    try {
      const container = document.createElement('div');
      const placesService = new google.maps.places.PlacesService(container);
      const request: any = {
        placeId,
        fields: ['address_components', 'formatted_address', 'geometry'],
      };
      if (activeSessionToken) {
        request.sessionToken = activeSessionToken;
      }

      const detailResult = await new Promise<any>((resolve, reject) => {
        placesService.getDetails(request, (place: any, status: any) => {
          if (!isActive()) {
            resolve(null);
            return;
          }
          const isOk = status === 'OK' || status === google?.maps?.places?.PlacesServiceStatus?.OK;
          if (isOk && place?.geometry?.location) resolve(place);
          else reject(status);
        });
      });

      if (detailResult) return detailResult;
    } catch (detailsErr) {
      if (isGoogleQuotaError(detailsErr)) {
        placesQuotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS;
        throw detailsErr;
      }
      // Fallback seguro para Geocoder abaixo
    }
  }

  if (!isActive()) return null;
  const geocoder = new google.maps.Geocoder();
  return new Promise((resolve, reject) => {
    geocoder.geocode({ placeId }, (results: any, status: any) => {
      if (!isActive()) {
        resolve(null);
        return;
      }
      if (status === 'OK' && results && results.length > 0) resolve(results[0]);
      else reject(status);
    });
  });
};

const fetchPlaceDetailsRequest = async (
  placeId: string,
  isActive: () => boolean
): Promise<any | null> => {
  if (!placeId) return null;
  const cached = placeDetailsCache.get(placeId);
  if (cached) {
    seedGeocodeFromPlaceDetails(placeId, cached);
    resetSessionToken();
    return cached;
  }

  if (Date.now() < placesQuotaBlockedUntil) {
    return null;
  }

  const guard = await ApiUsageGuard.check('google_places');
  if (!isActive()) return null;
  if (!guard.allowed) {
    console.warn(`[ApiUsageGuard] Detalhes de lugar bloqueados: ${guard.reason}`);
    return null;
  }

  const startTime = Date.now();

  try {
    await loadGoogleMapsApi();
    if (!isActive()) return null;
    const google = (window as any).google;

    const r = await resolvePlaceViaDetailsOrGeocoder(google, placeId, isActive);

    if (!isActive()) return null;
    if (r?.geometry?.location) {
      ApiUsageTracker.record({
        provider: 'google',
        service: 'google_places',
        operation: 'place_details',
        units: 1,
        status: 'SUCCESS',
        response_time_ms: Date.now() - startTime,
        module_source: 'registrations',
      });
      const getComponent = (type: string, useShort = false) => {
        const comp = r.address_components?.find((c: any) => c.types.includes(type));
        return comp ? (useShort ? comp.short_name : comp.long_name) : '';
      };

      const rawState =
        getComponent('administrative_area_level_1', true) ||
        getComponent('administrative_area_level_1') ||
        'PR';
      const state = normalizeUf(rawState);

      const neighborhood =
        getComponent('sublocality_level_1') ||
        getComponent('sublocality') ||
        getComponent('neighborhood') ||
        '';

      const city = getComponent('administrative_area_level_2') || getComponent('locality') || '';

      const coords: [number, number] = [
        typeof r.geometry.location.lng === 'function'
          ? r.geometry.location.lng()
          : r.geometry.location.lng,
        typeof r.geometry.location.lat === 'function'
          ? r.geometry.location.lat()
          : r.geometry.location.lat,
      ];

      const street = getComponent('route') || String(r.formatted_address || '').split(',')[0];
      const number = getComponent('street_number') || '';
      const cep = (getComponent('postal_code') || '').replace(/\D/g, '');

      const result = {
        formattedAddress: r.formatted_address,
        street,
        number,
        neighborhood,
        city,
        state,
        cep,
        coords,
        placeId,
      };

      // Alimenta imediatamente o cache normalizado de geocodificação (sem ", Brasil") e o cache persistido de detalhes
      seedGeocodeFromPlaceDetails(placeId, result);
      placeDetailsCache.set(placeId, result);
      persistPlaceDetailsCache();
      resetSessionToken();

      return result;
    }
  } catch (e) {
    if (!isActive()) return null;
    if (isGoogleQuotaError(e)) {
      placesQuotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS;
    }
    console.warn('fetchPlaceDetails error:', e);
  }
  return null;
};

export const searchAddressSuggestions = async (
  query: string,
  city?: string,
  state: string = 'PR'
): Promise<any[]> => {
  if (!query || query.trim().length < 3) return [];
  const dedupeKey = `${normalizeSuggestionKeyPart(state || 'PR')}|${normalizeSuggestionKeyPart(city || '')}|${normalizeSuggestionKeyPart(query)}`;
  const existing = suggestionInFlight.get(dedupeKey);
  if (existing) return existing;

  let active = true;
  const promise = withTimeout<any[]>(
    searchAddressSuggestionsRequest(query, city, state, () => active),
    15_000,
    [],
    'maps:autocomplete'
  ).finally(() => {
    active = false;
    if (suggestionInFlight.get(dedupeKey) === promise) suggestionInFlight.delete(dedupeKey);
  });
  suggestionInFlight.set(dedupeKey, promise);
  return promise;
};

export const fetchPlaceDetails = async (placeId: string): Promise<any | null> => {
  if (!placeId) return null;
  const cached = placeDetailsCache.get(placeId);
  if (cached) {
    seedGeocodeFromPlaceDetails(placeId, cached);
    resetSessionToken();
    return cached;
  }
  const existing = placeDetailsInFlight.get(placeId);
  if (existing) return existing;

  let active = true;
  const promise = withTimeout<any | null>(
    fetchPlaceDetailsRequest(placeId, () => active),
    15_000,
    null,
    'maps:place-details'
  ).finally(() => {
    active = false;
    if (placeDetailsInFlight.get(placeId) === promise) placeDetailsInFlight.delete(placeId);
  });
  placeDetailsInFlight.set(placeId, promise);
  return promise;
};
