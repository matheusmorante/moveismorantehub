import React from 'react';
import { AIChatAssistantHeader } from '../AIChatAssistantHeader';
import { AIChatAssistantInputFooter } from '../AIChatAssistantInputFooter';
import { AIChatAssistantMessages, type ChatMessage } from '../AIChatAssistantMessages';

interface AIChatAssistantPanelBodyProps {
  variant: 'drawer' | 'floating';
  mode: 'drawer' | 'floating';
  currentModule?: string;
  aiAvatar: string;
  aiName: string;
  messages: ChatMessage[];
  input: string;
  error: string;
  isOpen: boolean;
  isListening: boolean;
  isCallMode: boolean;
  isLoading: boolean;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onToggleListening: () => void;
  onToggleCallMode: () => void;
  onClearHistory: () => void;
  onClose: () => void;
}

/** Corpo compartilhado do assistente para os modos drawer e floating. */
export const AIChatAssistantPanelBody: React.FC<AIChatAssistantPanelBodyProps> = ({
  variant,
  mode,
  currentModule,
  aiAvatar,
  aiName,
  messages,
  input,
  error,
  isOpen,
  isListening,
  isCallMode,
  isLoading,
  onInputChange,
  onSubmit,
  onToggleListening,
  onToggleCallMode,
  onClearHistory,
  onClose,
}) => (
  <>
    <AIChatAssistantHeader
      variant={variant}
      aiAvatar={aiAvatar}
      aiName={aiName}
      currentModule={currentModule}
      isCallMode={isCallMode}
      isLoading={isLoading}
      onToggleCallMode={onToggleCallMode}
      onClearHistory={onClearHistory}
      onClose={onClose}
    />

    <AIChatAssistantMessages
      messages={messages}
      aiAvatar={aiAvatar}
      aiName={aiName}
      isLoading={isLoading}
      isOpen={isOpen}
      mode={mode}
    />

    {error && <p role="alert" className="px-4 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>}

    <AIChatAssistantInputFooter
      input={input}
      isListening={isListening}
      isCallMode={isCallMode}
      isLoading={isLoading}
      onInputChange={onInputChange}
      onSubmit={onSubmit}
      onToggleListening={onToggleListening}
    />
  </>
);
