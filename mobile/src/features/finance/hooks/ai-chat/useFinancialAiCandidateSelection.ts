import type React from 'react';
import { Alert } from 'react-native';
import type { z } from 'zod';
import { financialCandidateSelectionFormSchema } from '../../../../../../shared-utils/financialFormSchemas';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { rebuildFinancialBatch } from '../../../../services/financial/extraction/financialBatchQueue';
import type { ParsedFinancialIntent } from '../../../../services/financialAiAssistantService';
import type { FinancialCardTimelineEntry } from '../../components/chat/financialCardTimeline';
import { confirmationFormSchema } from '../financialAiChatSchemas';

interface UseFinancialAiCandidateSelectionParams {
  latestRef: React.MutableRefObject<{
    pendingIntent: ParsedFinancialIntent | null;
    timelineCards: FinancialCardTimelineEntry[];
  }>;
  setTimelineCards: React.Dispatch<React.SetStateAction<FinancialCardTimelineEntry[]>>;
  setPendingIntent: React.Dispatch<React.SetStateAction<ParsedFinancialIntent | null>>;
  runOperation: (
    kind: 'message' | 'write' | 'media',
    action: (isCurrent: () => boolean) => Promise<unknown>
  ) => Promise<any>;
}

/**
 * Gerencia a escolha validada de uma conta candidata para uma intenção financeira ou cartão da timeline.
 */
export function useFinancialAiCandidateSelection({
  latestRef,
  setTimelineCards,
  setPendingIntent,
  runOperation,
}: UseFinancialAiCandidateSelectionParams) {
  const candidateForm = useZodForm(financialCandidateSelectionFormSchema, {
    candidate: { id: '', amount: 0 },
  });

  const selectCandidate = (candidate: unknown, cardId?: string) =>
    runOperation('write', async (isCurrent) => {
      const card = cardId
        ? latestRef.current.timelineCards.find((entry) => entry.id === cardId)
        : null;
      if (cardId && (!card || ['SAVED', 'DISCARDED', 'SAVING'].includes(card.cardState))) {
        return false;
      }
      const parent = card?.intent || latestRef.current.pendingIntent;
      if (!parent) return false;
      const current = parent.batchDraftsList?.[0] || parent;
      const original = JSON.stringify(parent);
      try {
        return await candidateForm.validateAndRun(
          {
            cardId,
            candidate: candidate as z.input<typeof financialCandidateSelectionFormSchema>['candidate'],
          },
          async (values) => {
            if (!isCurrent()) return false;
            const owner = cardId
              ? latestRef.current.timelineCards.find((entry) => entry.id === values.cardId)?.intent
              : latestRef.current.pendingIntent;
            if (!owner || JSON.stringify(owner) !== original) return false;
            const offered = current.candidateAccounts?.find(
              (account) => JSON.stringify(account) === JSON.stringify(candidate)
            );
            if (!offered) {
              Alert.alert(
                'Revise a conta selecionada',
                'A conta não pertence às opções atuais desta movimentação. Consulte novamente.'
              );
              return false;
            }
            const next = {
              ...current,
              matchedAccount: values.candidate,
              supplier: values.candidate.counterparty || values.candidate.description,
              amount: values.candidate.amount,
              totalAmount: values.candidate.amount,
              dueDate: values.candidate.due_date,
              candidateAccounts: undefined,
            };
            const checked = confirmationFormSchema.safeParse(next);
            const selected: ParsedFinancialIntent = {
              ...next,
              isReadyForConfirmation: checked.success,
              validationStatus: checked.success ? 'ready' : 'needs_input',
              missingFields: checked.success
                ? []
                : checked.error.issues.map((issue) => issue.path.join('.')),
              questionToUser: checked.success
                ? `Conta selecionada: ${values.candidate.counterparty || values.candidate.description || values.candidate.id}. Confira antes de registrar.`
                : checked.error.issues[0].message,
            };
            const updated = parent.batchDraftsList?.length
              ? rebuildFinancialBatch(parent, [selected, ...parent.batchDraftsList.slice(1)])!
              : selected;
            if (cardId) {
              setTimelineCards((cards) =>
                cards.map((entry) =>
                  entry.id === values.cardId
                    ? {
                        ...entry,
                        intent: updated,
                        cardState: checked.success ? 'READY_TO_CONFIRM' : 'NEEDS_INPUT',
                      }
                    : entry
                )
              );
            } else {
              setPendingIntent(updated);
            }
            return true;
          },
          (errors) => {
            if (isCurrent()) {
              Alert.alert('Revise a conta selecionada', Object.values(flattenFormErrors(errors))[0]);
            }
          }
        );
      } catch {
        if (isCurrent()) {
          Alert.alert(
            'Revise a conta selecionada',
            'Não foi possível selecionar a conta. Confira as opções e tente novamente.'
          );
        }
        return false;
      }
    });

  const handleSelectCandidate = (candidate: unknown) => selectCandidate(candidate);
  const handleSelectTimelineCandidate = (cardId: string, candidate: unknown) =>
    selectCandidate(candidate, cardId);

  return {
    handleSelectCandidate,
    handleSelectTimelineCandidate,
  };
}
