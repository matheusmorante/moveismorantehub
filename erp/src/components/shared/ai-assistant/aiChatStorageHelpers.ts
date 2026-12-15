import { agentHistoryFormSchema } from '../../../../../shared-utils/agentChatFormSchemas';
import type { ChatMessage } from '../AIChatAssistantMessages';

export const CHAT_STORAGE_KEY = 'lisandro_chat_history_v2';
export const CHAT_HISTORY_RAW_KEY = 'lisandro_gemini_raw_history_v2';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function createInitialAssistantMessage(aiName: string): ChatMessage {
  return {
    id: 'init',
    role: 'assistant',
    content: `Olá! Sou ${aiName}, seu Agente Inteligente do ERP. Posso lançar despesas, receitas, consultar o fluxo de caixa ou tirar dúvidas do sistema. Como posso te ajudar hoje?`,
    timestamp: new Date(),
  };
}

/** Lê e valida o histórico recente e a preferência de voz salvos no localStorage. */
export function readInitialChatCache(aiName: string) {
  try {
    const messages = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || '[]');
    const history = JSON.parse(localStorage.getItem(CHAT_HISTORY_RAW_KEY) || '[]');
    const parsed = agentHistoryFormSchema.parse({ messages, history });
    const preference = localStorage.getItem('lisandro_auto_speak');
    if (preference !== null && preference !== 'true' && preference !== 'false') {
      throw new Error('Preferência de voz inválida.');
    }
    const recent = parsed.messages.filter(
      (message) => Date.now() - new Date(message.timestamp).getTime() < SEVEN_DAYS_MS
    );
    return {
      messages: recent.length
        ? recent.map((message) => ({ ...message, timestamp: new Date(message.timestamp) }))
        : [createInitialAssistantMessage(aiName)],
      history: parsed.history,
      enabled: preference === 'true',
      error: '',
    };
  } catch {
    return {
      messages: [createInitialAssistantMessage(aiName)],
      history: [],
      enabled: false,
      error:
        'Não foi possível ler o histórico ou a preferência de voz. A conversa fica nesta sessão; limpe o histórico para tentar recuperar a gravação local.',
    };
  }
}
