import { AddressViaCep } from '../../types/fullAddress.type';

const CEP_CACHE_STORAGE_KEY = 'morante_cep_cache_v1';
const CEP_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias
const MAX_CEP_CACHE_ENTRIES = 300;
const CEP_TIMEOUT_MS = 8_000;

const loadPersistedCepCache = (): Map<string, { data: AddressViaCep; timestamp: number }> => {
  const map = new Map<string, { data: AddressViaCep; timestamp: number }>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = localStorage.getItem(CEP_CACHE_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      parsed.forEach(([cep, entry]) => {
        if (cep && entry?.data && typeof entry.timestamp === 'number' && now - entry.timestamp < CEP_CACHE_TTL_MS) {
          map.set(cep, entry);
        }
      });
    }
  } catch {
    /* ignore corrupted cache */
  }
  return map;
};

const cepCache = loadPersistedCepCache();
const cepInFlight = new Map<string, Promise<AddressViaCep>>();

const persistCepCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const now = Date.now();
    const entries = Array.from(cepCache.entries())
      .filter(([, entry]) => now - entry.timestamp < CEP_CACHE_TTL_MS)
      .slice(-MAX_CEP_CACHE_ENTRIES);
    localStorage.setItem(CEP_CACHE_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* ignore quota errors */
  }
};

export const getAddressByCep = async (cep: string): Promise<AddressViaCep> => {
  const cleanCep = String(cep || '').replace(/\D/g, '');
  if (cleanCep.length !== 8) {
    throw new Error('CEP inválido.');
  }

  const cached = cepCache.get(cleanCep);
  if (cached && Date.now() - cached.timestamp < CEP_CACHE_TTL_MS) {
    return cached.data;
  }

  const pending = cepInFlight.get(cleanCep);
  if (pending) return pending;

  const request = (async (): Promise<AddressViaCep> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CEP_TIMEOUT_MS);
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cep/v1/${cleanCep}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (res.ok && data && !(data as any).error && !(data as any).errors) {
        cepCache.set(cleanCep, { data, timestamp: Date.now() });
        persistCepCache();
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  })();

  cepInFlight.set(cleanCep, request);
  try {
    return await request;
  } finally {
    if (cepInFlight.get(cleanCep) === request) cepInFlight.delete(cleanCep);
  }
};
