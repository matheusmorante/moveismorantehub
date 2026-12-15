import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { AppSettings, getSettings, subscribeToSettings } from '@/pages/utils/settingsService';
import { getAgentPageContext } from '@/services/aiAgent/getAgentPageContext';
import { markAssistantOrderFirstSignal } from '../../../../../shared-utils/ai-agent/assistantOrderTimingMetrics';
import { type ChatMessage } from '../AIChatAssistantMessages';
import { AIChatAssistantPanelBody } from './AIChatAssistantPanelBody';
import { readInitialChatCache } from './aiChatStorageHelpers';
import { useAIChatMessageHandlers } from './useAIChatMessageHandlers';
import { useAIChatVoiceControl } from './useAIChatVoiceControl';

export interface AIChatAssistantProps {
  isFloating?: boolean;
  forceOpen?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  mode?: 'drawer' | 'floating';
}

export default function AIChatAssistant({
  isFloating = false,
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
  mode = 'drawer',
}: AIChatAssistantProps) {
  const location = useLocation();
  const { user, profile } = useAuth();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;

  useEffect(() => {
    const handleGlobalOpen = () => setInternalIsOpen(true);
    window.addEventListener('morante:open-agent', handleGlobalOpen);
    return () => window.removeEventListener('morante:open-agent', handleGlobalOpen);
  }, []);

  const [settings, setSettings] = useState<AppSettings>(getSettings());
  useEffect(() => {
    const unsubscribe = subscribeToSettings((newSettings) => setSettings(newSettings));
    return () => unsubscribe();
  }, []);

  const aiName = settings.aiPrompts?.aiName || 'Seu Lizandro';
  const aiAvatar = settings.aiPrompts?.aiAvatar || '/lizandro.png';
  const [initialCache] = useState(() => readInitialChatCache(aiName));
  const [messages, setMessages] = useState<ChatMessage[]>(initialCache.messages);
  const [geminiHistory, setGeminiHistory] = useState(initialCache.history);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(initialCache.error);

  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const requestRef = useRef<{ controller: AbortController; scope: string } | null>(null);
  const scope = JSON.stringify([user?.id, location.pathname, isOpen]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const inputRef = useRef(input);
  inputRef.current = input;
  const sendRef = useRef<(text?: string) => Promise<unknown>>(async () => {});

  const updateInput = (value: string) => {
    inputRef.current = value;
    setInput(value);
  };
  const showError = (message: string) => {
    if (mountedRef.current) {
      setError(message);
      toast.error(message);
    }
  };
  const validationError = (errors: Parameters<typeof flattenFormErrors>[0]) =>
    showError(Object.values(flattenFormErrors(errors))[0] || 'Confira os dados da conversa.');

  const voice = useAIChatVoiceControl({
    isOpen,
    pathname: location.pathname,
    userId: user?.id,
    initialAutoSpeakEnabled: initialCache.enabled,
    scopeRef,
    inputRef,
    busyRef,
    mountedRef,
    sendRef,
    updateInput,
    setError,
    showError,
    validationError,
  });

  const { handleSendMessage, handleClearHistory } = useAIChatMessageHandlers({
    isOpen,
    pathname: location.pathname,
    userId: user?.id,
    profile: profile ?? null,
    settings,
    aiName,
    messages,
    setMessages,
    geminiHistory,
    setGeminiHistory,
    input,
    initialCacheError: initialCache.error,
    initialAutoSpeakEnabled: initialCache.enabled,
    isAutoSpeakEnabled: voice.isAutoSpeakEnabled,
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
    pauseRecognitionForSubmit: voice.pauseRecognitionForSubmit,
    resumeCallAfterSubmit: voice.resumeCallAfterSubmit,
    speak: voice.speak,
    stopVoice: voice.stopVoice,
    updateCallMode: voice.updateCallMode,
  });
  sendRef.current = handleSendMessage;

  const handleClose = () => {
    requestRef.current?.controller.abort();
    voice.stopVoice();
    if (controlledOnClose) controlledOnClose();
    else setInternalIsOpen(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRef.current?.controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!isLoading) return;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => markAssistantOrderFirstSignal('erp'));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [isLoading]);

  const { clearPendingSpeech } = voice;

  useEffect(() => {
    const currentScope = scope;
    return () => {
      if (requestRef.current?.scope === currentScope) requestRef.current.controller.abort();
      clearPendingSpeech();
    };
  }, [scope, clearPendingSpeech]);

  const activePageContext = getAgentPageContext(location.pathname);

  if (mode === 'drawer') {
    if (!isOpen) return null;
    return (
      <div className="fixed inset-0 z-[99999] flex justify-end" data-testid="agent-drawer-root">
        <div
          onClick={handleClose}
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity"
        />
        <div className="relative w-full sm:w-[480px] md:w-[520px] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col z-10">
          <AIChatAssistantPanelBody
            variant="drawer"
            mode={mode}
            currentModule={activePageContext.currentModule}
            aiAvatar={aiAvatar}
            aiName={aiName}
            messages={messages}
            input={input}
            error={error}
            isOpen={isOpen}
            isListening={voice.isListening}
            isCallMode={voice.isCallMode}
            isLoading={isLoading}
            onInputChange={updateInput}
            onSubmit={() => {
              void handleSendMessage();
            }}
            onToggleListening={voice.toggleListening}
            onToggleCallMode={voice.toggleCallMode}
            onClearHistory={handleClearHistory}
            onClose={handleClose}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-[9999] flex flex-col items-end gap-6">
      {isOpen && (
        <div className="w-[440px] h-[660px] glass-card rounded-[3rem] shadow-premium-lg flex flex-col overflow-hidden animate-reveal border border-white/40 dark:border-slate-800/40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl">
          <AIChatAssistantPanelBody
            variant="floating"
            mode={mode}
            aiAvatar={aiAvatar}
            aiName={aiName}
            messages={messages}
            input={input}
            error={error}
            isOpen={isOpen}
            isListening={voice.isListening}
            isCallMode={voice.isCallMode}
            isLoading={isLoading}
            onInputChange={updateInput}
            onSubmit={() => {
              void handleSendMessage();
            }}
            onToggleListening={voice.toggleListening}
            onToggleCallMode={voice.toggleCallMode}
            onClearHistory={handleClearHistory}
            onClose={handleClose}
          />
        </div>
      )}

      {isFloating && (
        <button
          onClick={() => (isOpen ? handleClose() : setInternalIsOpen(true))}
          className={`w-16 h-16 rounded-[2rem] flex items-center justify-center text-white shadow-2xl transition-all hover:scale-110 active:scale-95 overflow-hidden ${
            isOpen
              ? 'bg-slate-800 dark:bg-slate-700 rotate-90'
              : 'bg-indigo-600 shadow-indigo-300 dark:shadow-none'
          }`}
        >
          {isOpen ? (
            <i className="bi bi-x-lg text-2xl"></i>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              {aiAvatar ? (
                <img src={aiAvatar} alt={aiName} className="w-full h-full object-cover" />
              ) : (
                <i className="bi bi-robot text-3xl"></i>
              )}
              <span className="absolute top-3 right-3 w-3 h-3 bg-emerald-400 border-2 border-indigo-600 rounded-full z-10"></span>
            </div>
          )}
        </button>
      )}
    </div>
  );
}
