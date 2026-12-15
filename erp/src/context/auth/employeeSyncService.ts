import { supabase } from '@/pages/utils/supabaseConfig';
import { withTimeout } from '../../../../shared-utils/core/withTimeout';
import type { Profile, UserRole } from './auth.types';

export interface SyncEmployeeParams {
  userEmail: string;
  googleName?: string;
  profileData: Profile;
  isMaster: boolean;
  supabaseClient?: typeof supabase;
}

const employeeSyncsInFlight = new Map<string, Promise<void>>();
const EMPLOYEE_SYNC_CACHE_PREFIX = 'mh_employee_synced_v1:';
const EMPLOYEE_SYNC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const employeeSyncMemoryCache = new Map<string, { empName: string; expiresAt: number }>();

const getCachedEmployeeSyncName = (email: string): string | null => {
  const now = Date.now();
  const mem = employeeSyncMemoryCache.get(email);
  if (mem) {
    if (mem.expiresAt > now) return mem.empName;
    employeeSyncMemoryCache.delete(email);
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(`${EMPLOYEE_SYNC_CACHE_PREFIX}${email}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { empName?: string; expiresAt?: number };
    if (typeof parsed?.empName === 'string' && typeof parsed?.expiresAt === 'number' && parsed.expiresAt > now) {
      employeeSyncMemoryCache.set(email, { empName: parsed.empName, expiresAt: parsed.expiresAt });
      return parsed.empName;
    }
    window.localStorage?.removeItem(`${EMPLOYEE_SYNC_CACHE_PREFIX}${email}`);
  } catch {
    // Ignore storage errors
  }
  return null;
};

const markEmployeeSynced = (email: string, empName: string): void => {
  const entry = { empName, expiresAt: Date.now() + EMPLOYEE_SYNC_CACHE_TTL_MS };
  employeeSyncMemoryCache.set(email, entry);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(`${EMPLOYEE_SYNC_CACHE_PREFIX}${email}`, JSON.stringify(entry));
  } catch {
    // Ignore storage errors
  }
};

export const clearEmployeeSyncCache = (userEmail?: string): void => {
  if (!userEmail) {
    employeeSyncMemoryCache.clear();
    return;
  }
  const normalized = userEmail.trim().toLowerCase();
  employeeSyncMemoryCache.delete(normalized);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(`${EMPLOYEE_SYNC_CACHE_PREFIX}${normalized}`);
  } catch {
    // Ignore storage errors
  }
};

/**
 * Garante que o usuário autenticado sincronize seu registro de colaborador
 * na tabela people (1 registro por e-mail), sem duplicidades.
 */
export async function syncEmployeeRecord(params: SyncEmployeeParams): Promise<void> {
  const normalizedEmail = params.userEmail.trim().toLowerCase();
  if (!normalizedEmail || !params.profileData) return;

  const expectedEmpName =
    params.googleName ||
    params.profileData?.full_name ||
    normalizedEmail.split('@')[0] ||
    (params.isMaster ? 'Matheus Morante' : 'Colaborador');
  const cachedEmpName = getCachedEmployeeSyncName(normalizedEmail);
  if (cachedEmpName !== null && (!params.googleName || cachedEmpName === expectedEmpName)) {
    return;
  }

  const inFlight = employeeSyncsInFlight.get(normalizedEmail);
  if (inFlight) return inFlight;

  const sync = syncEmployeeRecordOnce({ ...params, userEmail: normalizedEmail });
  employeeSyncsInFlight.set(normalizedEmail, sync);
  try {
    await sync;
  } finally {
    if (employeeSyncsInFlight.get(normalizedEmail) === sync)
      employeeSyncsInFlight.delete(normalizedEmail);
  }
}

async function syncEmployeeRecordOnce({
  userEmail,
  googleName,
  profileData,
  isMaster,
  supabaseClient = supabase,
}: SyncEmployeeParams): Promise<void> {
  if (!userEmail || !profileData) return;

  try {
    const lookup = await withTimeout(
      supabaseClient
        .from('people')
        .select('id,email,full_name')
        .eq('person_type', 'employees')
        .or('deleted.eq.false,deleted.is.null')
        .ilike('email', userEmail)
        .order('updated_at', { ascending: false })
        .order('id', { ascending: true })
        .limit(1),
      4000,
      null,
      'people.select'
    );
    if (!lookup || lookup.error) {
      console.warn(
        '[Auth] Não foi possível confirmar se o colaborador já existe; sincronização ignorada.'
      );
      return;
    }
    const existingEmps = lookup.data;

    const empName =
      googleName ||
      profileData?.full_name ||
      userEmail.split('@')[0] ||
      (isMaster ? 'Matheus Morante' : 'Colaborador');

    if (existingEmps && existingEmps.length > 0) {
      // Colaborador já existe com esse e-mail: atualiza se nome não preenchido ou genérico
      const primaryEmp = existingEmps[0];
      if (
        googleName &&
        (!primaryEmp.full_name || primaryEmp.full_name === userEmail.split('@')[0])
      ) {
        const { error: updateErr } = await supabaseClient
          .from('people')
          .update({
            full_name: empName,
            updated_at: new Date().toISOString(),
          })
          .eq('id', primaryEmp.id);
        if (!updateErr) markEmployeeSynced(userEmail, empName);
      } else {
        markEmployeeSynced(userEmail, String(primaryEmp.full_name || empName));
      }
    } else {
      // Nenhum colaborador usa esse e-mail: cria exatamente 1 colaborador inicial
      console.log(
        '[Auth] Criando colaborador para novo usuário logado via Google:',
        userEmail
      );
      const defaultRole: UserRole = isMaster ? 'administrator' : (profileData?.role || 'pending');
      const defaultRoles: UserRole[] = isMaster
        ? ['administrator']
        : profileData?.roles?.length
          ? profileData.roles
          : [defaultRole];

      const { error: insertErr } = await supabaseClient.from('people').insert([
        {
          person_type: 'employees',
          person_type_pf_pj: 'PF',
          full_name: empName,
          email: userEmail,
          position: profileData?.position || 'Sem Cargo Definido',
          active: true,
          is_draft: false,
          deleted: false,
          address: {
            noAddress: true,
            street: '',
            city: '',
            state: '',
            cep: '',
            role: defaultRole,
            roles: defaultRoles,
          },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
      if (!insertErr) markEmployeeSynced(userEmail, empName);
    }
  } catch (empErr) {
    console.warn('[Auth] Aviso ao sincronizar colaborador para usuário:', empErr);
  }
}
