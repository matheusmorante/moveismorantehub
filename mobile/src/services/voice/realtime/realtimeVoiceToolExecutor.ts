import { MobileToolDispatcher } from '../../aiAgent/mobileToolDispatcher';
import type { ExecutedToolRecord } from '../../aiAgent/mobileAgentTypes';
import type { RealtimeToolCall, VoiceHistoryItem } from './realtimeVoiceProtocol';

export interface ToolReceipt {
  signature: string;
  operation: ReturnType<typeof MobileToolDispatcher.execute>;
  publication: Promise<unknown> | null;
  recorded: boolean;
}

interface ExecuteRealtimeToolCallParams {
  call: RealtimeToolCall;
  toolReceipts: Map<string, ToolReceipt>;
  history: VoiceHistoryItem[];
  permissionContext?: any;
  isStale: () => boolean;
  onToolExecuted?: (record: ExecutedToolRecord) => unknown | Promise<unknown>;
  send: (event: Record<string, unknown>) => void;
}

export const executeRealtimeToolCall = async ({
  call,
  toolReceipts,
  history,
  permissionContext,
  isStale,
  onToolExecuted,
  send,
}: ExecuteRealtimeToolCallParams) => {
  let args: Record<string, any> = {};
  try {
    args = JSON.parse(call.arguments || '{}');
  } catch {
    args = {};
  }
  const signature = JSON.stringify([call.name, args]);
  const existing = call.call_id ? toolReceipts.get(call.call_id) : undefined;
  if (existing && existing.signature !== signature) {
    throw new Error(
      'A ferramenta repetiu sua identidade com outros dados. Confira a operação antes de continuar.'
    );
  }
  const receipt: ToolReceipt = existing || {
    signature,
    operation: MobileToolDispatcher.execute({ name: call.name, args }, permissionContext),
    publication: null,
    recorded: false,
  };
  if (call.call_id) toolReceipts.set(call.call_id, receipt);

  const result = await receipt.operation;
  if (isStale()) return;

  if (!receipt.publication) {
    receipt.publication = Promise.resolve().then(() => onToolExecuted?.(result.record));
  }
  await receipt.publication;
  if (isStale()) return;

  const output = JSON.stringify(result.record.result ?? {});
  if (!receipt.recorded) {
    receipt.recorded = true;
    history.push({
      type: 'function_call',
      callId: call.call_id,
      name: call.name,
      arguments: JSON.stringify(args),
    });
    history.push({ type: 'function_call_output', callId: call.call_id, output });
  }
  send({
    type: 'conversation.item.create',
    item: { type: 'function_call_output', call_id: call.call_id, output },
  });
};
