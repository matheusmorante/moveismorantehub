import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AppSettings } from '@/pages/utils/settingsService';
import { GeminiAgentService } from '@/services/aiAgent/geminiAgentService';
import { getAgentPageContext } from '@/services/aiAgent/getAgentPageContext';
import { agentResponseSchema } from '../../../../../shared-utils/agentChatFormSchemas';
import { beginAssistantOrderTimingTurn, cancelAssistantOrderTimingTurn } from '../../../../../shared-utils/ai-agent/assistantOrderTimingMetrics';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';
import type { ChatMessage } from '../AIChatAssistantMessages';

interface ExecuteAssistantTurnParams {
  originalInput: string;
  isOpen: boolean;
  pathname: string;
  userId?: string;
  profile: { role?: string; roles?: string[] } | null;
  settings: AppSettings;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  geminiHistory: any[];
  setGeminiHistory: Dispatch<SetStateAction<any[]>>;
  busyRef: MutableRefObject<boolean>;
  mountedRef: MutableRefObject<boolean>;
  requestRef: MutableRefObject<{ controller: AbortController; scope: string } | null>;
  scopeRef: MutableRefObject<string>;
  inputRef: MutableRefObject<string>;
  cacheAvailableRef: MutableRefObject<boolean>;
  uncertainTextsRef: MutableRefObject<Set<string>>;
  validateInput: (
    data: { text: string; history: any[]; pageContext: ReturnType<typeof getAgentPageContext> },
    onValid: (parsed: {
      text: string;
      history: any[];
      pageContext: ReturnType<typeof getAgentPageContext>;
    }) => Promise<boolean> | boolean,
    onInvalid: (errors: any) => void
  ) => Promise<boolean | undefined>;
  persistHistory: (
    nextMessages: ChatMessage[],
    history: any[],
    isCurrent: () => boolean
  ) => Promise<void>;
  updateInput: (value: string) => void;
  setIsLoading: (loading: boolean) => void;
  setError: (message: string) => void;
  showError: (message: string) => void;
  validationError: (errors: any) => void;
  pauseRecognitionForSubmit: () => void;
  resumeCallAfterSubmit: () => void;
  speak: (text: string) => void;
  updateCallMode: (value: boolean) => void;
}

/** Valida a mensagem, executa turno com aborto/timeout de 90s e protege reenvios incertos. */
export async function executeAssistantMessageTurn({
  originalInput,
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
  validateInput,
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
}: ExecuteAssistantTurnParams) {
  if (busyRef.current || !isOpen) return;
  if (!userId) {
    showError('Entre na sua conta antes de consultar o assistente.');
    return;
  }
  const fingerprint = originalInput.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  if (uncertainTextsRef.current.has(fingerprint)) {
    showError(
      'Esta mensagem tem uma ação sem confirmação. Confira o resultado no ERP antes de repetir.'
    );
    return;
  }
  beginAssistantOrderTimingTurn('erp');
  busyRef.current = true;
  setIsLoading(true);
  if (cacheAvailableRef.current) setError('');
  const request = { controller: new AbortController(), scope: scopeRef.current };
  requestRef.current = request;
  const isCurrent = () =>
    mountedRef.current &&
    scopeRef.current === request.scope &&
    !request.controller.signal.aborted;
  let toolDispatched = false;
  let success = false;
  let clearedInput = false;
  pauseRecognitionForSubmit();
  try {
    await validateInput(
      {
        text: originalInput,
        history: geminiHistory,
        pageContext: getAgentPageContext(pathname),
      },
      async (parsed) => {
        if (!isCurrent()) return false;
        if (inputRef.current === originalInput) {
          updateInput('');
          clearedInput = true;
        }
        const nextMessages: ChatMessage[] = [
          ...messages,
          { id: crypto.randomUUID(), role: 'user', content: parsed.text, timestamp: new Date() },
        ];
        setMessages(nextMessages);
        const expired = Symbol('expired');
        const rawResponse = await withTimeout<unknown>(
          GeminiAgentService.sendMessage(parsed.text, parsed.history, parsed.pageContext, {
            signal: request.controller.signal,
            isCurrent,
            onToolDispatch: () => {
              toolDispatched = true;
            },
            ...(profile?.role || profile?.roles?.length
              ? {
                  permissionContext: {
                    userId,
                    role: profile.role,
                    roles: profile.roles,
                    rolePermissions: settings.rolePermissions,
                    enforced: true,
                  },
                }
              : {}),
          }),
          90_000,
          expired,
          'conversa do assistente'
        );
        if (rawResponse === expired) {
          request.controller.abort();
          throw Object.assign(
            new Error('O assistente excedeu o prazo. Confira o resultado das ações iniciadas antes de repetir.'),
            { knownFailure: !toolDispatched }
          );
        }
        if (!isCurrent()) {
          throw Object.assign(
            new Error('Conversa interrompida. Confira o resultado das ações iniciadas antes de repetir.'),
            { knownFailure: !toolDispatched }
          );
        }
        const receipt = agentResponseSchema.safeParse(rawResponse);
        if (!receipt.success) throw new Error('A resposta do assistente não pôde ser confirmada.');
        const response = receipt.data;
        const completed: ChatMessage[] = [
          ...nextMessages,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: response.result.answer,
            timestamp: new Date(),
            executedTools: response.result.executedTools,
          },
        ];
        setGeminiHistory(response.updatedHistory);
        setMessages(completed);
        success = true;
        await persistHistory(completed, response.updatedHistory, isCurrent);
        if (isCurrent()) speak(response.result.answer);
        return true;
      },
      validationError
    );
  } catch (failure) {
    request.controller.abort();
    const knownFailure =
      failure instanceof Error && 'knownFailure' in failure && failure.knownFailure === true;
    if (!knownFailure) uncertainTextsRef.current.add(fingerprint);
    if (mountedRef.current) {
      if (clearedInput && !inputRef.current) updateInput(originalInput);
      updateCallMode(false);
      const message =
        failure instanceof Error
          ? failure.message
          : 'Não foi possível confirmar a resposta do assistente.';
      showError(
        knownFailure
          ? message
          : `${message} Confira o resultado das ações no ERP antes de repetir esta mensagem.`
      );
    }
  } finally {
    cancelAssistantOrderTimingTurn('erp');
    if (requestRef.current === request) requestRef.current = null;
    busyRef.current = false;
    if (mountedRef.current) {
      setIsLoading(false);
      if (success && isCurrent()) resumeCallAfterSubmit();
    }
  }
}
