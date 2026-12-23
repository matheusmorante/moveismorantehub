import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { supabase } from '../services/supabaseClient';
import { completeGoogleSignIn } from '../services/auth/googleAuth';
import { resolveMobileUserProfile } from '../services/auth/mobileAuthProfile';
import { offlineSyncManager } from '../services/offline/offlineSyncManager';
import {
  shouldRunAuthSessionMaintenance,
  shouldSkipProfileRefreshOnTokenRefresh,
} from '../../../shared-utils/auth/authSessionPolicy';
import { getCachedPasswordConfigured } from '../../../shared-utils/auth/passwordCredentialCache';
import { withTimeout } from '../../../shared-utils/core/withTimeout';
import {
  deriveAuthRoleFlags,
  resolveWebDevOverrideProfile,
} from './auth/authProfilePermissions';
import { useRolePermissionsState } from './auth/useRolePermissionsState';
import {
  usePasswordCredentialState,
  type PasswordCredentialStatus,
} from './auth/usePasswordCredentialState';

export type { PasswordCredentialStatus };

interface AuthContextProps {
  userProfile: any;
  setUserProfile: React.Dispatch<React.SetStateAction<any>>;
  loadingProfile: boolean;
  handleLogout: () => Promise<void>;
  isAdmin: boolean;
  isAssemblerDriver: boolean;
  isSeller: boolean;
  canSeeReports: boolean;
  canSeeProducts: boolean;
  canUseProductPermission: (actionId: string) => boolean;
  canUsePermission: (actionId: string, defaultRoles?: readonly string[]) => boolean;
  rolePermissions: Record<string, string[]>;
  rolePermissionsLoaded: boolean;
  rolePermissionsConfirmed: boolean;
  rolePermissionsLoadFailed: boolean;
  reloadRolePermissions: () => void;
  saveRolePermissions: (updates: Record<string, string[]>) => Promise<void>;
  canSeeFinance: boolean;
  canManageStock: boolean;
  passwordCredentialStatus: PasswordCredentialStatus;
  passwordRecoveryInProgress: boolean;
  refreshPasswordCredentialStatus: (userId?: string) => Promise<boolean>;
  createPasswordCredential: (password: string, confirmation: string) => Promise<void>;
  beginPasswordRecovery: () => void;
  endPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

const AUTH_PROFILE_TIMEOUT_MS = 15_000;

const createFallbackProfile = (session: any) => {
  const user = session?.user;
  if (!user) return null;

  return {
    id: user.id,
    fullName:
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'Usuário',
    email: user.email,
    avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
    role: 'pending',
    roles: [],
    active: true,
  };
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [userProfile, setUserProfile] = useState<any>(() => resolveWebDevOverrideProfile());
  const [loadingProfile, setLoadingProfile] = useState(() => !resolveWebDevOverrideProfile());
  const authSyncId = useRef(0);
  const resolvedSessionUserIdRef = useRef<string | null>(null);
  const resolvedProfileAtRef = useRef<number>(0);

  const {
    passwordCredentialStatus,
    setPasswordCredentialStatus,
    passwordRecoveryInProgress,
    beginPasswordRecovery,
    endPasswordRecovery,
    refreshPasswordCredentialStatus,
    createPasswordCredential,
    resetPasswordCredentialState,
  } = usePasswordCredentialState();

  const profileAccessKey = userProfile?.id || userProfile?.email || null;
  const {
    rolePermissions,
    rolePermissionsLoaded,
    rolePermissionsConfirmed,
    rolePermissionsLoadFailed,
    reloadRolePermissions,
    saveRolePermissions,
  } = useRolePermissionsState(profileAccessKey);

  const handleLogout = async () => {
    try {
      const previousUserId = resolvedSessionUserIdRef.current ?? userProfile?.id ?? undefined;
      resolvedSessionUserIdRef.current = null;
      resolvedProfileAtRef.current = 0;
      offlineSyncManager.setCurrentUserId(null);
      await supabase.auth.signOut();
      setUserProfile(null);
      resetPasswordCredentialState(previousUserId);
    } catch (err) {
      console.warn('[Logout] Erro:', err);
    }
  };

  const syncAuthProfile = async (session: any, checkPasswordCredential = true) => {
    const syncId = ++authSyncId.current;
    const isCurrentSync = () => authSyncId.current === syncId;
    const fallbackProfile = createFallbackProfile(session);

    try {
      offlineSyncManager.setCurrentUserId(session?.user?.id ?? null);
      const webDevOverride = resolveWebDevOverrideProfile();
      if (webDevOverride) {
        if (isCurrentSync()) {
          setUserProfile(webDevOverride);
          setPasswordCredentialStatus('idle');
        }
        return;
      }

      if (isCurrentSync()) setLoadingProfile(true);
      const profileRequest = resolveMobileUserProfile(session).then((profile) => {
        if (isCurrentSync()) {
          if (session?.user?.id && profile) {
            resolvedSessionUserIdRef.current = session.user.id;
            resolvedProfileAtRef.current = Date.now();
          }
          setUserProfile(profile);
        }
        return profile;
      });
      const profile = await withTimeout(
        profileRequest,
        AUTH_PROFILE_TIMEOUT_MS,
        fallbackProfile,
        'perfil móvel'
      );
      if (isCurrentSync()) {
        setUserProfile(profile);
        if (session?.user?.id && profile) resolvedSessionUserIdRef.current = session.user.id;
      }

      if (session?.user && checkPasswordCredential) {
        try {
          await refreshPasswordCredentialStatus(session.user.id);
        } catch (err) {
          console.warn('[AuthChange] Não foi possível confirmar a credencial de senha:', err);
        }
      } else if (isCurrentSync() && !session?.user) {
        resolvedSessionUserIdRef.current = null;
        resolvedProfileAtRef.current = 0;
        setPasswordCredentialStatus('idle');
      }
    } catch (err) {
      console.warn('[AuthChange] Erro ao processar autenticação:', err);
      if (isCurrentSync()) {
        setUserProfile(fallbackProfile);
        setPasswordCredentialStatus(session?.user ? 'error' : 'idle');
      }
    } finally {
      if (isCurrentSync()) setLoadingProfile(false);
    }
  };

  const handleDeepLinkUrl = async (url: string) => {
    if (!url) return;
    try {
      if (!url.includes('code=') && !url.includes('access_token=') && !url.includes('error='))
        return;

      setLoadingProfile(true);
      const session = await completeGoogleSignIn(url);
      if (session) {
        console.log('[DeepLink] Sessão ativada com sucesso');
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    } catch {
      console.warn('[DeepLink] Falha ao processar URL');
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    let initialAuthSyncStarted = false;
    const syncInitialAuthSessionOnce = (session: any) => {
      if (initialAuthSyncStarted) return;
      initialAuthSyncStarted = true;
      const uid = session?.user?.id;
      setPasswordCredentialStatus(
        uid ? (getCachedPasswordConfigured(uid) ? 'configured' : 'checking') : 'idle'
      );
      void syncAuthProfile(session, true);
    };

    const initialUrlPromise =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? Promise.resolve(window.location.href)
        : Linking.getInitialURL();
    initialUrlPromise.then((url) => {
      if (url) void handleDeepLinkUrl(url);
    });

    const deepLinkSubscription = Linking.addEventListener('url', (event) => {
      if (event.url) void handleDeepLinkUrl(event.url);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('[AuthChange] Event:', event);
      if (event === 'INITIAL_SESSION') {
        syncInitialAuthSessionOnce(session);
        return;
      }
      const isDuplicateSignedIn =
        event === 'SIGNED_IN' &&
        Boolean(session?.user?.id) &&
        resolvedSessionUserIdRef.current === session?.user?.id;
      const normalizedEvent = isDuplicateSignedIn ? 'TOKEN_REFRESHED' : event;
      const runSessionMaintenance = shouldRunAuthSessionMaintenance(normalizedEvent);
      if (
        shouldSkipProfileRefreshOnTokenRefresh(
          normalizedEvent,
          resolvedSessionUserIdRef.current,
          session?.user?.id,
          resolvedProfileAtRef.current
        )
      ) {
        return;
      }
      if (session?.user && runSessionMaintenance) {
        setPasswordCredentialStatus(
          getCachedPasswordConfigured(session.user.id) ? 'configured' : 'checking'
        );
      } else if (!session?.user) {
        if (event === 'SIGNED_OUT') resetPasswordCredentialState(resolvedSessionUserIdRef.current ?? undefined);
        else setPasswordCredentialStatus('idle');
        resolvedSessionUserIdRef.current = null;
        resolvedProfileAtRef.current = 0;
      }
      setTimeout(() => {
        void syncAuthProfile(session, runSessionMaintenance);
      }, 0);
    });

    const authTimeout = setTimeout(() => {
      setLoadingProfile(false);
    }, 3500);

    const webDevOverride = resolveWebDevOverrideProfile();
    if (webDevOverride) {
      clearTimeout(authTimeout);
      setUserProfile(webDevOverride);
      setPasswordCredentialStatus('idle');
      setLoadingProfile(false);
      return () => {
        subscription.unsubscribe();
        deepLinkSubscription.remove();
      };
    }

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        clearTimeout(authTimeout);
        syncInitialAuthSessionOnce(session);
      })
      .catch((err) => {
        clearTimeout(authTimeout);
        setLoadingProfile(false);
        console.warn('[Auth] Não foi possível carregar a sessão inicial:', err);
      });

    return () => {
      subscription.unsubscribe();
      deepLinkSubscription.remove();
    };
  }, []);

  const roleFlags = deriveAuthRoleFlags(userProfile, rolePermissions, rolePermissionsLoaded);

  return (
    <AuthContext.Provider
      value={{
        userProfile,
        setUserProfile,
        loadingProfile,
        handleLogout,
        ...roleFlags,
        rolePermissions,
        rolePermissionsLoaded,
        rolePermissionsConfirmed,
        rolePermissionsLoadFailed,
        reloadRolePermissions,
        saveRolePermissions,
        passwordCredentialStatus,
        passwordRecoveryInProgress,
        refreshPasswordCredentialStatus,
        createPasswordCredential,
        beginPasswordRecovery,
        endPasswordRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
