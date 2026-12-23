import { useState, useEffect } from 'react';
import { supabase } from '@/pages/utils/supabaseConfig';
import { AppSettings } from './types';
import { getDefaultSettings, SETTINGS_KEY, SETTINGS_ID, SUPABASE_SETTINGS_TABLE } from './defaults';
import { migrateSettings } from './migrations';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

/**
 * Helper to deep merge objects
 */
export const deepMerge = (target: any, source: any) => {
  if (!source) return target;
  const output = { ...target };

  Object.keys(source).forEach((key) => {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!(key in target)) {
        output[key] = source[key];
      } else {
        output[key] = deepMerge(target[key], source[key]);
      }
    } else {
      output[key] = source[key];
    }
  });

  return output;
};

/**
 * Carrega configurações mesclando defaults, localStorage e migrações
 */
export const getSettings = (): AppSettings => {
  const defaults = getDefaultSettings();
  let saved: string | null;
  try { saved = localStorage.getItem(SETTINGS_KEY); } catch { return defaults; }

  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      const hadLegacySecrets = Boolean(parsed) && (
        [
          'certificateBase64',
          'certificatePassword',
          'certificateFileName',
          'cscToken',
          'openRouteServiceApiKey',
          'googleMapsApiKey',
          'geminiApiKey',
          'blingConfig',
        ].some((key) => Object.prototype.hasOwnProperty.call(parsed, key)) ||
        Boolean(
          parsed.whatsappConfig &&
            Object.prototype.hasOwnProperty.call(parsed.whatsappConfig, 'accessToken')
        ) ||
        (Array.isArray(parsed.importMappings) &&
          parsed.importMappings.some((mapping: any) =>
            [mapping?.id, mapping?.name].some(
              (value) => typeof value === 'string' && /bling/i.test(value)
            )
          ))
      );
      const migrated = migrateSettings(parsed);
      if (hadLegacySecrets) localStorage.setItem(SETTINGS_KEY, JSON.stringify(migrated));
      return deepMerge(defaults, migrated);
    } catch {
      return defaults;
    }
  }
  return defaults;
};

const settingsSubscribers = new Set<(settings: AppSettings) => void>();
const SETTINGS_REMOTE_CACHE_TTL_MS = 2 * 60_000;
let settingsRevision = 0;
let lastRemoteRevision = -1;
let lastRemoteSnapshot: string | null = null;
let lastRemoteReadAt = 0;
let lastRemoteReadSessionRevision = -1;
let lastRemoteReadUserId: string | null = null;
let settingsSessionRevision = 0;
let settingsSessionUserId: string | null = null;
let settingsSessionReady = false;
const settingsReadsInFlight = new Map<string, Promise<any | null>>();
const canonicalSettings = (value: unknown): string => JSON.stringify(value, (_key, entry) =>
  entry && typeof entry === 'object' && !Array.isArray(entry)
    ? Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left.localeCompare(right)))
    : entry);

// A single module-level listener scopes shared reads to one auth session. Keep
// this callback synchronous: Supabase auth callbacks must not wait on Supabase.
supabase.auth?.onAuthStateChange?.((_event, session) => {
  settingsSessionRevision++;
  settingsSessionUserId = session?.user?.id ?? null;
  settingsSessionReady = true;
  lastRemoteRevision = -1;
  lastRemoteSnapshot = null;
  lastRemoteReadAt = 0;
  lastRemoteReadSessionRevision = -1;
  lastRemoteReadUserId = null;
});

const readSettingsOnce = (revision: number, sessionRevision: number, userId: string | null) => {
  const key = JSON.stringify([SUPABASE_SETTINGS_TABLE, SETTINGS_ID, userId, sessionRevision, revision]);
  const existing = settingsReadsInFlight.get(key);
  if (existing) return existing;

  const request = withTimeout(supabase
    .from(SUPABASE_SETTINGS_TABLE)
    .select('data')
    .eq('id', SETTINGS_ID)
    .single(), 15_000, null, 'configuracoes:consultar');
  settingsReadsInFlight.set(key, request);
  void request.then(
    () => { if (settingsReadsInFlight.get(key) === request) settingsReadsInFlight.delete(key); },
    () => { if (settingsReadsInFlight.get(key) === request) settingsReadsInFlight.delete(key); },
  );
  return request;
};

export const notifySettingsSubscribers = (settings: AppSettings) => {
  settingsRevision++;
  settingsSubscribers.forEach((cb) => {
    try {
      cb(settings);
    } catch (e) {
      console.error('Erro ao notificar subscriber de configurações:', e);
    }
  });
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === SETTINGS_KEY) {
      lastRemoteReadAt = 0;
      notifySettingsSubscribers(getSettings());
    }
  });
}

/**
 * Inicialização e assinatura de configurações com Supabase
 */
export const subscribeToSettings = (callback: (settings: AppSettings) => void, options?: {
  onRemoteLoad: (result: { confirmed: boolean; message?: string }) => void;
}) => {
  settingsSubscribers.add(callback);
  const defaults = getDefaultSettings();
  // Initial load from localStorage for speed
  callback(getSettings());

  // Passive readers reuse a recently confirmed remote read in the same session.
  // Callers requesting confirmation (onRemoteLoad) always read fresh from Supabase.
  const canReuseRecentRemoteRead =
    !options?.onRemoteLoad &&
    settingsSessionReady &&
    lastRemoteReadAt > 0 &&
    Date.now() - lastRemoteReadAt < SETTINGS_REMOTE_CACHE_TTL_MS &&
    lastRemoteReadSessionRevision === settingsSessionRevision &&
    lastRemoteReadUserId === settingsSessionUserId &&
    lastRemoteRevision === settingsRevision;

  if (canReuseRecentRemoteRead) {
    return () => {
      settingsSubscribers.delete(callback);
    };
  }

  // Initial load from Supabase
  let active = true; const revision = settingsRevision;
  const sessionRevision = settingsSessionRevision;
  const sessionUserId = settingsSessionUserId;
  const sessionReady = settingsSessionReady;
  const read = sessionReady
    ? readSettingsOnce(revision, sessionRevision, sessionUserId)
    : withTimeout(supabase
      .from(SUPABASE_SETTINGS_TABLE)
      .select('data')
      .eq('id', SETTINGS_ID)
      .single(), 15_000, null, 'configuracoes:consultar');
  void read
    .then((response) => {
      if (!active) return;
      if (sessionRevision !== settingsSessionRevision || sessionUserId !== settingsSessionUserId) {
        options?.onRemoteLoad({ confirmed: false, message: 'A sessão mudou durante a consulta. Carregue novamente.' });
        return;
      }
      const { data, error } = response || {};
      if (data && !error) {
        const settingsFromCloud = data.data as any;
        const migrated = migrateSettings(settingsFromCloud);
        const mergedSettings = deepMerge(defaults, migrated);
        const remoteSnapshot = canonicalSettings(mergedSettings);
        if (revision !== settingsRevision) {
          // Another subscriber may have just published this same remote read.
          // A write or a different response must still invalidate the older read.
          const sameRemoteRead = settingsRevision === lastRemoteRevision && remoteSnapshot === lastRemoteSnapshot;
          options?.onRemoteLoad({ confirmed: sameRemoteRead, ...(!sameRemoteRead && {
            message: 'A configuração mudou durante a consulta. Carregue novamente antes de editar.',
          }) });
          return;
        }
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(mergedSettings)); } catch { /* The remote read remains authoritative when cache is unavailable. */ }
        lastRemoteSnapshot = remoteSnapshot;
        lastRemoteRevision = settingsRevision + 1;
        lastRemoteReadAt = Date.now();
        lastRemoteReadSessionRevision = sessionRevision;
        lastRemoteReadUserId = sessionUserId;
        notifySettingsSubscribers(mergedSettings);
        options?.onRemoteLoad({ confirmed: true });
      } else {
        options?.onRemoteLoad({ confirmed: false, message: 'Não foi possível confirmar as configurações na nuvem. Tente carregar novamente.' });
      }
    }).catch(() => {
      if (active) options?.onRemoteLoad({ confirmed: false, message: 'Não foi possível carregar as configurações. Tente novamente.' });
    });

  return () => {
    active = false;
    settingsSubscribers.delete(callback);
  };
};

/**
 * Persiste configurações no localStorage (local-first) e na nuvem (Supabase)
 */
export function saveSettings(settings: AppSettings): Promise<void>;
export function saveSettings(settings: AppSettings, options: { confirm: true; isCurrent?: () => boolean }): Promise<{ confirmed: boolean; cached: boolean }>;
export async function saveSettings(settings: AppSettings, options?: { confirm: true; isCurrent?: () => boolean }): Promise<void | { confirmed: boolean; cached: boolean }> {
  const safeSettings = migrateSettings({ ...settings });
  if (options?.confirm) {
    const current = options.isCurrent ?? (() => true);
    if (!current()) return { confirmed: false, cached: false };
    settingsRevision++;
    lastRemoteReadAt = 0;
    const uncertain = () => Object.assign(new Error('A configuração não foi confirmada. Recarregue e confira antes de repetir.'), { uncertain: true });
    let response;
    try {
      response = await withTimeout(supabase.from(SUPABASE_SETTINGS_TABLE).upsert({ id: SETTINGS_ID, data: safeSettings }).select('id,data').single(), 20_000, null, 'configuracoes:salvar-confirmado');
    } catch { throw uncertain(); }
    if (!response || response.status === 0) throw uncertain();
    if (response.error) {
      const code = response.error.code;
      if (!code || code.startsWith('08') || ['40003', 'PGRST116'].includes(code)) throw uncertain();
      throw new Error('Não foi possível salvar a configuração na nuvem. Confira as permissões.');
    }
    const canonical = (value: unknown) => JSON.stringify(value, (_key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)) : entry);
    if (response.data?.id !== SETTINGS_ID || canonical(response.data?.data) !== canonical(safeSettings)) throw uncertain();
    if (!current()) return { confirmed: false, cached: false };
    let cached = false;
    try { const serialized = JSON.stringify(safeSettings); localStorage.setItem(SETTINGS_KEY, serialized); cached = localStorage.getItem(SETTINGS_KEY) === serialized; } catch { /* Cloud confirmation remains authoritative. */ }
    notifySettingsSubscribers(safeSettings);
    return { confirmed: true, cached };
  }
  // 1. Save to localStorage (Local First)
  lastRemoteReadAt = 0;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(safeSettings));
  notifySettingsSubscribers(safeSettings);

  // 2. Save to Supabase (Cloud Persistence)
  try {
    const { error } = await supabase
      .from(SUPABASE_SETTINGS_TABLE)
      .upsert({ id: SETTINGS_ID, data: safeSettings });

    if (error) throw error;
  } catch (error) {
    console.error('Erro ao persistir configurações no Supabase:', error);
  }
}

/**
 * Hook React para obter configurações sincronizadas e reativas
 */
export const useSettings = (enabled = true): AppSettings => {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings());

  useEffect(() => {
    if (!enabled) return;
    return subscribeToSettings((newSettings) => {
      setSettings(newSettings);
    });
  }, [enabled]);

  return settings;
};
