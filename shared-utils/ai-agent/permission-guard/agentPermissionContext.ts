import { normalizePermissionRoles, type ProductPermissionRole } from '../../productPermissions';

export interface AgentPermissionContext {
  userId?: string;
  role?: unknown;
  roles?: readonly unknown[] | null;
  rolePermissions?: Record<string, readonly string[] | undefined>;
  enforced?: boolean;
}

export interface AgentPermissionCheckResult {
  allowed: boolean;
  requiredActions: string[];
  code?: string;
  error?: string;
}

let activePermissionContext: AgentPermissionContext | null = null;
let cachedRuntimeContext: {
  userId: string;
  context: AgentPermissionContext;
  expiresAt: number;
} | null = null;

export const setActiveAgentPermissionContext = (context: AgentPermissionContext | null): void => {
  activePermissionContext = context;
};

export const clearCachedRuntimeAgentPermissionContext = (): void => {
  cachedRuntimeContext = null;
  activePermissionContext = null;
};

export const getActiveAgentPermissionContext = (): AgentPermissionContext | null =>
  activePermissionContext;

export const extractNormalizedRoles = (
  context?: AgentPermissionContext | null
): ProductPermissionRole[] => {
  if (!context) return [];
  const rawRoles =
    Array.isArray(context.roles) && context.roles.length > 0
      ? context.roles
      : context.role !== undefined && context.role !== null
        ? [context.role]
        : [];
  return normalizePermissionRoles(rawRoles);
};

export const isPermissionContextEnforced = (
  context?: AgentPermissionContext | null
): boolean => {
  const effective = context ?? activePermissionContext;
  if (!effective) return false;
  return effective.enforced !== false;
};

/** Resolve e armazena em cache (60s) o perfil e permissões em runtime a partir da sessão Supabase. */
export const resolveRuntimeAgentPermissionContext = async (
  supabaseClient?: any,
  explicitContext?: AgentPermissionContext | null
): Promise<AgentPermissionContext | null> => {
  if (explicitContext && isPermissionContextEnforced(explicitContext)) {
    return explicitContext;
  }
  if (activePermissionContext && isPermissionContextEnforced(activePermissionContext)) {
    return activePermissionContext;
  }
  if (!supabaseClient?.auth || typeof supabaseClient.auth.getSession !== 'function') {
    return null;
  }

  try {
    const sessionRes = await supabaseClient.auth.getSession();
    const userId = sessionRes?.data?.session?.user?.id;
    if (!userId) return null;

    if (
      cachedRuntimeContext &&
      cachedRuntimeContext.userId === userId &&
      Date.now() < cachedRuntimeContext.expiresAt
    ) {
      return cachedRuntimeContext.context;
    }

    const [profileRes, settingsRes] = await Promise.all([
      supabaseClient
        .from('profiles')
        .select('role, roles')
        .eq('id', userId)
        .maybeSingle(),
      supabaseClient
        .from('settings')
        .select('rolePermissions:data->rolePermissions')
        .eq('id', 'app')
        .maybeSingle(),
    ]);

    const profile = profileRes?.data;
    const context: AgentPermissionContext = {
      role: profile?.role,
      roles: Array.isArray(profile?.roles) ? profile.roles : undefined,
      rolePermissions:
        settingsRes?.data?.rolePermissions &&
        typeof settingsRes.data.rolePermissions === 'object'
          ? settingsRes.data.rolePermissions
          : undefined,
      enforced: true,
    };

    cachedRuntimeContext = {
      userId,
      context,
      expiresAt: Date.now() + 60_000,
    };
    return context;
  } catch {
    return null;
  }
};
