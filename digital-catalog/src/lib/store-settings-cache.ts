import * as React from 'react';
import { supabase } from '@/lib/supabase/client';

let cachedStyleSettings: any = null;
let fetchPromise: Promise<any> | null = null;
let fetchedAt = 0;
let generation = 0;
const STYLE_COLUMNS =
  'id, border_width, border_radius, shadow, opportunity_emphasis, button_style, primary_color, accent_color, background_color, hero_overlay, product_image_fit, product_grid_columns, product_grid_gap';
const SERVER_REVALIDATE_SECONDS = 300;
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const SESSION_STORAGE_KEY = 'morantehub_store_style_settings';

function readSessionCache(): any | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: unknown; fetchedAt?: unknown };
    if (
      parsed &&
      parsed.data &&
      typeof parsed.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < CLIENT_CACHE_TTL_MS
    ) {
      return parsed.data;
    }
  } catch {
    // Ignore storage access or parse errors in private browsing modes.
  }
  return null;
}

function writeSessionCache(data: any, timestamp: number) {
  if (typeof window === 'undefined' || !data) return;
  try {
    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ data, fetchedAt: timestamp })
    );
  } catch {
    // Ignore storage quota or security errors.
  }
}

export function invalidateStoreStyleSettings() {
  generation++;
  cachedStyleSettings = null;
  fetchedAt = 0;
  fetchPromise = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  }
}

export function seedStoreStyleSettings(data: any) {
  if (!data || typeof window === 'undefined') return;
  const now = Date.now();
  cachedStyleSettings = data;
  fetchedAt = now;
  writeSessionCache(data, now);
}

async function runStoreStyleSettingsServerFetch(): Promise<{ data: any; error: any } | null> {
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

const reactCache = (React as { cache?: <T extends (...args: any[]) => any>(fn: T) => T }).cache;
const fetchStoreStyleSettingsOnServer =
  typeof window === 'undefined' && typeof reactCache === 'function'
    ? reactCache(runStoreStyleSettingsServerFetch)
    : runStoreStyleSettingsServerFetch;

export async function getCachedStoreStyleSettings() {
  if (typeof window === 'undefined') {
    const serverResult = await fetchStoreStyleSettingsOnServer();
    if (serverResult) return serverResult;
  }

  if (cachedStyleSettings && Date.now() - fetchedAt < CLIENT_CACHE_TTL_MS) {
    return { data: cachedStyleSettings, error: null };
  }

  const sessionCached = readSessionCache();
  if (sessionCached) {
    cachedStyleSettings = sessionCached;
    fetchedAt = Date.now();
    return { data: sessionCached, error: null };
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
        const now = Date.now();
        cachedStyleSettings = data;
        fetchedAt = now;
        writeSessionCache(data, now);
      }
      return { data, error };
    } finally {
      if (currentGeneration === generation) fetchPromise = null;
    }
  })();

  return fetchPromise;
}
