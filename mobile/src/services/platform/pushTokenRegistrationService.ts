import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '../supabaseClient';

export interface NotificationChannelHelpers {
  setupNotificationChannel: () => Promise<void>;
  ensureNotificationPermissions: () => Promise<boolean>;
}

interface PushTokenListenerModule {
  addPushTokenListener?: (listener: (tokenData: { data?: string }) => void) => {
    remove?: () => void;
  };
}

const DEFAULT_EAS_PROJECT_ID = 'dd556f93-9a32-4219-84a2-378b626f09ae';

let lastPushTokenRegistrationError: string | null = null;

export const getLastPushTokenRegistrationError = (): string | null => lastPushTokenRegistrationError;

export function getNotificationErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string' &&
    (error as { message: string }).message
  ) {
    return (error as { message: string }).message;
  }
  return String(error);
}

/**
 * Salva ou atualiza o push token na tabela do Supabase
 */
export const savePushTokenToSupabase = async (token: string): Promise<boolean> => {
  try {
    if (!token) return false;
    const { error } = await supabase.from('push_tokens').upsert(
      [
        {
          token,
          device_info: { os: Platform.OS, updatedAt: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'token' },
    );
    if (error) throw error;
    console.log('[PushToken] Sincronizado no Supabase com sucesso.');
    return true;
  } catch (err) {
    lastPushTokenRegistrationError = `Não foi possível salvar o token no Supabase: ${getNotificationErrorMessage(err)}`;
    console.warn('[PushToken] Erro ao salvar no Supabase:', err);
    return false;
  }
};

/**
 * Obtém e registra o Push Token do aparelho no Supabase com tolerância a falhas e retries
 */
export const registerPushToken = async (
  helpers: NotificationChannelHelpers,
): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') return null;
    lastPushTokenRegistrationError = null;

    // O Expo Go não oferece push remoto no Android (SDK 53+). Notificações
    // locais continuam disponíveis; o registro remoto ocorre em builds nativas.
    if (Platform.OS === 'android' && isRunningInExpoGo()) {
      lastPushTokenRegistrationError =
        'Push remoto no Android requer uma development build ou versão instalada do app. Notificações locais continuam disponíveis no Expo Go.';
      return null;
    }

    await helpers.setupNotificationChannel();
    const hasPermission = await helpers.ensureNotificationPermissions();
    if (!hasPermission) {
      lastPushTokenRegistrationError =
        'A permissão de notificações não foi concedida neste aplicativo.';
      console.warn('[PushToken] Sem permissão de notificação.');
      return null;
    }

    const projectId =
      (Constants?.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
        ?.projectId ??
      (Constants?.easConfig as { projectId?: string } | undefined)?.projectId ??
      DEFAULT_EAS_PROJECT_ID;

    let token: string | null = null;
    let lastError: unknown = null;

    // Tenta obter o token até 3 vezes com pequeno intervalo
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
        token = tokenData?.data || null;
        if (token) break;
      } catch (err: unknown) {
        lastError = err;
        console.warn(`[PushToken] Tentativa ${attempt} falhou:`, getNotificationErrorMessage(err));
        if (attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
    }

    // Fallback sem parâmetro caso a chamada com projectId tenha falhado
    if (!token) {
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync().catch((err: unknown) => {
          lastError = err;
          console.warn('[PushToken] Fallback sem projectId falhou:', getNotificationErrorMessage(err));
          return null;
        });
        token = tokenData?.data || null;
      } catch (err: unknown) {
        lastError = err;
      }
    }

    if (token) {
      const wasSaved = await savePushTokenToSupabase(token);
      if (wasSaved) return token;
      return null;
    }

    if (lastError) {
      const message = getNotificationErrorMessage(lastError);
      lastPushTokenRegistrationError = `O Firebase não gerou o token do aparelho: ${message}`;
      console.warn('[PushToken] Erro final ao obter token:', message);
    } else {
      lastPushTokenRegistrationError = 'O Firebase não retornou um token para este aparelho.';
    }
  } catch (err) {
    lastPushTokenRegistrationError = `Erro ao registrar o token: ${getNotificationErrorMessage(err)}`;
    console.warn('[PushToken] Erro ao registrar:', err);
  }
  return null;
};

/**
 * Registra listener global para renovações de token do FCM
 */
export const initPushTokenListeners = (): (() => void) => {
  try {
    if (Platform.OS === 'web' || (Platform.OS === 'android' && isRunningInExpoGo())) {
      return () => {};
    }

    // Escuta novas emissões/renovações de token pelo Google FCM
    const notificationsModule = Notifications as unknown as PushTokenListenerModule;
    if (typeof notificationsModule.addPushTokenListener === 'function') {
      const sub = notificationsModule.addPushTokenListener((tokenData) => {
        if (tokenData?.data) {
          void savePushTokenToSupabase(tokenData.data);
        }
      });

      return () => {
        sub?.remove?.();
      };
    }
    return () => {};
  } catch (err) {
    console.warn('[PushToken] Erro ao registrar listener de token:', err);
    return () => {};
  }
};
