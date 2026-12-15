import { quotaRequest, type Quota } from './realtimeVoiceProtocol';

interface ConnectRealtimeSocketParams {
  sessionId: string;
  resume: boolean;
  generation: number;
  isStale: () => boolean;
  onConnecting: () => void;
  onQuota: (quota: Quota) => void;
  onSocketCreated: (socket: WebSocket) => void;
  onMessage: (raw: string, sessionConfig: Record<string, unknown> | undefined, completeSetup: () => void) => void;
  onUnexpectedClose: (socket: WebSocket) => void;
}

export async function connectRealtimeSocket({
  sessionId,
  resume,
  generation,
  isStale,
  onConnecting,
  onQuota,
  onSocketCreated,
  onMessage,
  onUnexpectedClose,
}: ConnectRealtimeSocketParams): Promise<void> {
  onConnecting();
  const session = await quotaRequest('start', sessionId, () => !isStale());
  if (isStale()) throw new Error('A chamada foi encerrada ou substituída.');
  if (!session.token || !session.model || !session.config) {
    throw new Error('O servidor não retornou uma credencial Realtime válida.');
  }
  onQuota(session.quota);
  const socket = new WebSocket(
    `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(session.model)}`,
    ['realtime', `openai-insecure-api-key.${session.token}`]
  );
  onSocketCreated(socket);

  await new Promise<void>((resolve, reject) => {
    const setupTimeout = setTimeout(() => {
      socket.close(1000, 'setup-timeout');
      reject(new Error('A sessão de voz OpenAI não concluiu a configuração.'));
    }, 15000);
    let setupComplete = false;

    socket.onopen = () => {
      if (isStale()) {
        clearTimeout(setupTimeout);
        socket.close(1000, 'stale');
        reject(new Error('A chamada foi encerrada.'));
      }
    };
    socket.onerror = () => {
      if (setupComplete) return;
      clearTimeout(setupTimeout);
      reject(new Error('Falha ao conectar à sessão de voz OpenAI.'));
    };
    socket.onmessage = (event) => {
      if (isStale()) return;
      onMessage(String(event.data), session.config, () => {
        if (setupComplete) return;
        setupComplete = true;
        clearTimeout(setupTimeout);
        resolve();
      });
    };
    socket.onclose = () => {
      clearTimeout(setupTimeout);
      if (!setupComplete) {
        reject(new Error('Conexão OpenAI Realtime encerrada antes da configuração.'));
        return;
      }
      if (!isStale() && generation > 0 && resume !== undefined) {
        onUnexpectedClose(socket);
      }
    };
  });
}
