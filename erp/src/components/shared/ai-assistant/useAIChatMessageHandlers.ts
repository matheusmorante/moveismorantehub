import { useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { requestConfirmation } from '@/components/shared/confirmationService';
import { useZodForm } from '@/hooks/useZodForm';
import type { AppSettings } from '@/pages/utils/settingsService';
import { getAgentPageContext } from '@/services/aiAgent/getAgentPageContext';
import {
  agentClearHistoryFormSchema,
  agentHistoryFormSchema,
  agentSendFormSchema,
} from '../../../../../shared-utils/agentChatFormSchemas';
import type { ChatMessage } from '../AIChatAssistantMessages';
import {
  CHAT_HISTORY_RAW_KEY,
  CHAT_STORAGE_KEY,
  createInitialAssistantMessage,
} from './aiChatStorageHelpers';
import { executeAssistantMessageTurn } from './sendAssistantChatMessage';

interface UseAIChatMessageHandlersParams {
  isOpen: boolean;
  pathname: string;
  userId?: string;
  profile: { role?: string; roles?: string[] } | null;
  settings: AppSettings;
  aiName: string;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  geminiHistory: any[];
  setGeminiHistory: Dispatch<SetStateAction<any[]>>;
  input: string;
  initialCacheError: string;
  initialAutoSpeakEnabled: boolean;
  isAutoSpeakEnabled: boolean;
  setIsLoading: (loading: boolean) => void;
  setError: (message: string) => void;
  busyRef: MutableRefObject<boolean>;
  mountedRef: MutableRefObject<boolean>;
  requestRef: MutableRefObject<{ controller: AbortController; scope: string } | null>;
  scopeRef: MutableRefObject<string>;
  inputRef: MutableRefObject<string>;
  updateInput: (value: string) => void;
  showError: (message: string) => void;
  validationError: (errors: any) => void;
  pauseRecognitionForSubmit: () => void;
  resumeCallAfterSubmit: () => void;
  speak: (text: string) => void;
  stopVoice: () => void;
  updateCallMode: (value: boolean) => void;
}

/** Gerencia histórico local em cache e delega execução de envio com Zod e aborto. */
export function useAIChatMessageHandlers({
  isOpen,
  pathname,
  userId,
  profile,
  settings,
  aiName,
  messages,
  setMessages,
  geminiHistory,
  setGeminiHistory,
  input,
  initialCacheError,
  initialAutoSpeakEnabled,
  isAutoSpeakEnabled,
  setIsLoading,
  setError,
  busyRef,
  mountedRef,
  requestRef,
  scopeRef,
  inputRef,
  updateInput,
  showError,
  validationError,
  pauseRecognitionForSubmit,
  resumeCallAfterSubmit,
  speak,
  stopVoice,
  updateCallMode,
}: UseAIChatMessageHandlersParams) {
  const cacheAvailableRef = useRef(!initialCacheError);
  const uncertainTextsRef = useRef(new Set<string>());

  const inputForm = useZodForm(agentSendFormSchema, {
    text: input,
    history: geminiHistory,
    pageContext: getAgentPageContext(pathname),
  });
  const historyForm = useZodForm(agentHistoryFormSchema, { messages: [], history: [] });
  const clearForm = useZodForm(agentClearHistoryFormSchema, {
    intent: 'clear_history',
    confirmed: true,
    autoSpeak: initialAutoSpeakEnabled,
  });

  const persistHistory = async (
    nextMessages: ChatMessage[],
    history: typeof geminiHistory,
    isCurrent: () => boolean
  ) => {
    if (!cacheAvailableRef.current) return;
    try {
      await historyForm.validateAndRun(
        {
          messages: nextMessages.map((message) => ({
            ...message,
            timestamp: message.timestamp.toISOString(),
          })),
          history,
        },
        (parsed) => {
          if (!isCurrent()) return false;
          const messagesJson = JSON.stringify(parsed.messages);
          const historyJson = JSON.stringify(parsed.history);
          localStorage.setItem(CHAT_STORAGE_KEY, messagesJson);
          localStorage.setItem(CHAT_HISTORY_RAW_KEY, historyJson);
          if (
            localStorage.getItem(CHAT_STORAGE_KEY) !== messagesJson ||
            localStorage.getItem(CHAT_HISTORY_RAW_KEY) !== historyJson
          ) {
            throw new Error('Histórico não confirmado.');
          }
          return true;
        },
        validationError
      );
    } catch {
      cacheAvailableRef.current = false;
      showError(
        'Resposta recebida. Não foi possível gravar o histórico local; a conversa permanece nesta sessão. Limpe o histórico para recuperar a gravação.'
      );
    }
  };

  const handleSendMessage = (textToSend?: string) =>
    executeAssistantMessageTurn({
      originalInput: textToSend ?? inputRef.current,
      isOpen,
      pathname,
      userId,
      profile,
      settings,
      messages,
      setMessages,
      geminiHistory,
      setGeminiHistory,
      busyRef,
      mountedRef,
      requestRef,
      scopeRef,
      inputRef,
      cacheAvailableRef,
      uncertainTextsRef,
      validateInput: inputForm.validateAndRun,
      persistHistory,
      updateInput,
      setIsLoading,
      setError,
      showError,
      validationError,
      pauseRecognitionForSubmit,
      resumeCallAfterSubmit,
      speak,
      updateCallMode,
    });

  const handleClearHistory = async () => {
    if (
      busyRef.current ||
      !(await requestConfirmation({
        title: 'Limpar histórico da conversa?',
        message: 'Deseja limpar o histórico da conversa com o assistente?',
        confirmLabel: 'Limpar histórico',
        type: 'warning',
      }))
    ) {
      return;
    }
    busyRef.current = true;
    setIsLoading(true);
    const clearScope = scopeRef.current;
    try {
      await clearForm.validateAndRun(
        { intent: 'clear_history', confirmed: true, autoSpeak: isAutoSpeakEnabled },
        ({ autoSpeak }) => {
          if (!mountedRef.current || scopeRef.current !== clearScope) return false;
          localStorage.removeItem(CHAT_STORAGE_KEY);
          localStorage.removeItem(CHAT_HISTORY_RAW_KEY);
          localStorage.setItem('lisandro_auto_speak', String(autoSpeak));
          if (
            localStorage.getItem(CHAT_STORAGE_KEY) !== null ||
            localStorage.getItem(CHAT_HISTORY_RAW_KEY) !== null ||
            localStorage.getItem('lisandro_auto_speak') !== String(autoSpeak)
          ) {
            throw new Error('Limpeza não confirmada.');
          }
          stopVoice();
          setMessages([createInitialAssistantMessage(aiName)]);
          setGeminiHistory([]);
          cacheAvailableRef.current = true;
          setError('');
          return true;
        },
        validationError
      );
    } catch {
      cacheAvailableRef.current = false;
      showError('Não foi possível confirmar a limpeza do histórico local. A conversa foi preservada.');
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setIsLoading(false);
    }
  };

  return { handleSendMessage, handleClearHistory };
}
