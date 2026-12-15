import type { ParsedFinancialIntent } from '../extraction/financialTypes';
import { extractUnknownFieldsFromText } from '../extraction/financialUnknownFieldExtractor';
import { classifyFinancialMovement } from './financialMovementClassification';
import {
  extractBatchTransactionIntent,
  extractFinancialAmount,
  parsePtBrNumber,
} from './parser/financialAmountAndBatchExtractor';
import {
  buildInstallmentDescription,
  detectFutureCommitmentQuestion,
  isQueryOrUpdateText,
  resolveEventDateStr,
} from './parser/financialIntentAndScheduleClassifier';
import {
  detectFinancialMovementAndLoan,
  extractLoanCreditor,
  extractPaymentMethod,
  extractSupplierName,
  resolveCounterpartyName,
} from './parser/financialPartyAndIntentClassifier';

export interface FinancialCategoryType {
  id?: string;
  name: string;
  type: 'income' | 'expense';
}

export { parsePtBrNumber };

export const fallbackHeuristicParser = (
  msg: string,
  _categories: FinancialCategoryType[] = [],
  todayStr: string = new Date().toISOString().split('T')[0],
  activeDraft?: ParsedFinancialIntent | null
): ParsedFinancialIntent => {
  const text = msg.toLowerCase().trim();
  const { isLoan, isIncome, movementType } = detectFinancialMovementAndLoan(text);
  const { creditor, creditorType } = extractLoanCreditor(text, isLoan, activeDraft);
  const supplier = extractSupplierName(text, activeDraft);

  if (isQueryOrUpdateText(text) && !activeDraft) {
    const unknownFields = extractUnknownFieldsFromText(text, activeDraft);
    return {
      intentType: 'QUERY_OR_UPDATE',
      type: movementType,
      supplier,
      counterparty: supplier,
      unknownByUser: unknownFields,
      missingFields: [],
      confidence: 0.8,
      isReadyForConfirmation: false,
      questionToUser: `Nenhuma compra de ${supplier || 'fornecedor'} foi encontrada no ERP com os dados disponíveis.`,
    };
  }

  const futureQuestion = detectFutureCommitmentQuestion(text);
  if (futureQuestion) {
    return {
      intentType: 'SINGLE_TRANSACTION',
      type: movementType,
      amount: null,
      missingFields: ['amount'],
      confidence: 0.85,
      isReadyForConfirmation: false,
      questionToUser: futureQuestion,
    };
  }

  const totalAmount = extractFinancialAmount(text, activeDraft);
  const paymentMethod = extractPaymentMethod(text, activeDraft);
  const batchIntent = extractBatchTransactionIntent(text, movementType);
  if (batchIntent) return batchIntent;

  const customDescription = buildInstallmentDescription(text, isIncome, supplier, activeDraft);
  const dateStr = resolveEventDateStr(text, todayStr);
  const {
    businessPurpose,
    categoryName: catName,
    isAmbiguous,
  } = classifyFinancialMovement(text, movementType, activeDraft);
  const isEstimated = /uns\b|acho que|aproximadamente|cerca de|em torno de/i.test(text);
  const counterpartyName = resolveCounterpartyName(text, supplier, activeDraft);

  const missingFields: string[] = [];
  let isReadyForConfirmation = true;
  let questionToUser: string | null = null;

  if (businessPurpose === 'UNKNOWN' && isAmbiguous) {
    missingFields.push('businessPurpose');
    isReadyForConfirmation = false;
    questionToUser = 'Essa conta de luz é da loja ou é uma conta pessoal?';
  } else if (paymentMethod === 'UNKNOWN') {
    missingFields.push('paymentMethod');
    isReadyForConfirmation = false;
    questionToUser = 'Foi no cartão de débito ou de crédito?';
  } else if (isEstimated && totalAmount) {
    isReadyForConfirmation = false;
    const formatted = totalAmount.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    questionToUser = `Você quer registrar R$ ${formatted} como estimativa ou prefere verificar o valor exato no comprovante?`;
  } else if (!paymentMethod && !isIncome) {
    missingFields.push('paymentMethod');
    isReadyForConfirmation = false;
    questionToUser = 'Qual foi a forma de pagamento?';
  } else if (!paymentMethod && isIncome && !isLoan) {
    missingFields.push('paymentMethod');
    isReadyForConfirmation = false;
    questionToUser = 'Qual foi a forma de recebimento?';
  } else if (!totalAmount) {
    missingFields.push('amount');
    isReadyForConfirmation = false;
    questionToUser = 'Qual foi o valor dessa movimentação?';
  }

  return {
    intentType: 'SINGLE_TRANSACTION',
    type: movementType,
    amount: totalAmount,
    description: customDescription || text,
    categoryName: isLoan ? 'Outras receitas' : catName,
    date: dateStr,
    paymentMethod,
    businessPurpose,
    supplier,
    counterparty: counterpartyName,
    isLoan,
    creditor,
    creditorType,
    isEstimated,
    missingFields,
    questionToUser,
    confidence: 0.9,
    isReadyForConfirmation,
  };
};
