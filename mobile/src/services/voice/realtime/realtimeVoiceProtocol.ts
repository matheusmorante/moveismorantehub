import { mobileAgentTools } from '../../aiAgent/mobileToolDeclarations';
import { filterAgentToolsByPermission } from '../../../../../shared-utils/agentPermissionGuard';
import { supabase } from '../../supabaseClient';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export type Quota = {
  usedMs: number;
  remainingMs: number;
  limitMs: number;
  active: boolean;
  usageDate: string;
};
export type LiveState = 'connecting' | 'active' | 'paused' | 'muted' | 'ended';
export type ServerAction = 'status' | 'start' | 'pulse' | 'pause';
export type VoiceHistoryItem =
  | { type: 'message'; role: 'user' | 'assistant'; text: string }
  | { type: 'function_call'; callId: string; name: string; arguments: string }
  | { type: 'function_call_output'; callId: string; output: string };
export type RealtimeToolCall = { call_id: string; name: string; arguments: string };

export async function quotaRequest(action: ServerAction, sessionId?: string, isCurrent = () => true) {
  const request = supabase.functions
    .invoke('gemini-live-token', { body: { action, sessionId } })
    .then((result) => {
      if (action === 'start' && !isCurrent()) void quotaRequest('pause', sessionId).catch(() => undefined);
      return result;
    });
  const result = await withTimeout(request, 10_000, null, 'voz:cota-live');
  if (!result) throw new Error('A validação da cota de voz excedeu o prazo.');
  const { data, error } = result;
  if (error) throw new Error('Não foi possível validar a cota de voz.');
  if (data?.error) throw new Error(data.error);
  return data as { token?: string; model?: string; config?: Record<string, unknown>; quota: Quota };
}

export const createId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

export const encodeAudioFramesToBase64 = (frames: Float32Array) => {
  const pcm = new Int16Array(frames.length);
  let energy = 0;
  for (let i = 0; i < frames.length; i++) {
    const sample = Math.max(-1, Math.min(1, frames[i]));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    energy += sample * sample;
  }
  return {
    rms: Math.sqrt(energy / Math.max(1, frames.length)),
    audio: bytesToBase64(new Uint8Array(pcm.buffer)),
  };
};

export const decodeAudioBase64ToFloat32 = (base64: string) => {
  const binary = atob(base64);
  const samples = new Float32Array(Math.floor(binary.length / 2));
  for (let i = 0; i < samples.length; i++) {
    const value = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
    samples[i] = (value > 32767 ? value - 65536 : value) / 32768;
  }
  return samples;
};

const toOpenAiSchema = (value: any): any => {
  if (Array.isArray(value)) return value.map(toOpenAiSchema);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      key === 'type' && typeof entry === 'string' ? entry.toLowerCase() : toOpenAiSchema(entry),
    ])
  );
};

export const toRealtimeTools = (context?: any) =>
  filterAgentToolsByPermission(mobileAgentTools, context).flatMap((group) =>
    group.functionDeclarations.map((tool: any) => ({
      type: 'function',
      name: tool.name,
      description: tool.description,
      parameters: toOpenAiSchema(tool.parameters),
    }))
  );

export const replayVoiceHistory = (
  history: VoiceHistoryItem[],
  send: (event: Record<string, unknown>) => void
) => {
  for (const item of history) {
    if (item.type === 'message') {
      send({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: item.role,
          content: [{ type: item.role === 'user' ? 'input_text' : 'output_text', text: item.text }],
        },
      });
    } else if (item.type === 'function_call') {
      send({
        type: 'conversation.item.create',
        item: { type: 'function_call', call_id: item.callId, name: item.name, arguments: item.arguments },
      });
    } else {
      send({
        type: 'conversation.item.create',
        item: { type: 'function_call_output', call_id: item.callId, output: item.output },
      });
    }
  }
};
