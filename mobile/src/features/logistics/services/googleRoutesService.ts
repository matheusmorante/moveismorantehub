import { supabase } from '../../../services/supabaseClient';
import { MobileApiUsageTracker } from '../../../services/platform/apiUsageTracker';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export interface RouteComputationResult {
  distanceMeters: number;
  durationSeconds: number;
  distanceKm: number;
  durationMinutes: number;
  coordinates: { latitude: number; longitude: number }[];
}

// Cache em memória + persistência opcional em AsyncStorage para sobreviver a reinícios do app
const ROUTE_STORAGE_KEY = '@morante_google_routes_cache_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas (rotas TRAFFIC_UNAWARE são estáticas)
const ERROR_COOLDOWN_MS = 60 * 1000; // 1 minuto de cooldown por rota em erro
const MAX_PERSISTED_ROUTES = 100;
// O proxy limita o Google a 20 s; inclui margem para sessão e transporte do cliente.
const REQUEST_TIMEOUT_MS = 30_000;

const routesCache = new Map<string, { result: RouteComputationResult; timestamp: number }>();
const inFlightRoutes = new Map<string, Promise<RouteComputationResult | null>>();
const failedRoutesCooldown = new Map<string, number>();

type StorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

let storageHydrated = false;
let storageHydrationPromise: Promise<void> | null = null;
let cachedStorage: StorageLike | null | undefined;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

async function resolveStorage(): Promise<StorageLike | null> {
  if (cachedStorage !== undefined) return cachedStorage;
  try {
    const mod = await import('@react-native-async-storage/async-storage');
    const candidate = (mod?.default ?? mod) as Partial<StorageLike> | undefined;
    if (candidate && typeof candidate.getItem === 'function' && typeof candidate.setItem === 'function') {
      cachedStorage = candidate as StorageLike;
      return cachedStorage;
    }
  } catch {
    /* ambiente web/testes sem AsyncStorage nativo */
  }
  cachedStorage = null;
  return null;
}

async function ensureStorageHydrated(): Promise<void> {
  if (storageHydrated) return;
  if (!storageHydrationPromise) {
    storageHydrationPromise = (async () => {
      const storage = await resolveStorage();
      if (!storage) {
        storageHydrated = true;
        return;
      }
      try {
        const raw = await storage.getItem(ROUTE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const now = Date.now();
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              if (
                Array.isArray(entry) &&
                typeof entry[0] === 'string' &&
                entry[1]?.result &&
                typeof entry[1]?.timestamp === 'number' &&
                now - entry[1].timestamp < CACHE_TTL_MS &&
                !routesCache.has(entry[0])
              ) {
                routesCache.set(entry[0], entry[1]);
              }
            }
          }
        }
      } catch {
        /* ignore corrupted persisted cache */
      } finally {
        storageHydrated = true;
      }
    })();
  }
  await storageHydrationPromise;
}

function schedulePersistRoutesCache(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void (async () => {
      const storage = await resolveStorage();
      if (!storage) return;
      try {
        const now = Date.now();
        const entries = Array.from(routesCache.entries())
          .filter(([, entry]) => now - entry.timestamp < CACHE_TTL_MS)
          .slice(-MAX_PERSISTED_ROUTES);
        await storage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(entries));
      } catch {
        /* ignore storage quota errors */
      }
    })();
  }, 1500);
}

/**
 * Decodifica uma encoded polyline do Google Maps em uma lista de coordenadas { latitude, longitude }
 */
export function decodePolyline(encoded: string): { latitude: number; longitude: number }[] {
  const points: { latitude: number; longitude: number }[] = [];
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
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({
      latitude: lat / 1e5,
      longitude: lng / 1e5,
    });
  }

  return points;
}

/**
 * Calcula trajeto, distância e polyline entre origem e destino via Google Maps Routes API v2
 */
export async function computeRoute(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number }
): Promise<RouteComputationResult | null> {
  await ensureStorageHydrated();

  // Arredonda coordenadas para ~110m para chave de cache compartilhada com o backend
  const cacheKey = `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}->${destination.latitude.toFixed(3)},${destination.longitude.toFixed(3)}`;
  const cached = routesCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.result;
  }

  const blockedUntil = failedRoutesCooldown.get(cacheKey);
  if (blockedUntil && Date.now() < blockedUntil) {
    return null;
  }

  const pending = inFlightRoutes.get(cacheKey);
  if (pending) return pending;

  const controller = new AbortController();
  const request = withTimeout(
    requestRoute(origin, destination, cacheKey, controller.signal),
    REQUEST_TIMEOUT_MS,
    null,
    'rotas:calculo'
  );
  inFlightRoutes.set(cacheKey, request);
  try {
    return await request;
  } finally {
    controller.abort();
    if (inFlightRoutes.get(cacheKey) === request) inFlightRoutes.delete(cacheKey);
  }
}

async function requestRoute(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  cacheKey: string,
  signal: AbortSignal
): Promise<RouteComputationResult | null> {
  const startTime = Date.now();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (signal.aborted || sessionError || !accessToken) return null;
  const apiBase = (process.env.EXPO_PUBLIC_ERP_API_URL || 'https://morantehub.vercel.app').replace(/\/$/, '');

  try {
    const response = await fetch(`${apiBase}/api/google-routes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ origin, destination }),
      signal,
    });

    const elapsed = Date.now() - startTime;

    if (!response.ok) {
      const errText = await response.text();
      failedRoutesCooldown.set(cacheKey, Date.now() + ERROR_COOLDOWN_MS);
      console.warn('[RoutesService] Erro da API Google Routes:', response.status, errText);
      void MobileApiUsageTracker.record({
        provider: 'google',
        service: 'google_routes',
        operation: 'compute_routes_v2',
        units: 1,
        status: 'ERROR',
        http_status: response.status,
        response_time_ms: elapsed,
        module_source: 'mobile_map_navigation',
        error_message: errText.slice(0, 200),
      });
      return null;
    }

    const data = await response.json();
    if (!data.routes || data.routes.length === 0) {
      failedRoutesCooldown.set(cacheKey, Date.now() + ERROR_COOLDOWN_MS);
      return null;
    }

    const route = data.routes[0];
    const distanceMeters = Number(route.distanceMeters || 0);
    // duration vem no formato string "1234s"
    const durationSeconds = route.duration ? parseInt(route.duration.replace('s', ''), 10) : 0;
    const encodedPolyline = route.polyline?.encodedPolyline || '';
    const coordinates = encodedPolyline ? decodePolyline(encodedPolyline) : [];

    const result: RouteComputationResult = {
      distanceMeters,
      durationSeconds,
      distanceKm: Number((distanceMeters / 1000).toFixed(1)),
      durationMinutes: Math.ceil(durationSeconds / 60),
      coordinates,
    };

    failedRoutesCooldown.delete(cacheKey);
    routesCache.set(cacheKey, { result, timestamp: Date.now() });
    schedulePersistRoutesCache();

    void MobileApiUsageTracker.record({
      provider: 'google',
      service: 'google_routes',
      operation: 'compute_routes_v2',
      units: 1,
      status: 'SUCCESS',
      http_status: 200,
      response_time_ms: elapsed,
      module_source: 'mobile_map_navigation',
    });

    return result;
  } catch (error) {
    failedRoutesCooldown.set(cacheKey, Date.now() + ERROR_COOLDOWN_MS);
    console.warn('[RoutesService] Falha na requisição computeRoutes:', error);
    void MobileApiUsageTracker.record({
      provider: 'google',
      service: 'google_routes',
      operation: 'compute_routes_v2',
      units: 1,
      status: 'ERROR',
      response_time_ms: Date.now() - startTime,
      module_source: 'mobile_map_navigation',
      error_message: String(error).slice(0, 200),
    });
    return null;
  }
}
