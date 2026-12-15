import type React from 'react';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { advanceFinancialBatch } from '../../../../services/financial/extraction/financialBatchQueue';
import type { ParsedFinancialIntent } from '../../../../services/financialAiAssistantService';
import {
  confirmFinancialDraft,
  createFinancialTransactionId,
} from '../../../../services/mobileFinanceService';
import {
  updateFinancialTimelineCardState,
  type FinancialCardTimelineEntry,
} from '../../components/chat/financialCardTimeline';
import type { CardVisualState } from '../../types/CardVisualState';
import { confirmationFormSchema, singleTransactionFormSchema } from '../financialAiChatSchemas';
import { useFinancialAiCandidateSelection } from './useFinancialAiCandidateSelection';

const uncertainMessage =
  'Não foi possível confirmar o registro. Confira as movimentações antes de repetir.';

interface UseFinancialAiTransactionActionsParams {
  userName: string;
  activeTimelineCardId: string | null;
  latestRef: React.MutableRefObject<{
    pendingIntent: ParsedFinancialIntent | null;
    timelineCards: FinancialCardTimelineEntry[];
  }>;
  setTimelineCards: React.Dispatch<React.SetStateAction<FinancialCardTimelineEntry[]>>;
  setPendingIntent: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  setActiveDraft: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  setActiveTimelineCardId: React.Dispatch<React.SetStateAction<string | null>>;
  finishActiveTimelineCard: (cardState: 'SAVED' | 'DISCARDED') => void;
  onTransactionRegistered: () => void | Promise<void>;
  runOperation: (
    kind: 'message' | 'write' | 'media',
    action: (isCurrent: () => boolean) => Promise<unknown>
  ) => Promise<any>;
}

async function notifyListRefreshAfterSave(
  onTransactionRegistered: () => void | Promise<void>,
  isCurrent: () => boolean
) {
  try {
    const refreshed = await withTimeout(
      Promise.resolve(onTransactionRegistered()).then(() => true),
      15_000,
      false,
      'Atualização das movimentações'
    );
    if (!refreshed && isCurrent()) {
      Alert.alert('Registro salvo', 'A atualização da lista demorou demais. Confira as movimentações.');
    }
  } catch {
    if (isCurrent()) {
      Alert.alert('Registro salvo', 'Não foi possível atualizar a lista. Confira as movimentações.');
    }
  }
}

/**
 * Encapsula validação RHF/Zod e persistência idempotente de movimentações no chat financeiro.
 */
export function useFinancialAiTransactionActions({
  userName,
  activeTimelineCardId,
  latestRef,
  setTimelineCards,
  setPendingIntent,
  setActiveDraft,
  setActiveTimelineCardId,
  finishActiveTimelineCard,
  onTransactionRegistered,
  runOperation,
}: UseFinancialAiTransactionActionsParams) {
  const intentForm = useZodForm(confirmationFormSchema, { paymentMethod: '' });
  const transactionForm = useZodForm(singleTransactionFormSchema, {
    description: '',
    amount: 0,
    type: 'expense',
    date: '',
    payment_method: '',
  });

  const uncertainWrites = useRef(new Set<string>());
  const confirmedWrites = useRef(new Set<string>());
  const completedBatchCounts = useRef(new Map<string, number>());

  const candidateSelection = useFinancialAiCandidateSelection({
    latestRef,
    setTimelineCards,
    setPendingIntent,
    runOperation,
  });

  const confirmIntent = (
    intent: ParsedFinancialIntent,
    idempotencyKey: string,
    cardId: string | null,
    clearPending: boolean
  ) =>
    runOperation('write', async (isCurrent) => {
      const writeKey = `${userName}:${idempotencyKey}`;
      if (uncertainWrites.current.has(writeKey)) {
        Alert.alert('Registro não confirmado', uncertainMessage);
        return false;
      }
      if (confirmedWrites.current.has(writeKey)) return false;
      const mark = (state: CardVisualState) => {
        if (isCurrent()) {
          setTimelineCards((current) => updateFinancialTimelineCardState(current, cardId, state));
        }
      };
      let writing = false;
      try {
        return await intentForm.validateAndRun(
          { ...intent, paymentMethod: intent.paymentMethod ?? '' },
          async (values) => {
            if (!isCurrent()) return false;
            mark('SAVING');
            writing = true;
            const response = await withTimeout(
              confirmFinancialDraft(values as ParsedFinancialIntent, idempotencyKey, userName),
              20_000,
              null,
              'Confirmação financeira assistida'
            );
            if (!response || (response.success && !response.recordId)) {
              uncertainWrites.current.add(writeKey);
              mark('ERROR');
              if (isCurrent()) Alert.alert('Registro não confirmado', uncertainMessage);
              return false;
            }
            if (response.success === true) confirmedWrites.current.add(writeKey);
            if (!isCurrent()) return false;
            if (response.success !== true) {
              mark('ERROR');
              Alert.alert('Erro ao Salvar', response.error || 'Não foi possível registrar a movimentação.');
              return false;
            }
            confirmedWrites.current.add(writeKey);
            writing = false;
            const card = latestRef.current.timelineCards.find((entry) => entry.id === cardId);
            const remaining = card?.intent.batchDraftsList?.length
              ? advanceFinancialBatch(card.intent)
              : null;
            if (remaining && card) {
              const completedCount = (completedBatchCounts.current.get(card.id) || 0) + 1;
              completedBatchCounts.current.set(card.id, completedCount);
              setTimelineCards((cards) =>
                cards.map((entry) =>
                  entry.id === cardId
                    ? {
                        ...entry,
                        intent: remaining,
                        cardState: remaining.isReadyForConfirmation ? 'READY_TO_CONFIRM' : 'NEEDS_INPUT',
                      }
                    : entry
                )
              );
            } else {
              mark('SAVED');
            }
            if (clearPending) {
              setPendingIntent(null);
              setActiveDraft(null);
              setActiveTimelineCardId(null);
            }
            await notifyListRefreshAfterSave(onTransactionRegistered, isCurrent);
            return true;
          },
          (errors) => {
            if (isCurrent()) {
              Alert.alert('Revise a movimentação', Object.values(flattenFormErrors(errors))[0]);
            }
          }
        );
      } catch (error) {
        if (writing) uncertainWrites.current.add(writeKey);
        mark('ERROR');
        if (isCurrent()) {
          Alert.alert(
            writing ? 'Registro não confirmado' : 'Erro ao Salvar',
            writing
              ? uncertainMessage
              : error instanceof Error
                ? error.message
                : 'Revise a movimentação.'
          );
        }
        return false;
      }
    });

  const handleConfirmRegister = () => {
    const intent = latestRef.current.pendingIntent;
    if (!intent) return Promise.resolve(false);
    const key =
      'draft_' +
      JSON.stringify([
        intent.description || intent.supplier,
        intent.amount ?? intent.totalAmount,
        intent.date,
        intent.paymentMethod,
        intent.categoryId,
      ]);
    return confirmIntent(intent, key, activeTimelineCardId, true);
  };

  const handleConfirmTimelineCard = (cardId: string, intent: ParsedFinancialIntent) => {
    const current = latestRef.current.timelineCards.find((card) => card.id === cardId);
    if (!current || current.cardState === 'SAVED' || current.cardState === 'DISCARDED') {
      return Promise.resolve(false);
    }
    const expected = current.intent.batchDraftsList?.[0] || current.intent;
    if (JSON.stringify(expected) !== JSON.stringify(intent)) return Promise.resolve(false);
    return confirmIntent(
      expected,
      `agent-card_${cardId}_${completedBatchCounts.current.get(cardId) || 0}`,
      cardId,
      false
    );
  };

  const handleConfirmRegisterSingle = (intent: ParsedFinancialIntent, index: number) =>
    runOperation('write', async (isCurrent) => {
      const draft = intent.batchDraftsList?.[index] || intent;
      const values = {
        type: draft.type || 'expense',
        amount: draft.amount ?? draft.totalAmount ?? 0,
        description: draft.description || '',
        payment_method: draft.paymentMethod || '',
        date: draft.date || new Date().toISOString().split('T')[0],
        category_name: draft.categoryName,
        purpose: draft.businessPurpose === 'UNKNOWN' ? undefined : draft.businessPurpose,
      };
      const key = `${userName}:single:${JSON.stringify(values)}`;
      if (confirmedWrites.current.has(key)) return false;
      if (uncertainWrites.current.has(key)) {
        Alert.alert('Registro não confirmado', uncertainMessage);
        return false;
      }
      let writing = false;
      try {
        return await transactionForm.validateAndRun(
          values,
          async (parsed) => {
            if (!isCurrent()) return false;
            writing = true;
            const result = await withTimeout(
              createFinancialTransactionId(parsed),
              20_000,
              null,
              'Registro financeiro assistido'
            );
            if (!result || (result.success && !result.data?.id)) {
              uncertainWrites.current.add(key);
              if (isCurrent()) Alert.alert('Registro não confirmado', uncertainMessage);
              return false;
            }
            if (result.success === true) confirmedWrites.current.add(key);
            if (!isCurrent()) return false;
            if (result.success !== true) {
              Alert.alert('Erro ao Salvar', result.error || 'Não foi possível registrar a movimentação.');
              return false;
            }
            confirmedWrites.current.add(key);
            writing = false;
            if (intent.batchDraftsList?.length) setPendingIntent(advanceFinancialBatch(intent, index));
            else setPendingIntent(null);
            finishActiveTimelineCard('SAVED');
            await notifyListRefreshAfterSave(onTransactionRegistered, isCurrent);
            return true;
          },
          (errors) => {
            if (isCurrent()) {
              Alert.alert('Revise a movimentação', Object.values(flattenFormErrors(errors))[0]);
            }
          }
        );
      } catch {
        if (writing) uncertainWrites.current.add(key);
        if (isCurrent()) Alert.alert('Registro não confirmado', uncertainMessage);
        return false;
      }
    });

  return {
    handleConfirmRegister,
    handleConfirmTimelineCard,
    ...candidateSelection,
    handleConfirmRegisterSingle,
  };
}
