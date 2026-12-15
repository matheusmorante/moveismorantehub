import { AppState } from 'react-native';
import { AudioContext, AudioManager, AudioRecorder } from 'react-native-audio-api';
import type { ExecutedToolRecord } from '../aiAgent/mobileAgentTypes';
import { withTimeout } from '../../../../shared-utils/core/withTimeout';
import {
  type Quota,
  type LiveState,
  type VoiceHistoryItem,
  type RealtimeToolCall,
  quotaRequest,
  createId,
  encodeAudioFramesToBase64,
  decodeAudioBase64ToFloat32,
} from './realtime/realtimeVoiceProtocol';
import type { ToolReceipt } from './realtime/realtimeVoiceToolExecutor';
import { dispatchRealtimeVoiceMessage } from './realtime/realtimeVoiceMessageHandler';
import { connectRealtimeSocket } from './realtime/realtimeVoiceSocketConnector';

export type { Quota, LiveState };

export class OpenAiRealtimeVoiceSession {
  readonly id = createId();
  private socket: WebSocket | null = null;
  private recorder: AudioRecorder | null = null;
  private context: AudioContext | null = null;
  private outputQueue: any = null;
  private pulseTimer: ReturnType<typeof setInterval> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private history: VoiceHistoryItem[] = [];
  private responseText = new Map<string, { text: string; audioTranscript: string }>();
  private pendingToolCalls = new Map<string, RealtimeToolCall[]>();
  private appSubscription: { remove: () => void } | null = null;
  private closed = false;
  private muted = false;
  private state: LiveState = 'connecting';
  private generation = 0;
  private ending: Promise<void> | null = null;
  // ponytail: replay receipts are scoped to this live session; durable idempotency remains in each backend tool.
  private toolReceipts = new Map<string, ToolReceipt>();

  private assertCurrent = (generation: number) => {
    if (this.closed || this.generation !== generation) {
      throw new Error('A chamada foi encerrada ou substituída.');
    }
  };

  constructor(
    private callbacks: {
      onState: (state: LiveState) => void;
      onTranscript: (role: 'user' | 'assistant', text: string) => void;
      onQuota: (quota: Quota) => void;
      onError: (error: Error) => void;
      onToolExecuted?: (record: ExecutedToolRecord) => unknown | Promise<unknown>;
      permissionContext?: any;
    }
  ) {}

  private setState(state: LiveState) {
    this.state = state;
    this.callbacks.onState(state);
  }

  async start() {
    if (this.closed) throw new Error('A chamada já foi encerrada.');
    const generation = ++this.generation;
    const permission = await withTimeout(
      AudioManager.requestRecordingPermissions(),
      15_000,
      null,
      'voz:permissao-live'
    );
    this.assertCurrent(generation);
    if (permission !== 'Granted') throw new Error('Permissão de microfone negada.');
    AudioManager.setAudioSessionOptions({
      iosCategory: 'playAndRecord',
      iosMode: 'voiceChat',
      iosOptions: ['allowBluetoothHFP', 'defaultToSpeaker'],
    });
    await AudioManager.setAudioSessionActivity(true);
    this.assertCurrent(generation);
    this.context = new AudioContext({ sampleRate: 24000 });
    this.outputQueue = this.context.createBufferQueueSource();
    this.outputQueue.connect(this.context.destination);
    this.outputQueue.start();
    await this.openSocket(false, generation);
    this.assertCurrent(generation);
    this.appSubscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && !this.closed) void this.end();
    });
  }

  private async openSocket(resume: boolean, generation = ++this.generation) {
    this.assertCurrent(generation);
    await connectRealtimeSocket({
      sessionId: this.id,
      resume,
      generation,
      isStale: () => this.closed || this.generation !== generation,
      onConnecting: () => this.setState('connecting'),
      onQuota: this.callbacks.onQuota,
      onSocketCreated: (socket) => {
        this.socket = socket;
      },
      onMessage: (raw, sessionConfig, completeSetup) => {
        void dispatchRealtimeVoiceMessage({
          raw,
          generation,
          setup: { session: { config: sessionConfig }, resume, completeSetup },
          permissionContext: this.callbacks.permissionContext,
          history: this.history,
          responseText: this.responseText,
          pendingToolCalls: this.pendingToolCalls,
          toolReceipts: this.toolReceipts,
          isPaused: () => this.state === 'paused',
          isStale: () => this.closed || this.generation !== generation,
          assertCurrent: this.assertCurrent,
          send: this.send,
          enqueueAudio: this.enqueueAudio,
          clearOutputBuffers: () => this.outputQueue?.clearBuffers(),
          armSilenceTimer: this.armSilenceTimer,
          onTranscript: this.callbacks.onTranscript,
          onError: this.callbacks.onError,
          onToolExecuted: this.callbacks.onToolExecuted,
        });
      },
      onUnexpectedClose: (socket) => {
        if (this.socket === socket && (this.state === 'active' || this.state === 'muted')) {
          const recorder = this.recorder;
          this.recorder = null;
          recorder?.clearOnAudioReady();
          void recorder?.stop();
          void this.openSocket(true).catch((error) => {
            if (this.closed) return;
            this.callbacks.onError(
              error instanceof Error ? error : new Error('Não foi possível retomar a sessão de voz.')
            );
            void this.pause();
          });
        }
      },
    });
    this.assertCurrent(generation);
    if (!this.muted) await this.startMicrophone(generation);
    this.assertCurrent(generation);
    this.startQuotaHeartbeat();
    this.armSilenceTimer();
    this.setState(this.muted ? 'muted' : 'active');
  }

  private send = (event: Record<string, unknown>) => {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(event));
  };

  private async startMicrophone(generation: number) {
    this.assertCurrent(generation);
    const recorder = new AudioRecorder();
    this.recorder = recorder;
    recorder.onAudioReady(
      { sampleRate: 24000, bufferLength: 2400, channelCount: 1 },
      ({ buffer, numFrames }) => {
        if (this.closed || this.muted || this.socket?.readyState !== WebSocket.OPEN) return;
        const { rms, audio } = encodeAudioFramesToBase64(buffer.getChannelData(0).subarray(0, numFrames));
        if (rms > 0.012) this.armSilenceTimer();
        this.send({ type: 'input_audio_buffer.append', audio });
      }
    );
    const started = await recorder.start();
    this.assertCurrent(generation);
    if (started.status === 'error') {
      throw new Error(started.message || 'Não foi possível iniciar o microfone.');
    }
  }

  private enqueueAudio = (base64: string) => {
    const samples = decodeAudioBase64ToFloat32(base64);
    const buffer = this.context?.createBuffer(1, samples.length, 24000);
    if (!buffer) return;
    buffer.copyToChannel(samples, 0);
    this.outputQueue?.enqueueBuffer(buffer);
  };

  private startQuotaHeartbeat() {
    if (this.pulseTimer) clearInterval(this.pulseTimer);
    this.pulseTimer = setInterval(() => {
      if (this.closed || this.state === 'paused') return;
      void quotaRequest('pulse', this.id)
        .then((result) => {
          if (this.closed || this.state === 'paused') return;
          this.callbacks.onQuota(result.quota);
          if (result.quota.remainingMs <= 0 || !result.quota.active) void this.pause();
        })
        .catch((error) => {
          if (this.closed) return;
          this.callbacks.onError(error instanceof Error ? error : new Error('Falha ao atualizar a cota.'));
          void this.pause();
        });
    }, 8000);
  }

  private armSilenceTimer = () => {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => { void this.pause(); }, 15000);
  };

  async pause() {
    if (this.closed || this.state === 'paused') return;
    const generation = ++this.generation;
    this.stopTimers();
    this.setState('paused');
    const recorder = this.recorder;
    this.recorder = null;
    recorder?.clearOnAudioReady();
    this.outputQueue?.pause();
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'paused');
    const [_, result] = await Promise.all([
      recorder ? withTimeout(recorder.stop().catch(() => undefined), 5000, undefined, 'voz:pausar-microfone') : Promise.resolve(),
      quotaRequest('pause', this.id).catch(() => null),
    ]);
    if (!this.closed && this.generation === generation) {
      if (result) this.callbacks.onQuota(result.quota);
      this.setState('paused');
    }
  }

  async resume() {
    if (this.closed || this.state !== 'paused') return;
    const generation = ++this.generation;
    await this.context?.resume();
    this.assertCurrent(generation);
    this.outputQueue?.start();
    try {
      await this.openSocket(true, generation);
    } catch (error) {
      await quotaRequest('pause', this.id).catch(() => undefined);
      if (!this.closed && this.generation === generation) this.setState('paused');
      throw error;
    }
  }

  async toggleMute() {
    if (this.closed || this.state === 'paused') return;
    this.muted = !this.muted;
    this.recorder?.[this.muted ? 'pause' : 'resume']();
    this.armSilenceTimer();
    this.setState(this.muted ? 'muted' : 'active');
  }

  private stopTimers() {
    if (this.pulseTimer) clearInterval(this.pulseTimer);
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.pulseTimer = null;
    this.silenceTimer = null;
  }

  end(): Promise<void> {
    if (this.ending) return this.ending;
    this.closed = true;
    ++this.generation;
    this.stopTimers();
    this.appSubscription?.remove();
    this.appSubscription = null;
    const recorder = this.recorder;
    this.recorder = null;
    recorder?.clearOnAudioReady();
    this.outputQueue?.stop();
    this.outputQueue = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'ended');
    const context = this.context;
    this.context = null;
    this.ending = Promise.allSettled([
      recorder ? withTimeout(recorder.stop(), 5000, undefined, 'voz:encerrar-microfone-live') : Promise.resolve(),
      context ? withTimeout(context.close(), 5000, undefined, 'voz:fechar-contexto-audio') : Promise.resolve(),
      withTimeout(AudioManager.setAudioSessionActivity(false), 5000, undefined, 'voz:desativar-audio'),
      quotaRequest('pause', this.id),
    ]).then(() => {
      this.setState('ended');
    });
    return this.ending;
  }
}
