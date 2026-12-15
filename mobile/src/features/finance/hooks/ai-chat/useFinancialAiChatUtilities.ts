import type React from 'react';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { financialChatUtilityFormSchema } from '../../../../../../shared-utils/financialVoiceFormSchemas';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import type { GeminiContent } from '../../../../services/aiAgent/mobileAgentTypes';
import type { ChatMessage, ParsedFinancialIntent } from '../../../../services/financialAiAssistantService';
import type { FinancialCardTimelineEntry } from '../../components/chat/financialCardTimeline';

interface LatestChatSnapshot {
  inputText: string;
  editText: string;
  pendingIntent: ParsedFinancialIntent | null;
  timelineCards: FinancialCardTimelineEntry[];
  messages: ChatMessage[];
  editingMessageId: string | null;
}

interface UseFinancialAiChatUtilitiesParams {
  scopeRef: React.MutableRefObject<{ userName: string; revision: number }>;
  mountedRef: React.MutableRefObject<boolean>;
  operationRef: React.MutableRefObject<object | null>;
  latestRef: React.MutableRefObject<LatestChatSnapshot>;
  geminiHistoryRef: React.MutableRefObject<GeminiContent[]>;
  clearVoiceSession: () => void;
  abortActiveRequest: () => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setCopiedMessageId: React.Dispatch<React.SetStateAction<string | null>>;
  setTimelineCards: React.Dispatch<React.SetStateAction<FinancialCardTimelineEntry[]>>;
  setPendingIntent: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  setActiveDraft: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  setActiveTimelineCardId: React.Dispatch<React.SetStateAction<string | null>>;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  setEditText: React.Dispatch<React.SetStateAction<string>>;
  setEditingMessageId: React.Dispatch<React.SetStateAction<string | null>>;
}

/**
 * Gerencia utilitários da conversa financeira (limpeza de chat, cópia e edição de mensagem) com RHF/Zod.
 */
export function useFinancialAiChatUtilities({
  scopeRef,
  mountedRef,
  operationRef,
  latestRef,
  geminiHistoryRef,
  clearVoiceSession,
  abortActiveRequest,
  setMessages,
  setCopiedMessageId,
  setTimelineCards,
  setPendingIntent,
  setActiveDraft,
  setActiveTimelineCardId,
  setInputText,
  setEditText,
  setEditingMessageId,
}: UseFinancialAiChatUtilitiesParams) {
  const utilityForm = useZodForm(financialChatUtilityFormSchema, {
    intent: 'clear_chat',
    messageIds: [],
    cardIds: [],
    inputText: '',
    editText: '',
  });
  const utilityPending = useRef<object | null>(null);
  const [utilityBusy, setUtilityBusy] = useState(false);

  const handleClearChat = async () => {
    const snapshot = latestRef.current;
    const scope = scopeRef.current;
    const revision = ++scope.revision;
    const token = {};
    utilityPending.current = token;
    setUtilityBusy(true);
    const isCurrent = () =>
      mountedRef.current && scopeRef.current === scope && scope.revision === revision;
    try {
      return await utilityForm.enqueueAndRun(
        {
          intent: 'clear_chat',
          messageIds: snapshot.messages.map((message) => message.id),
          cardIds: snapshot.timelineCards.map((card) => card.id),
          inputText: snapshot.inputText,
          editText: snapshot.editText,
        },
        (values) => {
          if (!isCurrent() || values.intent !== 'clear_chat') return false;
          clearVoiceSession();
          abortActiveRequest();
          const messageIds = new Set(values.messageIds);
          const cardIds = new Set(values.cardIds);
          setMessages((current) => current.filter((message) => !messageIds.has(message.id)));
          setCopiedMessageId((current) =>
            current && messageIds.has(current) ? null : current
          );
          setTimelineCards((current) => current.filter((card) => !cardIds.has(card.id)));
          setPendingIntent((current) =>
            JSON.stringify(current) === JSON.stringify(snapshot.pendingIntent) ? null : current
          );
          setActiveDraft(null);
          setActiveTimelineCardId((current) =>
            current && cardIds.has(current) ? null : current
          );
          setInputText((current) => (current === values.inputText ? '' : current));
          setEditText((current) => (current === values.editText ? '' : current));
          setEditingMessageId((current) =>
            current === snapshot.editingMessageId ? null : current
          );
          geminiHistoryRef.current = [];
          return true;
        },
        (errors) => {
          if (isCurrent()) {
            Alert.alert('Não foi possível limpar a conversa', Object.values(flattenFormErrors(errors))[0]);
          }
        }
      );
    } catch {
      if (isCurrent()) {
        Alert.alert('Não foi possível limpar a conversa', 'Confira a conversa e tente novamente.');
      }
      return false;
    } finally {
      if (utilityPending.current === token) {
        utilityPending.current = null;
        if (mountedRef.current) setUtilityBusy(false);
      }
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    const scope = scopeRef.current;
    const revision = scope.revision;
    const isCurrent = () =>
      mountedRef.current && scopeRef.current === scope && scope.revision === revision;
    try {
      return await utilityForm.enqueueAndRun(
        { intent: 'copy_message', messageId: msg.id, text: msg.text },
        async (values) => {
          if (
            !isCurrent() ||
            values.intent !== 'copy_message' ||
            !latestRef.current.messages.some(
              (message) => message.id === values.messageId && message.text === values.text
            )
          ) {
            return false;
          }
          if (typeof navigator === 'undefined' || !navigator.clipboard) {
            throw new Error('A cópia não está disponível neste dispositivo.');
          }
          const copied = await withTimeout(
            navigator.clipboard.writeText(values.text).then(() => true),
            5000,
            false,
            'chat:copiar-mensagem'
          );
          if (!copied) throw new Error('A cópia da mensagem não respondeu no prazo.');
          if (!isCurrent()) return false;
          setCopiedMessageId(values.messageId);
          setTimeout(() => {
            if (isCurrent()) {
              setCopiedMessageId((current) => (current === values.messageId ? null : current));
            }
          }, 2000);
          return true;
        },
        (errors) => {
          if (isCurrent()) {
            Alert.alert('Não foi possível copiar', Object.values(flattenFormErrors(errors))[0]);
          }
        }
      );
    } catch (error) {
      if (isCurrent()) {
        Alert.alert(
          'Não foi possível copiar',
          error instanceof Error ? error.message : 'Confira a mensagem.'
        );
      }
      return false;
    }
  };

  const handleStartEditMessage = (msg: ChatMessage) => {
    if (operationRef.current) return;
    setEditingMessageId(msg.id);
    setEditText(msg.text);
  };

  const handleCancelEdit = () => {
    if (operationRef.current) return;
    setEditingMessageId(null);
    setEditText('');
  };

  return {
    utilityPending,
    utilityBusy,
    handleClearChat,
    handleCopyMessage,
    handleStartEditMessage,
    handleCancelEdit,
  };
}
