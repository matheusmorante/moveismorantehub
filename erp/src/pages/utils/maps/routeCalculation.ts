import CustomerData from '../../types/customerData.type';
import { ApiUsageGuard } from '@/services/apiMonitoring/apiUsageGuard';
import { ApiUsageTracker } from '@/services/apiMonitoring/apiUsageTracker';
import { stringifyMapAddress } from '../shared/formatters';
import { parseCoordinatesFromMapsUrl } from '../mapCoordinates';
import { getSettings } from '../settingsService';
import { supabase } from '../supabaseConfig';
import { geocodeAddress } from './addressGeocoding';
import { isGoogleQuotaError, loadGoogleMapsApi } from './googleMapsLoader';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  destinationCoords: [number, number]; // [lng, lat] (MapLibre/GeoJSON format)
  routeGeoJSON: any; // GeoJSON geometry from Google Maps Directions
}

export interface CalculateRouteOptions {
  /** Solicita a geometria/trajeto completo. Desative quando precisar apenas de distância e duração. */
  includePath?: boolean;
}

type GoogleRouteResult = { distanceKm: number; durationMinutes: number; geometry: any };
const ROUTE_CACHE_STORAGE_KEY = 'morante_route_cache_v1';
const ROUTE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas de cache
const ROUTE_ERROR_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutos por rota que falhou
const ROUTE_QUOTA_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutos em cota/permissão negada
const ROUTE_SERVER_PROXY_STICKY_MS = 60 * 60 * 1000; // 1 hora usando proxy server-side após PERMISSION_DENIED no SDK
const MAX_PERSISTED_ROUTES = 150;
const ROUTE_REQUEST_TIMEOUT_MS = 15_000;

const buildRouteCacheKey = (origin: [number, number], destination: [number, number]): string =>
  [...origin, ...destination]
    .map((coordinate) => Number(coordinate).toFixed(3))
    .join('|');

const loadPersistedRouteCache = (): Map<string, { result: GoogleRouteResult; timestamp: number }> => {
  const map = new Map<string, { result: GoogleRouteResult; timestamp: number }>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = localStorage.getItem(ROUTE_CACHE_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      parsed.forEach(([key, entry]) => {
        if (key && entry?.result && typeof entry.timestamp === 'number' && now - entry.timestamp < ROUTE_CACHE_TTL_MS) {
          map.set(key, entry);
        }
      });
    }
  } catch {
    /* ignore corrupted cache */
  }
  return map;
};

const routeRequests = new Map<string, Promise<GoogleRouteResult | null>>();
const routeCache = loadPersistedRouteCache();
const failedRouteCooldown = new Map<string, number>();
let routeQuotaBlockedUntil = 0;
let preferServerRoutesProxyUntil = 0;

let persistRouteTimer: ReturnType<typeof setTimeout> | null = null;
const schedulePersistRouteCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (persistRouteTimer) clearTimeout(persistRouteTimer);
  persistRouteTimer = setTimeout(() => {
    try {
      const now = Date.now();
      const entries = Array.from(routeCache.entries())
        .filter(([, entry]) => now - entry.timestamp < ROUTE_CACHE_TTL_MS)
        .slice(-MAX_PERSISTED_ROUTES);
      localStorage.setItem(ROUTE_CACHE_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      /* ignore quota errors */
    }
  }, 1000);
};

export const clearRouteCache = () => {
  routeRequests.clear();
  routeCache.clear();
  failedRouteCooldown.clear();
  routeQuotaBlockedUntil = 0;
  preferServerRoutesProxyUntil = 0;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(ROUTE_CACHE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
};

export const getCachedRouteViaGoogleMaps = (
  origin: [number, number],
  destination: [number, number],
  options: CalculateRouteOptions = {}
): GoogleRouteResult | null => {
  const routeKey = buildRouteCacheKey(origin, destination);
  const cached = routeCache.get(routeKey);
  if (!cached || Date.now() - cached.timestamp >= ROUTE_CACHE_TTL_MS) return null;
  const includePath = options.includePath !== false;
  if (includePath && !cached.result.geometry) return null;
  return cached.result;
};

const decodePolylineToGeoJsonCoordinates = (encoded: string): [number, number][] => {
  const coordinates: [number, number][] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;
  while (index < len) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    coordinates.push([lng / 1e5, lat / 1e5]);
  }
  return coordinates;
};

const fetchRouteViaServerProxy = async (
  origin: [number, number],
  destination: [number, number],
  includePath: boolean
): Promise<GoogleRouteResult | null> => {
  if (typeof fetch !== 'function' || !supabase?.auth?.getSession) return null;
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (sessionError || !accessToken) return null;

    const response = await fetch('/api/google-routes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        origin: { latitude: origin[1], longitude: origin[0] },
        destination: { latitude: destination[1], longitude: destination[0] },
        includePolyline: includePath,
      }),
    });
    if (!response.ok) return null;

    const payload = await response.json().catch(() => null);
    const route = payload?.routes?.[0];
    if (!route) return null;

    const distanceMeters = Number(route.distanceMeters);
    const durationSeconds = route.duration ? parseInt(String(route.duration).replace('s', ''), 10) : NaN;
    if (!Number.isFinite(distanceMeters) || !Number.isFinite(durationSeconds)) return null;

    const encodedPolyline = route.polyline?.encodedPolyline || '';
    const coords = includePath && encodedPolyline ? decodePolylineToGeoJsonCoordinates(encodedPolyline) : [];

    return {
      distanceKm: Number((distanceMeters / 1000).toFixed(1)),
      durationMinutes: Math.ceil(durationSeconds / 60),
      geometry: includePath && coords.length > 0 ? { type: 'LineString', coordinates: coords } : null,
    };
  } catch {
    return null;
  }
};

export const getShippingRouteUrl = (fullAddress: CustomerData['fullAddress'] | any): string => {
  const explicitUrl = fullAddress?.mapsUrl || fullAddress?.googleMapsUrl || fullAddress?.mapsLink;
  if (explicitUrl && typeof explicitUrl === 'string' && explicitUrl.trim().length > 5) {
    return explicitUrl.trim();
  }

  const settings = getSettings();
  const originString = settings.companyAddress;
  const destinationString = stringifyMapAddress(fullAddress);

  const originURI = encodeURIComponent(originString);
  const destinationURI = encodeURIComponent(destinationString);

  return `https://www.google.com/maps/dir/?api=1&origin=${originURI}&destination=${destinationURI}&travelmode=driving`;
};

export const calculateRouteViaGoogleMaps = async (
  origin: [number, number],
  destination: [number, number],
  onFailure?: (reason: string) => void,
  options: CalculateRouteOptions = {}
): Promise<GoogleRouteResult | null> => {
  const includePath = options.includePath !== false;
  const routeKey = buildRouteCacheKey(origin, destination);

  const cached = getCachedRouteViaGoogleMaps(origin, destination, { includePath });
  if (cached) {
    return cached;
  }

  if (Date.now() < routeQuotaBlockedUntil) {
    onFailure?.('O cálculo da rota está em pausa temporária após limite ou restrição de permissão da API.');
    return null;
  }

  const failedUntil = failedRouteCooldown.get(routeKey);
  if (failedUntil && Date.now() < failedUntil) {
    return null;
  }

  const inFlightKey = `${routeKey}|${includePath ? 'full' : 'summary'}`;
  const existingRequest =
    routeRequests.get(inFlightKey) ||
    (!includePath ? routeRequests.get(`${routeKey}|full`) : undefined);
  if (existingRequest) return existingRequest;

  let active = true;
  const run = async (): Promise<GoogleRouteResult | null> => {
    const guard = await ApiUsageGuard.check('google_routes');
    if (!active) return null;
    if (!guard.allowed) {
      console.warn(`[ApiUsageGuard] Cálculo de rota bloqueado: ${guard.reason}`);
      onFailure?.(`O cálculo da rota foi bloqueado: ${guard.reason}`);
      return null;
    }

    const startTime = Date.now();
    if (Date.now() < preferServerRoutesProxyUntil) {
      const proxyResult = await fetchRouteViaServerProxy(origin, destination, includePath);
      if (!active) return null;
      if (proxyResult) {
        ApiUsageTracker.record({
          provider: 'google',
          service: 'google_routes',
          operation: 'compute_routes_proxy',
          units: 1,
          status: 'SUCCESS',
          response_time_ms: Date.now() - startTime,
          module_source: 'logistics',
        });
        failedRouteCooldown.delete(routeKey);
        routeCache.set(routeKey, { result: proxyResult, timestamp: Date.now() });
        schedulePersistRouteCache();
        return proxyResult;
      }
      preferServerRoutesProxyUntil = 0;
    }

    try {
      await loadGoogleMapsApi();
      if (!active) return null;
      const googleMaps = (window as any).google.maps;
      const { Route } = await googleMaps.importLibrary('routes');
      if (!active) return null;
      const routeRequest = {
        origin: { lat: origin[1], lng: origin[0] },
        destination: { lat: destination[1], lng: destination[0] },
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_UNAWARE',
        region: 'br',
        fields: includePath
          ? ['distanceMeters', 'durationMillis', 'path']
          : ['distanceMeters', 'durationMillis'],
      };
      const { routes } = await Route.computeRoutes(routeRequest);
      if (!active) return null;

      if (routes?.length) {
        const route = routes[0];
        const distanceMeters = Number(route.distanceMeters);
        const durationMillis = Number(route.durationMillis);
        const path = Array.isArray(route.path) ? route.path : [];
        if (
          !Number.isFinite(distanceMeters) ||
          !Number.isFinite(durationMillis) ||
          (includePath && !path.length)
        ) {
          throw new Error('Google Routes API retornou uma rota sem distância, duração ou caminho.');
        }
        const distanceKm = Number((distanceMeters / 1000).toFixed(1));
        const durationMinutes = Math.ceil(durationMillis / 60_000);

        ApiUsageTracker.record({
          provider: 'google',
          service: 'google_routes',
          operation: 'compute_routes',
          units: 1,
          status: 'SUCCESS',
          response_time_ms: Date.now() - startTime,
          module_source: 'logistics',
        });

        const existingEntry = routeCache.get(routeKey);
        const geometry = includePath
          ? {
              type: 'LineString',
              coordinates: path.map((point: any) => [
                typeof point.lng === 'function' ? point.lng() : point.lng,
                typeof point.lat === 'function' ? point.lat() : point.lat,
              ]),
            }
          : existingEntry?.result.geometry ?? null;

        const routeResult: GoogleRouteResult = {
          distanceKm,
          durationMinutes,
          geometry,
        };

        failedRouteCooldown.delete(routeKey);
        routeCache.set(routeKey, { result: routeResult, timestamp: Date.now() });
        schedulePersistRouteCache();
        return routeResult;
      }
      throw new Error('Google Routes API não encontrou uma rota dirigível.');
    } catch (e) {
      if (!active) return null;
      const errText = String(e || '');
      const isPermissionError = /PERMISSION_DENIED|REQUEST_DENIED/i.test(errText);

      // Fallback automático ao proxy autenticado server-side quando o SDK JS do navegador não tiver permissão
      if (isPermissionError) {
        const proxyResult = await fetchRouteViaServerProxy(origin, destination, includePath);
        if (!active) return null;
        if (proxyResult) {
          preferServerRoutesProxyUntil = Date.now() + ROUTE_SERVER_PROXY_STICKY_MS;
          ApiUsageTracker.record({
            provider: 'google',
            service: 'google_routes',
            operation: 'compute_routes_proxy_fallback',
            units: 1,
            status: 'SUCCESS',
            response_time_ms: Date.now() - startTime,
            module_source: 'logistics',
          });
          failedRouteCooldown.delete(routeKey);
          routeCache.set(routeKey, { result: proxyResult, timestamp: Date.now() });
          schedulePersistRouteCache();
          return proxyResult;
        }
        routeQuotaBlockedUntil = Date.now() + ROUTE_QUOTA_COOLDOWN_MS;
      } else if (isGoogleQuotaError(errText)) {
        routeQuotaBlockedUntil = Date.now() + ROUTE_QUOTA_COOLDOWN_MS;
      } else {
        failedRouteCooldown.set(routeKey, Date.now() + ROUTE_ERROR_COOLDOWN_MS);
      }

      onFailure?.(`O Google Routes API recusou ou não encontrou uma rota dirigível: ${errText}`);
      console.error(
        'Google Routes API error. Verifique se Routes API está habilitada, se a chave permite este domínio e se o faturamento do projeto está ativo:',
        e
      );
      ApiUsageTracker.record({
        provider: 'google',
        service: 'google_routes',
        operation: 'compute_routes',
        units: 1,
        status: 'ERROR',
        response_time_ms: Date.now() - startTime,
        module_source: 'logistics',
        error_message: errText,
      });
    }
    return null;
  };

  // O SDK não oferece aborto neste contrato; impedir etapas e cache após o prazo.
  const request = withTimeout<GoogleRouteResult | null | undefined>(
    run(),
    ROUTE_REQUEST_TIMEOUT_MS,
    undefined,
    'maps:calcular-rota',
  ).then((result) => {
    active = false;
    if (result === undefined) onFailure?.('O cálculo da rota excedeu o tempo de espera.');
    return result ?? null;
  }).finally(() => {
    active = false;
  });

  routeRequests.set(inFlightKey, request);
  try {
    return await request;
  } finally {
    if (routeRequests.get(inFlightKey) === request) routeRequests.delete(inFlightKey);
  }
};

export const autoCalculateRouteDistance = async (
  address: CustomerData['fullAddress'] | any,
  onFailure?: (reason: string) => void
): Promise<RouteResult | null> => {
  try {
    const settings = getSettings();
    const origin: [number, number] = settings.storeOriginCoords || [-49.16948, -25.35205];

    console.info('[autoCalculateRouteDistance] Iniciando cálculo de distância para:', address);

    let destCoords: [number, number] | null = null;

    // PRIORIDADE 1: Coordenadas diretas informadas no endereço (ex: coordenadas preservadas do autocomplete)
    if (
      typeof address === 'object' &&
      Array.isArray(address?.coords) &&
      address.coords.length === 2 &&
      Number.isFinite(address.coords[0]) &&
      Number.isFinite(address.coords[1]) &&
      (address.coords[0] !== 0 || address.coords[1] !== 0)
    ) {
      destCoords = [Number(address.coords[0]), Number(address.coords[1])];
      console.info(
        '[autoCalculateRouteDistance] Coordenadas diretas do endereço priorizadas:',
        destCoords
      );
    }

    // PRIORIDADE 2: Tenta extrair coordenadas da URL de localização do pedido/cliente se informada
    if (!destCoords) {
      const mapsUrl =
        typeof address === 'object'
          ? address?.mapsUrl || address?.googleMapsUrl || address?.mapsLink
          : null;
      if (mapsUrl) {
        const parsed = parseCoordinatesFromMapsUrl(mapsUrl);
        if (parsed) {
          destCoords = [parsed.longitude, parsed.latitude];
          console.info(
            '[autoCalculateRouteDistance] Coordenadas da URL de localização priorizadas:',
            destCoords
          );
        }
      }
    }

    // PRIORIDADE 3: Geocodificação pelo endereço principal (rua, número, cidade e UF)
    if (!destCoords) {
      const geoRes = await geocodeAddress(address, onFailure);
      if (!geoRes) {
        console.warn(
          '[autoCalculateRouteDistance] Geocodificação retornou nulo para o endereço:',
          address
        );
        return null;
      }
      destCoords = geoRes.coords;
    }

    console.info(
      '[autoCalculateRouteDistance] Coordenadas de destino resolvidas:',
      destCoords,
      'Calculando rota de:',
      origin
    );
    const routeData = await calculateRouteViaGoogleMaps(origin, destCoords, onFailure);
    if (!routeData) {
      console.warn(
        '[autoCalculateRouteDistance] Routes API não encontrou rota viável para as coordenadas:',
        destCoords
      );
      return null;
    }

    console.info(
      `[autoCalculateRouteDistance] Sucesso! Distância: ${routeData.distanceKm} km, Duração: ${routeData.durationMinutes} min`
    );
    return {
      distanceKm: routeData.distanceKm,
      durationMinutes: routeData.durationMinutes,
      destinationCoords: destCoords,
      routeGeoJSON: routeData.geometry,
    };
  } catch (error) {
    console.error('Erro ao calcular distância via Google Maps:', error);
    onFailure?.(`Erro na integração com o Google Maps: ${String(error)}`);
    return null;
  }
};
