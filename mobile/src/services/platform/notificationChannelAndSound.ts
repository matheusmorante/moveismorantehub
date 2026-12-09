import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { NOTIFICATION_SOUND_URL } from '../supabaseClient';
import {
  GENERAL_NOTIFICATION_CHANNEL,
  ORDER_CANCELLED_CHANNEL,
  ORDER_UPDATED_CHANNEL,
  SCHEDULED_ORDER_CHANNEL,
} from '../../utils/notificationSoundRouting';

interface AndroidNotificationEnums {
  AndroidImportance?: { MAX?: number };
  AndroidNotificationPriority?: { MAX?: Notifications.AndroidNotificationPriority };
  AndroidNotificationVisibility?: { PUBLIC?: number };
  AndroidAudioUsage?: { NOTIFICATION?: number };
  AndroidAudioContentType?: { SONIFICATION?: number };
}

export const getLocalNotificationSound = (): string | number => {
  try {
    return require('../../../assets/levelup.mp3');
  } catch (err) {
    console.warn('[Sound] Asset levelup.mp3 indisponível no ambiente atual:', err);
    return NOTIFICATION_SOUND_URL;
  }
};

export const getLocalOrderUpdatedSound = (): string | number => {
  try {
    return require('../../../assets/order_updated.mp3');
  } catch (err) {
    console.warn('[Sound] Asset order_updated.mp3 indisponível no ambiente atual:', err);
    return NOTIFICATION_SOUND_URL;
  }
};

export const getLocalOrderCancelledSound = (): string | number => {
  try {
    return require('../../../assets/order_cancelled.mp3');
  } catch (err) {
    console.warn('[Sound] Asset order_cancelled.mp3 indisponível no ambiente atual:', err);
    return NOTIFICATION_SOUND_URL;
  }
};

export function resolveAndroidMaxPriority(): Notifications.AndroidNotificationPriority {
  const enums = Notifications as unknown as AndroidNotificationEnums;
  return enums.AndroidNotificationPriority?.MAX ?? Notifications.AndroidNotificationPriority.MAX;
}

/**
 * Toca o áudio customizado levelup com volume máximo e configuração correta de áudio
 */
export const playNotificationSound = async (soundAsset?: string | number) => {
  try {
    const resolvedAsset = soundAsset ?? getLocalNotificationSound();
    // Configura o modo de áudio do sistema para tocar sobre outras mídias
    await setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldRouteThroughEarpiece: false,
    }).catch((err) => {
      console.warn('[Sound] Falha ao configurar modo de áudio:', err);
    });

    let soundInstance: AudioPlayer | null = null;
    try {
      soundInstance = createAudioPlayer(
        typeof resolvedAsset === 'string' ? { uri: resolvedAsset } : resolvedAsset,
      );
    } catch (assetErr) {
      console.warn('[Sound] Áudio local indisponível, usando fallback remoto:', assetErr);
      soundInstance = createAudioPlayer({ uri: NOTIFICATION_SOUND_URL });
    }

    if (soundInstance) {
      soundInstance.volume = 1.0;
      soundInstance.addListener('playbackStatusUpdate', (status) => {
        if (status.isLoaded && status.didJustFinish) {
          soundInstance?.release();
        }
      });
      soundInstance.play();
    }
  } catch (err) {
    console.warn('[Sound] Erro ao reproduzir áudio levelup:', err);
  }
};

/**
 * Garante a criação do canal de alta prioridade do Android com banner heads-up
 */
export const setupNotificationChannel = async () => {
  try {
    if (Platform.OS === 'android') {
      const enums = Notifications as unknown as AndroidNotificationEnums;
      const channelConfigs = [
        {
          id: SCHEDULED_ORDER_CHANNEL,
          name: 'Novos pedidos agendados',
          sound: 'levelup.mp3',
        },
        {
          id: ORDER_UPDATED_CHANNEL,
          name: 'Pedidos alterados',
          sound: 'order_updated.mp3',
        },
        {
          id: ORDER_CANCELLED_CHANNEL,
          name: 'Pedidos cancelados',
          sound: 'order_cancelled.mp3',
        },
        {
          id: GENERAL_NOTIFICATION_CHANNEL,
          name: 'Avisos gerais',
          sound: 'default',
        },
      ];

      for (const ch of channelConfigs) {
        await Notifications.setNotificationChannelAsync(ch.id, {
          name: ch.name,
          importance: enums.AndroidImportance?.MAX ?? 5,
          vibrationPattern: [0, 250, 250, 250],
          sound: ch.sound,
          enableVibrate: true,
          enableLights: true,
          lightColor: '#2563EB',
          lockscreenVisibility: enums.AndroidNotificationVisibility?.PUBLIC ?? 1,
          showBadge: true,
          bypassDnd: true,
          audioAttributes: {
            usage: enums.AndroidAudioUsage?.NOTIFICATION ?? 5,
            contentType: enums.AndroidAudioContentType?.SONIFICATION ?? 4,
          },
        });
      }
    }
  } catch (err) {
    console.warn('[NotificationChannel] Erro ao configurar canal:', err);
  }
};

/**
 * Garante que as permissões de notificação foram concedidas (Android 13+ e iOS)
 */
export const ensureNotificationPermissions = async (): Promise<boolean> => {
  try {
    if (Platform.OS === 'web') return true;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('[Notification] Permissão de notificação negada.');
      return false;
    }

    return true;
  } catch (err) {
    console.warn('[Notification] Erro ao solicitar permissões:', err);
    return false;
  }
};
