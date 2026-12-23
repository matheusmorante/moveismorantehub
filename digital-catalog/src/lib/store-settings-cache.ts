import { supabase } from '@/lib/supabase/client';

let cachedStyleSettings: any = null;
let fetchPromise: Promise<any> | null = null;
let fetchedAt = 0;
let generation = 0;
export function invalidateStoreStyleSettings() {
  generation++;
  cachedStyleSettings = null;
  fetchedAt = 0;
  fetchPromise = null;
}

const STYLE_COLUMNS =
  'id, border_width, border_radius, shadow, opportunity_emphasis, button_style, primary_color, accent_color, background_color, hero_overlay, product_image_fit, product_grid_columns, product_grid_gap';
const SERVER_REVALIDATE_SECONDS = 300;
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchStoreStyleSettingsOnServer(): Promise<{ data: any; error: any } | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return null;

  try {
    const url = new URL('/rest/v1/store_style_settings', supabaseUrl);
    url.searchParams.set('select', STYLE_COLUMNS.replace(/\s+/g, ''));
    url.searchParams.set('id', 'eq.true');
    url.searchParams.set('limit', '1');

    const response = await fetch(url, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        Accept: 'application/json',
      },
      next: { revalidate: SERVER_REVALIDATE_SECONDS },
    });

    if (!response.ok) return null;
    const rows = (await response.json()) as unknown;
    const data = Array.isArray(rows) ? (rows[0] ?? null) : null;
    return { data, error: null };
  } catch {
    return null;
  }
}

export async function getCachedStoreStyleSettings() {
  if (typeof window === 'undefined') {
    const serverResult = await fetchStoreStyleSettingsOnServer();
    if (serverResult) return serverResult;
  }

  if (cachedStyleSettings && Date.now() - fetchedAt < CLIENT_CACHE_TTL_MS) {
    return { data: cachedStyleSettings, error: null };
  }

  if (fetchPromise) {
    return fetchPromise;
  }

  fetchPromise = (async () => {
    const currentGeneration = generation;
    try {
      const { data, error } = await supabase
        .from('store_style_settings')
        .select(STYLE_COLUMNS)
        .eq('id', true)
        .maybeSingle();

      if (!error && data && currentGeneration === generation) {
        cachedStyleSettings = data;
        fetchedAt = Date.now();
      }
      return { data, error };
    } finally {
      if (currentGeneration === generation) fetchPromise = null;
    }
  })();

  return fetchPromise;
}
