import type { ParsedFinancialIntent } from './financialTypes';
import { tryPatchDueDateSlots } from '../patchers/dueDateSlotPatcher';
import { tryPatchInstallmentSlots } from '../patchers/installmentSlotPatcher';
import { tryPatchLoanCreditorSlots } from '../patchers/loanCreditorSlotPatcher';
import { tryPatchUnknownFinancialAnswer } from '../patchers/unknownAnswerPatcher';
import {
  tryPatchExpensePurposeAndCategoryTurn,
  tryPatchMultiFieldTurn,
  tryPatchPaymentOrCategoryFollowUpTurn,
} from '../patchers/commonContextSlotPatcher';
import {
  tryPatchInstallmentOrdinalTurn,
  tryPatchSingleAmountTurn,
  tryPatchSingleDateTurn,
} from '../patchers/amountAndInstallmentOrdinalPatcher';
import { extractUnknownFieldsFromText } from './financialUnknownFieldExtractor';

export { extractUnknownFieldsFromText };

/** Aplica o fallback determinístico em etapas ordenadas para completar slots financeiros pendentes. */
export const trySlotFillingFallback = (
  msg: string,
  activeDraft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const text = msg.toLowerCase().trim();
  const draft: ParsedFinancialIntent = JSON.parse(JSON.stringify(activeDraft));

  return (
    tryPatchUnknownFinancialAnswer(text, draft, todayStr) ??
    tryPatchMultiFieldTurn(msg, text, draft, todayStr) ??
    tryPatchLoanCreditorSlots(text, activeDraft, draft, todayStr) ??
    tryPatchExpensePurposeAndCategoryTurn(text, activeDraft, draft, todayStr) ??
    tryPatchInstallmentSlots(text, draft, todayStr) ??
    tryPatchPaymentOrCategoryFollowUpTurn(text, draft, todayStr) ??
    tryPatchInstallmentOrdinalTurn(text, draft, todayStr) ??
    tryPatchDueDateSlots(text, draft, todayStr) ??
    tryPatchSingleDateTurn(text, draft, todayStr) ??
    tryPatchSingleAmountTurn(text, draft, todayStr)
  );
};
