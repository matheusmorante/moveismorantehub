import { Platform, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import { supabase } from '../supabaseClient';
import {
  GENERAL_NOTIFICATION_CHANNEL,
  isNewScheduledOrderNotification,
  isOrderCancelledNotification,
  isOrderUpdatedNotification,
  ORDER_CANCELLED_CHANNEL,
  ORDER_UPDATED_CHANNEL,
  SCHEDULED_ORDER_CHANNEL,
} from '../../utils/notificationSoundRouting';
import {
  ensureNotificationPermissions,
  getLocalOrderCancelledSound,
  getLocalOrderUpdatedSound,
  playNotificationSound,
  resolveAndroidMaxPriority,
  setupNotificationChannel,
} from './notificationChannelAndSound';
import {
  getLastPushTokenRegistrationError,
  getNotificationErrorMessage,
  initPushTokenListeners,
  registerPushToken as registerPushTokenWithHelpers,
  savePushTokenToSupabase,
} from './pushTokenRegistrationService';

export {
  ensureNotificationPermissions,
  getLastPushTokenRegistrationError,
  initPushTokenListeners,
  playNotificationSound,
  savePushTokenToSupabase,
  setupNotificationChannel,
};

export type NotificationPayloadData = Record<string, unknown>;

// Configura o comportamento das notificações quando o app está aberto em primeiro plano
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    priority: resolveAndroidMaxPriority(),
  }),
});

export const registerPushToken = (): Promise<string | null> =>
  registerPushTokenWithHelpers({
    setupNotificationChannel,
    ensureNotificationPermissions,
  });

/**
 * Dispara notificação local nativa com banner e som customizado
 */
export const triggerLocalNotification = async (
  title: string,
  body: string,
  dataPayload: NotificationPayloadData = {},
) => {
  try {
    if (Platform.OS !== 'web') {
      const scheduledOrder = isNewScheduledOrderNotification(dataPayload);
      const cancelledOrder = isOrderCancelledNotification(dataPayload);
      const updatedOrder = isOrderUpdatedNotification(dataPayload);
      await setupNotificationChannel();
      await ensureNotificationPermissions();

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: dataPayload,
          sound: scheduledOrder
            ? 'levelup.mp3'
            : cancelledOrder
              ? 'order_cancelled.mp3'
              : updatedOrder
                ? 'order_updated.mp3'
                : 'default',
          priority: resolveAndroidMaxPriority(),
          vibrate: [0, 250, 250, 250],
          ...(Platform.OS === 'android' && {
            channelId: scheduledOrder
              ? SCHEDULED_ORDER_CHANNEL
              : cancelledOrder
                ? ORDER_CANCELLED_CHANNEL
                : updatedOrder
                  ? ORDER_UPDATED_CHANNEL
                  : GENERAL_NOTIFICATION_CHANNEL,
          }),
        },
        trigger: null,
      });
    }
  } catch (err) {
    console.warn('[Notification] Erro ao disparar notificação local:', err);
  }

  if (isNewScheduledOrderNotification(dataPayload)) await playNotificationSound();
  if (isOrderCancelledNotification(dataPayload)) {
    await playNotificationSound(getLocalOrderCancelledSound());
  } else if (isOrderUpdatedNotification(dataPayload)) {
    await playNotificationSound(getLocalOrderUpdatedSound());
  }
};

/**
 * Testa notificação push com disparo imediato e via nuvem
 */
export const testRemotePushNotification = async () => {
  try {
    const hasPermission = await ensureNotificationPermissions();
    if (!hasPermission) {
      Alert.alert(
        'Permissão Necessária',
        'Ative as notificações nas configurações do celular:\nConfigurações > Aplicativos > App Morante > Notificações.',
      );
      return;
    }

    await setupNotificationChannel();

    // 1. Toca o som do levelup imediatamente
    await playNotificationSound();

    // 2. Dispara banner local instantaneamente no aparelho
    try {
      if (Platform.OS !== 'web') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: '🔔 Teste de Notificação • App Morante',
            body: 'Banner e alerta sonoro funcionando perfeitamente!',
            sound: 'default',
            priority: resolveAndroidMaxPriority(),
            vibrate: [0, 250, 250, 250],
            ...(Platform.OS === 'android' && { channelId: 'morante_alerts_v3' }),
            data: { test: true },
          },
          trigger: null,
        });
      }
    } catch (schedErr) {
      console.warn('[Teste Push] Erro ao disparar banner local:', schedErr);
    }

    // 3. Obtém o token para disparo remoto
    const token = await registerPushToken();

    if (!token) {
      Alert.alert(
        'Token não registrado',
        getLastPushTokenRegistrationError() ||
          'Não foi possível obter e salvar o token deste aparelho.',
      );
      return;
    }

    // 4. Insere no Supabase para testar o gatilho da nuvem
    try {
      const { error } = await supabase.from('app_notifications').insert({
        title: '🔔 Teste via Banco de Dados (Nuvem)',
        message: 'Notificação enviada pela nuvem para o aparelho.',
        type: 'system',
        read: false,
      });
      if (error) console.warn('[Teste Push] Falha ao inserir notificação de teste:', error);
    } catch (dbErr) {
      console.warn('[Teste Push] Exceção ao gravar notificação de teste:', dbErr);
    }

    // 5. Se temos o token, também envia diretamente para a Expo Push API
    if (token) {
      fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          {
            to: token,
            sound: 'default',
            title: '🔔 Teste Remoto Expo • App Morante',
            body: 'Notificação push remota recebida com sucesso!',
            channelId: 'morante_alerts_v3',
            priority: 'high',
            data: { test: true },
          },
        ]),
      }).catch((pushErr) => {
        console.warn('[Teste Push] Falha ao chamar Expo Push API:', pushErr);
      });
    }

    Alert.alert(
      '✅ Teste Disparado com Sucesso!',
      'O banner e o som tocaram!\n\n💡 Dica para receber com o app fechado no Android:\nCertifique-se de que nas configurações do celular a opção "Economia de Bateria" do app esteja em "Sem Restrições" e as notificações em "Permitir pop-ups".',
    );
  } catch (err: unknown) {
    Alert.alert('Erro ao Testar', getNotificationErrorMessage(err));
  }
};
