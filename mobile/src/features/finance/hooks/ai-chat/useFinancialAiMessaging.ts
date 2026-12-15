import type React from 'react';
import { Alert } from 'react-native';
import type { z } from 'zod';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { financialPreparedIntentFormSchema } from '../../../../../../shared-utils/financialFormSchemas';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { MobileAgentService } from '../../../../services/aiAgent/mobileAgentService';
import type { ExecutedToolRecord, GeminiContent } from '../../../../services/aiAgent/mobileAgentTypes';
import type { ChatMessage, ParsedFinancialIntent } from '../../../../services/financialAiAssistantService';
import type { FinancialCategory } from '../../../../services/mobileFinanceService';
import { confirmationFormSchema, messageFormSchema } from '../financialAiChatSchemas';
import type { CardVisualState } from '../../types/CardVisualState';

interface UseFinancialAiMessagingParams {
  categories: FinancialCategory[];
  userProfile?: any;
  mountedRef: React.MutableRefObject<boolean>;
  geminiHistoryRef: React.MutableRefObject<GeminiContent[]>;
  latestRef: React.MutableRefObject<{
    inputText: string;
    editText: string;
    messages: ChatMessage[];
  }>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  setEditText: React.Dispatch<React.SetStateAction<string>>;
  setEditingMessageId: React.Dispatch<React.SetStateAction<string | null>>;
  setPendingIntent: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  publishTimelineCard: (
    intent: ParsedFinancialIntent,
    cardState: CardVisualState,
    afterMessageId: string
  ) => void;
  scrollToBottom: () => void;
  runOperation: (
    kind: 'message' | 'write' | 'media',
    action: (isCurrent: () => boolean) => Promise<unknown>
  ) => Promise<any>;
  getClearVoiceLivePill: () => () => void;
}

/**
 * Gerencia envio e edição de mensagens no chat financeiro, chamada ao agente e publicação de rascunhos.
 */
export function useFinancialAiMessaging({
  categories,
  userProfile,
  mountedRef,
  geminiHistoryRef,
  latestRef,
  setMessages,
  setInputText,
  setEditText,
  setEditingMessageId,
  setPendingIntent,
  publishTimelineCard,
  scrollToBottom,
  runOperation,
  getClearVoiceLivePill,
}: UseFinancialAiMessagingParams) {
  const inputForm = useZodForm(messageFormSchema, { text: '' });
  const preparedForm = useZodForm(financialPreparedIntentFormSchema, {
    type: 'expense',
    description: '',
    amount: 0,
  });

  const publishPreparedTransactionCard = (
    createdTx: ExecutedToolRecord,
    asstMsgId: string,
    isCurrent = () => mountedRef.current,
    addVoiceAnchor = false
  ) => {
    if (!createdTx || !createdTx.result?.success) return;
    const txData = createdTx.result?.data || createdTx.args;
    if (!txData) return;

    const matchedCat = categories.find((c) => c.id === txData.categoriaId);
    const catName = txData.categoriaNome || matchedCat?.name || 'Categoria não informada';
    const intent: ParsedFinancialIntent = {
      type: txData.tipo,
      amount: txData.valor,
      totalAmount: txData.valor,
      description: txData.descricao,
      categoryName: catName,
      categoryId: txData.categoriaId || undefined,
      businessPurpose: txData.finalidade || 'BUSINESS',
      paymentMethod: txData.formaPagamento || '',
      vehicle: txData.veiculo || undefined,
      date: txData.data || new Date().toISOString().split('T')[0],
      missingFields: [],
      isReadyForConfirmation: true,
      validationStatus: 'ready',
    };
    return preparedForm.enqueueAndRun(
      intent as z.input<typeof financialPreparedIntentFormSchema>,
      (values) => {
        if (!isCurrent()) return false;
        const parsed = values as ParsedFinancialIntent;
        const ready = confirmationFormSchema.safeParse(parsed).success;
        parsed.isReadyForConfirmation = ready;
        parsed.validationStatus = ready ? 'ready' : 'needs_input';
        if (addVoiceAnchor) {
          setMessages((curr) => [
            ...curr,
            {
              id: asstMsgId,
              sender: 'assistant',
              text: 'Movimentação preparada por voz. Confira os dados no cartão antes de confirmar.',
              timestamp: new Date().toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              }),
              status: 'ACTIVE',
            },
          ]);
        }
        setPendingIntent(parsed);
        publishTimelineCard(parsed, ready ? 'READY_TO_CONFIRM' : 'NEEDS_INPUT', asstMsgId);
        return true;
      },
      (errors) => {
        if (isCurrent()) {
          Alert.alert('Revise a movimentação preparada', Object.values(flattenFormErrors(errors))[0]);
        }
      }
    );
  };

  const publishPreparedTransactionCards = async (
    executedTools: ExecutedToolRecord[],
    asstMsgId: string,
    isCurrent: () => boolean
  ) => {
    for (const tool of executedTools.filter(
      (entry) => entry.name === 'criarMovimentacaoFinanceira' && entry.result?.success
    )) {
      if (!isCurrent()) return;
      await publishPreparedTransactionCard(tool, asstMsgId, isCurrent);
    }
  };

  const sendValidatedMessage = (text: string, targetMessageId?: string) =>
    runOperation('message', async (isCurrent) => {
      try {
        return await inputForm.validateAndRun(
          { text, targetMessageId },
          async (values) => {
            const sourceMessages = latestRef.current.messages;
            const target = values.targetMessageId
              ? sourceMessages.find((message) => message.id === values.targetMessageId)
              : undefined;
            if (values.targetMessageId && !target) {
              Alert.alert('Revise a mensagem', 'A mensagem editada não está mais disponível.');
              return false;
            }
            if (!isCurrent()) return false;
            const response = await withTimeout(
              MobileAgentService.sendMessage(values.text, geminiHistoryRef.current, undefined, {
                permissionContext: userProfile,
              }),
              45_000,
              null,
              'Análise da mensagem financeira'
            );
            if (!isCurrent()) return false;
            if (!response) {
              throw new Error(
                'A análise demorou demais. Sua mensagem foi preservada; tente novamente.'
              );
            }
            const { result, updatedHistory } = response;
            if (!result || typeof result.answer !== 'string') {
              throw new Error('O assistente não confirmou a análise. Tente novamente.');
            }
            geminiHistoryRef.current = updatedHistory;
            const timeStr = new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });
            const editedMessage: ChatMessage = {
              id: 'usr_' + Date.now(),
              sender: 'user',
              text: values.text,
              timestamp: timeStr,
              ...(target
                ? {
                    parentMessageId: target.id,
                    version: (target.version || 1) + 1,
                    status: 'ACTIVE' as const,
                    editedAt: timeStr,
                  }
                : {}),
            };
            const assistantMessage: ChatMessage = {
              id: 'asst_' + Date.now(),
              sender: 'assistant',
              text: result.answer,
              timestamp: timeStr,
            };
            setMessages((current) => {
              const targetIndex = target
                ? current.findIndex((message) => message.id === target.id)
                : -1;
              const base = target
                ? current.map((message, index) =>
                    message.id === target.id
                      ? { ...message, status: 'SUPERSEDED' as const }
                      : index > targetIndex
                        ? { ...message, status: 'BRANCH_INACTIVE' as const }
                        : message
                  )
                : current;
              return [...base, editedMessage, assistantMessage];
            });
            if (target) {
              setEditingMessageId(null);
              setEditText('');
            } else {
              setInputText((current) => (current.trim() === values.text ? '' : current));
            }
            getClearVoiceLivePill()();
            await publishPreparedTransactionCards(
              result.executedTools,
              assistantMessage.id,
              isCurrent
            );
            scrollToBottom();
            return true;
          },
          (errors) => {
            if (isCurrent()) {
              Alert.alert('Revise a mensagem', Object.values(flattenFormErrors(errors))[0]);
            }
          }
        );
      } catch (error) {
        if (isCurrent()) {
          Alert.alert(
            'Erro ao consultar o assistente',
            error instanceof Error
              ? error.message
              : 'Não foi possível analisar a mensagem. Tente novamente.'
          );
        }
        return false;
      }
    });

  const handleSaveAndResend = (targetMsg: ChatMessage) =>
    sendValidatedMessage(latestRef.current.editText, targetMsg.id);
  const handleSendMessage = (textToSend?: string) =>
    sendValidatedMessage(textToSend ?? latestRef.current.inputText);

  return {
    publishPreparedTransactionCard,
    handleSaveAndResend,
    handleSendMessage,
  };
}
