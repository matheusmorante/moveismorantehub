import { supabase } from '@/pages/utils/supabaseConfig';
import { type VariationCatalogStats } from '../utils/catalog/registeredVariationCount';
import { registerSessionCacheInvalidator } from '@/context/auth/sessionCacheRegistry';

export interface LoadProductCatalogStatsOptions {
  readonly accountScopeId: string;
  readonly showTestProducts?: boolean;
  readonly mode?: 'standard' | 'composition';
}

let cachedStats: {
  [cacheKey: string]: { data: VariationCatalogStats; timestamp: number };
} = {};

type InFlightStats = {
  promise: Promise<VariationCatalogStats>;
  generation: number;
};

let inFlightStats: { [cacheKey: string]: InFlightStats | null } = {};
let cacheGeneration = 0;

const STATS_CACHE_TTL_MS = 30 * 1000; // 30 segundos de cache

export const invalidateProductCatalogStatsCache = () => {
  cacheGeneration += 1;
  cachedStats = {};
  inFlightStats = {};
};

registerSessionCacheInvalidator(invalidateProductCatalogStatsCache);

/** Loads the product data used by the catalog summary and applies its domain calculation. */
export const loadProductCatalogStats = async (
  options: LoadProductCatalogStatsOptions & { forceRefresh?: boolean }
): Promise<VariationCatalogStats> => {
  const cacheKey = JSON.stringify({
    accountScopeId: options.accountScopeId,
    showTestProducts: options.showTestProducts,
    mode: options.mode,
  });

  const now = Date.now();
  if (!options.forceRefresh) {
    const cached = cachedStats[cacheKey];
    if (cached && now - cached.timestamp < STATS_CACHE_TTL_MS) {
      return cached.data;
    }
    const inFlight = inFlightStats[cacheKey];
    if (inFlight?.generation === cacheGeneration) {
      return inFlight.promise;
    }
  }

  const requestGeneration = cacheGeneration;
  let request: InFlightStats | null = null;
  const fetchPromise = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_product_catalog_stats', {
        p_show_test_products: options.showTestProducts !== false,
        p_mode: options.mode === 'composition' ? 'composition' : 'standard',
      });

      if (error) {
        throw error;
      }

      const raw = (data && typeof data === 'object' ? data : {}) as Partial<VariationCatalogStats>;
      const stats: VariationCatalogStats = {
        total: Number(raw.total || 0),
        published: Number(raw.published || 0),
        hidden: Number(raw.hidden || 0),
        active: Number(raw.active || 0),
        disabled: Number(raw.disabled || 0),
        drafts: Number(raw.drafts || 0),
      };
      if (requestGeneration === cacheGeneration) {
        cachedStats[cacheKey] = { data: stats, timestamp: Date.now() };
      }
      return stats;
    } finally {
      if (request && inFlightStats[cacheKey] === request) {
        inFlightStats[cacheKey] = null;
      }
    }
  })();

  request = { promise: fetchPromise, generation: requestGeneration };
  inFlightStats[cacheKey] = request;
  return fetchPromise;
};
