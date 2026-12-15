import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  beginAssistantOrderTimingTurn,
  cancelAssistantOrderTimingTurn,
  markAssistantOrderFirstSignal,
} from '../../../../../shared-utils/ai-agent/assistantOrderTimingMetrics';
import type { GeminiContent } from '../../../services/aiAgent/mobileAgentTypes';
import type { ChatMessage, ParsedFinancialIntent } from '../../../services/financialAiAssistantService';
import type { FinancialCategory } from '../../../services/mobileFinanceService';
import {
  appendFinancialTimelineCard,
  type FinancialCardTimelineEntry,
  updateFinancialTimelineCardState,
} from '../components/chat/financialCardTimeline';
import type { CardVisualState } from '../types/CardVisualState';
import { useFinancialAiChatUtilities } from './ai-chat/useFinancialAiChatUtilities';
import { useFinancialAiMessaging } from './ai-chat/useFinancialAiMessaging';
import { useFinancialAiTransactionActions } from './ai-chat/useFinancialAiTransactionActions';
import { useFinancialAiVoiceSession } from './useFinancialAiVoiceSession';

interface UseFinancialAiChatProps {
  categories: FinancialCategory[];
  onTransactionRegistered: () => void | Promise<void>;
  userName?: string;
  userProfile?: any;
}

/**
 * Orquestra estado de conversa, sessões de voz, timeline de cartões e ações financeiras assistidas por IA.
 */
export function useFinancialAiChat({
  categories,
  onTransactionRegistered,
  userName = 'Operador',
  userProfile,
}: UseFinancialAiChatProps) {
  const [inputText, setInputText] = useState('');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<ParsedFinancialIntent | null>(null);
  const [activeDraft, setActiveDraft] = useState<ParsedFinancialIntent | null>(null);
  const [registering, setRegistering] = useState(false);
  const [timelineCards, setTimelineCards] = useState<FinancialCardTimelineEntry[]>([]);
  const [activeTimelineCardId, setActiveTimelineCardId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const scrollViewRef = useRef<ScrollView>(null);
  const geminiHistoryRef = useRef<GeminiContent[]>([]);
  const mountedRef = useRef(true);
  const scopeRef = useRef({ userName, revision: 0 });
  if (scopeRef.current.userName !== userName) {
    scopeRef.current = { userName, revision: scopeRef.current.revision + 1 };
  }
  const operationRef = useRef<object | null>(null);
  const mediaControlBusy = useRef(false);
  const utilitiesRef = useRef<{ utilityPending: React.MutableRefObject<object | null> } | null>(null);
  const voiceRef = useRef<{ clearLivePill: () => void; clearSession: () => void }>({
    clearLivePill: () => {},
    clearSession: () => {},
  });
  const latest = useRef({
    inputText,
    editText,
    pendingIntent,
    timelineCards,
    messages,
    editingMessageId,
  });
  latest.current = {
    inputText,
    editText,
    pendingIntent,
    timelineCards,
    messages,
    editingMessageId,
  };

  const abortControllerRef = useRef<AbortController | null>(null);
  const abortActiveRequest = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const publishTimelineCard = (
    intent: ParsedFinancialIntent,
    cardState: CardVisualState,
    afterMessageId: string
  ) => {
    const entry = {
      id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      afterMessageId,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      intent,
      cardState,
    };
    setTimelineCards((current) => appendFinancialTimelineCard(current, entry));
    setActiveTimelineCardId(entry.id);
    scrollToBottom();
  };

  const finishActiveTimelineCard = (cardState: 'SAVED' | 'DISCARDED') => {
    setTimelineCards((current) =>
      updateFinancialTimelineCardState(current, activeTimelineCardId, cardState)
    );
    setActiveTimelineCardId(null);
  };

  const latestTimelineAnchor = () => {
    const activeMsgs = messages.filter((message) => !message.status || message.status === 'ACTIVE');
    return (
      (activeMsgs.length ? activeMsgs[activeMsgs.length - 1]?.id : null) ||
      (timelineCards.length ? timelineCards[timelineCards.length - 1]?.afterMessageId : '') ||
      ''
    );
  };

  const runOperation = async (
    kind: 'message' | 'write' | 'media',
    action: (isCurrent: () => boolean) => Promise<unknown>
  ) => {
    if (
      operationRef.current ||
      mediaControlBusy.current ||
      utilitiesRef.current?.utilityPending.current
    ) {
      return false;
    }
    const token = {};
    const scope = scopeRef.current;
    const revision = scope.revision;
    const isCurrent = () =>
      mountedRef.current && scopeRef.current === scope && scope.revision === revision;
    operationRef.current = token;
    if (kind === 'message') {
      beginAssistantOrderTimingTurn('mobile');
      setLoading(true);
    } else if (kind === 'write') {
      setRegistering(true);
    } else {
      setMediaBusy(true);
    }
    try {
      return await action(isCurrent);
    } finally {
      if (operationRef.current === token) operationRef.current = null;
      if (kind === 'message') cancelAssistantOrderTimingTurn('mobile');
      if (mountedRef.current) {
        if (kind === 'message') setLoading(false);
        else if (kind === 'write') setRegistering(false);
        else setMediaBusy(mediaControlBusy.current);
      }
    }
  };

  useEffect(() => {
    if (!loading) return;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => markAssistantOrderFirstSignal('mobile'));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [loading]);

  const messaging = useFinancialAiMessaging({
    categories,
    userProfile,
    mountedRef,
    geminiHistoryRef,
    latestRef: latest,
    setMessages,
    setInputText,
    setEditText,
    setEditingMessageId,
    setPendingIntent,
    publishTimelineCard,
    scrollToBottom,
    runOperation,
    getClearVoiceLivePill: () => voiceRef.current.clearLivePill,
  });

  const voice = useFinancialAiVoiceSession({
    userName,
    userProfile,
    mountedRef,
    scopeRef,
    operationRef,
    mediaControlBusy,
    latestInputText: () => latest.current.inputText,
    setInputText,
    setMessages,
    setMediaBusy,
    runMediaOperation: (action) => runOperation('media', action),
    publishPreparedTransactionCard: messaging.publishPreparedTransactionCard,
  });
  voiceRef.current = { clearLivePill: voice.clearLivePill, clearSession: voice.clearSession };

  const utilities = useFinancialAiChatUtilities({
    scopeRef,
    mountedRef,
    operationRef,
    latestRef: latest,
    geminiHistoryRef,
    clearVoiceSession: voice.clearSession,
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
  });
  utilitiesRef.current = { utilityPending: utilities.utilityPending };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      scopeRef.current.revision += 1;
      voice.disposeMedia();
      abortActiveRequest();
    };
  }, [voice.disposeMedia, abortActiveRequest]);

  const transactionActions = useFinancialAiTransactionActions({
    userName,
    activeTimelineCardId,
    latestRef: latest,
    setTimelineCards,
    setPendingIntent,
    setActiveDraft,
    setActiveTimelineCardId,
    finishActiveTimelineCard,
    onTransactionRegistered,
    runOperation,
  });

  return {
    inputText,
    messages,
    loading,
    pendingIntent,
    activeDraft,
    registering,
    timelineCards,
    activeTimelineCardId,
    editingMessageId,
    editText,
    copiedMessageId,
    voiceState: voice.voiceState,
    livePill: voice.livePill,
    liveState: voice.liveState,
    liveQuota: voice.liveQuota,
    mediaBusy,
    mediaError: voice.mediaError,
    utilityBusy: utilities.utilityBusy,
    isRecordingActive: voice.isRecordingActive,
    scrollViewRef,
    setInputText,
    setEditText,
    setPendingIntent,
    handleClearChat: utilities.handleClearChat,
    handleCopyMessage: utilities.handleCopyMessage,
    handleStartEditMessage: utilities.handleStartEditMessage,
    handleCancelEdit: utilities.handleCancelEdit,
    handleSaveAndResend: messaging.handleSaveAndResend,
    handleSendMessage: messaging.handleSendMessage,
    handleStartVoice: voice.handleStartVoice,
    handleStartLive: voice.handleStartLive,
    handleToggleLivePause: voice.handleToggleLivePause,
    handleToggleLiveMute: voice.handleToggleLiveMute,
    handleEndLive: voice.handleEndLive,
    handleStopVoice: voice.handleStopVoice,
    handleCancelVoice: voice.handleCancelVoice,
    ...transactionActions,
    latestTimelineAnchor,
    publishTimelineCard,
  };
}
