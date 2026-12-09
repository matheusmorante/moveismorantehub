import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  scheduleNotificationAsync: vi.fn(),
  getPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
  setNotificationChannelAsync: vi.fn().mockResolvedValue(undefined),
  setNotificationHandler: vi.fn(),
  getExpoPushTokenAsync: vi.fn().mockResolvedValue({ data: 'ExponentPushToken[abc]' }),
  upsert: vi.fn().mockResolvedValue({ error: null }),
  insert: vi.fn().mockResolvedValue({ error: null }),
  setAudioModeAsync: vi.fn().mockResolvedValue(undefined),
  play: vi.fn(),
  release: vi.fn(),
  addListener: vi.fn(),
  os: 'android' as 'android' | 'web',
  inExpoGo: false,
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mocks.os;
    },
  },
  Alert: { alert: vi.fn() },
}));

vi.mock('expo', () => ({
  isRunningInExpoGo: () => mocks.inExpoGo,
}));

vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { eas: { projectId: 'proj-1' } } } },
}));

vi.mock('expo-notifications', () => ({
  setNotificationHandler: mocks.setNotificationHandler,
  setNotificationChannelAsync: mocks.setNotificationChannelAsync,
  getPermissionsAsync: mocks.getPermissionsAsync,
  requestPermissionsAsync: mocks.requestPermissionsAsync,
  scheduleNotificationAsync: mocks.scheduleNotificationAsync,
  getExpoPushTokenAsync: mocks.getExpoPushTokenAsync,
  AndroidImportance: { MAX: 5 },
  AndroidNotificationPriority: { MAX: 'max' },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  AndroidAudioUsage: { NOTIFICATION: 5 },
  AndroidAudioContentType: { SONIFICATION: 4 },
}));

vi.mock('expo-audio', () => ({
  setAudioModeAsync: mocks.setAudioModeAsync,
  createAudioPlayer: vi.fn(() => ({
    volume: 1,
    addListener: mocks.addListener,
    play: mocks.play,
    release: mocks.release,
  })),
}));

vi.mock('../../../assets/levelup.mp3', () => ({ default: 1 }));
vi.mock('../../../assets/order_updated.mp3', () => ({ default: 2 }));
vi.mock('../../../assets/order_cancelled.mp3', () => ({ default: 3 }));

vi.mock('../supabaseClient', () => ({
  NOTIFICATION_SOUND_URL: 'https://cdn.example/levelup.mp3',
  supabase: {
    from: (table: string) =>
      table === 'push_tokens'
        ? { upsert: mocks.upsert }
        : { insert: mocks.insert },
  },
}));

import {
  getLastPushTokenRegistrationError,
  registerPushToken,
  triggerLocalNotification,
} from './notificationService';

describe('notificationService (modular)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mocks.requestPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mocks.setNotificationChannelAsync.mockResolvedValue(undefined);
    mocks.getExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[abc]' });
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.insert.mockResolvedValue({ error: null });
    mocks.setAudioModeAsync.mockResolvedValue(undefined);
    mocks.os = 'android';
    mocks.inExpoGo = false;
  });

  it('recusa registro remoto no Expo Go Android e registra mensagem diagnóstica', async () => {
    mocks.inExpoGo = true;
    const token = await registerPushToken();
    expect(token).toBeNull();
    expect(getLastPushTokenRegistrationError()).toContain('Expo Go');
  });

  it('registra canal e envia push token no Supabase fora do Expo Go', async () => {
    const token = await registerPushToken();
    expect(token).toBe('ExponentPushToken[abc]');
    expect(mocks.upsert).toHaveBeenCalledWith(
      [expect.objectContaining({ token: 'ExponentPushToken[abc]' })],
      { onConflict: 'token' },
    );
  });

  it('roteia canal e som corretos para pedido cancelado', async () => {
    await triggerLocalNotification('Cancelado', 'Pedido 100 cancelado', {
      type: 'order_edited',
      status: 'cancelled',
    });
    expect(mocks.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          sound: 'order_cancelled.mp3',
          channelId: 'morante_order_cancelled_v2',
        }),
      }),
    );
    expect(mocks.play).toHaveBeenCalledOnce();
  });
});
