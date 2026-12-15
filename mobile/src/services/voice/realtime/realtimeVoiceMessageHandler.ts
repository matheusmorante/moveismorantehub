import { MobileAgentService } from '../../aiAgent/mobileAgentService';
import type { ExecutedToolRecord } from '../../aiAgent/mobileAgentTypes';
import {
  type RealtimeToolCall,
  type VoiceHistoryItem,
  replayVoiceHistory,
  toRealtimeTools,
} from './realtimeVoiceProtocol';
import { type ToolReceipt, executeRealtimeToolCall } from './realtimeVoiceToolExecutor';

export interface RealtimeMessageContext {
  raw: string;
  generation: number;
  setup: { session: { config?: Record<string, unknown> }; resume: boolean; completeSetup: () => void };
  permissionContext?: any;
  history: VoiceHistoryItem[];
  responseText: Map<string, { text: string; audioTranscript: string }>;
  pendingToolCalls: Map<string, RealtimeToolCall[]>;
  toolReceipts: Map<string, ToolReceipt>;
  isPaused: () => boolean;
  isStale: () => boolean;
  assertCurrent: (generation: number) => void;
  send: (event: Record<string, unknown>) => void;
  enqueueAudio: (base64: string) => void;
  clearOutputBuffers: () => void;
  armSilenceTimer: () => void;
  onTranscript: (role: 'user' | 'assistant', text: string) => void;
  onError: (error: Error) => void;
  onToolExecuted?: (record: ExecutedToolRecord) => unknown | Promise<unknown>;
}

export async function dispatchRealtimeVoiceMessage(ctx: RealtimeMessageContext): Promise<void> {
  if (ctx.isStale() || ctx.isPaused()) return;
  try {
    const event = JSON.parse(ctx.raw);
    if (event.type === 'error') {
      ctx.onError(new Error(String(event.error?.message || 'A sessão de voz retornou um erro.')));
      return;
    }
    if (event.type === 'session.created') {
      const tools = toRealtimeTools(ctx.permissionContext);
      const audio = ctx.setup.session.config?.audio || {};
      ctx.send({
        type: 'session.update',
        session: {
          type: 'realtime',
          instructions: MobileAgentService.buildSystemInstruction(undefined, ctx.permissionContext),
          audio,
          tools,
          tool_choice: tools.length ? 'auto' : 'none',
        },
      });
      return;
    }
    if (event.type === 'session.updated') {
      if (ctx.setup.resume) replayVoiceHistory(ctx.history, ctx.send);
      ctx.setup.completeSetup();
      return;
    }
    if (event.type === 'conversation.item.input_audio_transcription.completed') {
      const text = String(event.transcript || '').trim();
      if (text) {
        ctx.onTranscript('user', text);
        ctx.history.push({ type: 'message', role: 'user', text });
        ctx.armSilenceTimer();
      }
      return;
    }
    if (event.type === 'response.output_audio.delta' && event.delta) {
      ctx.enqueueAudio(String(event.delta));
      ctx.armSilenceTimer();
      return;
    }
    if (event.type === 'response.output_audio_transcript.delta' || event.type === 'response.output_text.delta') {
      const responseId = String(event.response_id || 'active');
      const current = ctx.responseText.get(responseId) || { text: '', audioTranscript: '' };
      if (event.type === 'response.output_audio_transcript.delta') current.audioTranscript += String(event.delta || '');
      else current.text += String(event.delta || '');
      ctx.responseText.set(responseId, current);
      ctx.armSilenceTimer();
      return;
    }
    if (event.type === 'response.function_call_arguments.done') {
      const responseId = String(event.response_id || 'active');
      const calls = ctx.pendingToolCalls.get(responseId) || [];
      calls.push({
        call_id: String(event.call_id || ''),
        name: String(event.name || ''),
        arguments: String(event.arguments || '{}'),
      });
      ctx.pendingToolCalls.set(responseId, calls);
      return;
    }
    if (event.type === 'response.done') {
      const responseId = String(event.response?.id || 'active');
      const calls = ctx.pendingToolCalls.get(responseId) || [];
      if (calls.length) {
        ctx.pendingToolCalls.delete(responseId);
        for (const call of calls) {
          if (ctx.isStale()) return;
          ctx.assertCurrent(ctx.generation);
          await executeRealtimeToolCall({
            call,
            toolReceipts: ctx.toolReceipts,
            history: ctx.history,
            permissionContext: ctx.permissionContext,
            isStale: ctx.isStale,
            onToolExecuted: ctx.onToolExecuted,
            send: ctx.send,
          });
        }
        ctx.send({ type: 'response.create' });
        return;
      }
      const accumulated = ctx.responseText.get(responseId) || { text: '', audioTranscript: '' };
      const fallbackOutput = (event.response?.output || [])
        .filter((item: any) => item?.type === 'message')
        .flatMap((item: any) => item?.content || [])
        .map((item: any) => String(item?.transcript || item?.text || ''))
        .join('');
      const assistantText = (accumulated.audioTranscript || accumulated.text || fallbackOutput).trim();
      ctx.responseText.delete(responseId);
      if (assistantText) {
        ctx.onTranscript('assistant', assistantText);
        ctx.history.push({ type: 'message', role: 'assistant', text: assistantText });
        ctx.armSilenceTimer();
      }
      return;
    }
    if (event.type === 'input_audio_buffer.speech_started') ctx.clearOutputBuffers();
  } catch (error) {
    if (!ctx.isStale()) {
      ctx.onError(error instanceof Error ? error : new Error('Resposta Realtime inválida.'));
    }
  }
}
