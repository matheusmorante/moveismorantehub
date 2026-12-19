import { supabase } from './supabaseClient';
import {
  FinancialCategory,
  FinancialTransaction,
  findMatchingPayableAccount,
  fetchPayableAccounts,
} from './mobileFinanceService';
import {
  extractMultipleFinancialFacts,
  processFinancialInput,
  validateParsedIntent,
} from './financial/extraction/financialIntentValidator';
import {
  trySlotFillingFallback,
  extractUnknownFieldsFromText,
} from './financial/extraction/financialSlotFilling';
import { parsePtBrWrittenNumbers } from './financial/classification/wordToNumberPtBr';
import { fallbackHeuristicParser } from './financial/classification/financialTextParser';
import { buildFinancialIntentSystemPrompt } from './financial/extraction/financialIntentPrompt';
export {
  extractLocalSemanticDelta,
  hasSignificantSemanticChange,
  type LocalSemanticDelta,
} from './financial/extraction/localSemanticDelta';

import {
  IntentType,
  InstallmentItemDraft,
  ParsedFinancialIntent,
  ChatMessage,
} from './financial/extraction/financialTypes';

export {
  validateParsedIntent,
  extractMultipleFinancialFacts,
  processFinancialInput,
} from './financial/extraction/financialIntentValidator';
export {
  trySlotFillingFallback,
  extractUnknownFieldsFromText,
} from './financial/extraction/financialSlotFilling';
export { parsePtBrNumber, fallbackHeuristicParser } from './financial/classification/financialTextParser';
export {
  classifyMultiTurnIntent,
  applyTurnPatch,
  applyTurnPatchWithDraftList,
} from './financial/extraction/multiTurnIntentClassifier';
export { buildGroupedQuestion } from './financial/extraction/financialIntentValidator';
export {
  AUTO_SEND_SILENCE_MS,
  MAX_VOICE_INACTIVITY_MS,
  PRE_ANALYSIS_DEBOUNCE_MS,
} from './financial/extraction/voiceConfig';
export type { UtteranceStatus, TurnIntent, UtteranceSegment } from './financial/extraction/voiceConfig';

export type { IntentType, InstallmentItemDraft, ParsedFinancialIntent, ChatMessage };
export type FinancialInstallment = InstallmentItemDraft;
export type { FinancialCategory } from './financial/crud/mobileFinanceTypes';

import { MobileAgentClient } from './aiAgent/mobileAgentClient';

export const parseFinancialIntentWithOpenAI = async (
  userMessage: string,
  history: ChatMessage[] = [],
  categories: FinancialCategory[] = [],
  activeDraft?: ParsedFinancialIntent | null,
  abortSignal?: AbortSignal
): Promise<ParsedFinancialIntent> => {
  const todayStr = new Date().toISOString().split('T')[0];

  // 1. Tentar slot-filling incremental via fallback determinístico
  if (activeDraft) {
    const patched = trySlotFillingFallback(userMessage, activeDraft, todayStr);
    if (patched) {
      if (patched.supplier && !patched.matchedAccount && patched.intentType === 'QUERY_OR_UPDATE') {
        const matched = await fetchPayableAccounts({
          mode: 'draft',
          query: userMessage,
          supplier: patched.supplier,
        });

        if (matched.length === 1) {
          patched.matchedAccount = matched[0];
          patched.supplier = matched[0].counterparty || matched[0].description;
          patched.amount = matched[0].amount;
          patched.dueDate = matched[0].due_date;
          patched.isReadyForConfirmation = true;
          patched.questionToUser = `Acho que encontrei a movimentação de ${matched[0].counterparty || matched[0].description} no valor de R$ ${matched[0].amount.toFixed(2)} (vencimento em ${matched[0].due_date}).`;
        } else if (matched.length > 1) {
          patched.candidateAccounts = matched;
          patched.questionToUser = `Encontrei ${matched.length} contas de ${patched.supplier || 'fornecedor'} no ERP. Qual delas você gostaria de verificar?`;
        } else {
          patched.questionToUser = `Nenhuma movimentação pendente de ${patched.supplier || 'fornecedor'} foi encontrada no ERP.`;
        }
      }
      return patched;
    }
  }

  // Para múltiplos fatos conhecidos, a extração local é a fonte de verdade.
  // Assim o lote não colapsa se a IA estiver indisponível ou responder parcialmente.
  const deterministicFacts = extractMultipleFinancialFacts(userMessage, todayStr);
  if (deterministicFacts.length >= 2) {
    const deterministic = processFinancialInput(userMessage, todayStr).draft;
    if (deterministic?.batchDraftsList?.length)
      return validateParsedIntent(deterministic, todayStr);
  }

  // 2. Tentar verificar se é uma consulta ou alteração de conta existente
  const lowerMsg = userMessage.toLowerCase();
  const normalizedMsg = lowerMsg
    .replace(/[áàâã]/g, 'a')
    .replace(/[éèê]/g, 'e')
    .replace(/[íï]/g, 'i')
    .replace(/[óôõö]/g, 'o')
    .replace(/[úü]/g, 'u');
  const hasEditOrQuery =
    lowerMsg.includes('editar') ||
    lowerMsg.includes('alterar') ||
    lowerMsg.includes('mudar') ||
    lowerMsg.includes('corrigir') ||
    lowerMsg.includes('trocar') ||
    lowerMsg.includes('cancelar') ||
    lowerMsg.includes('consulta') ||
    lowerMsg.includes('procura') ||
    lowerMsg.includes('vê pra mim') ||
    lowerMsg.includes('ve pra mim') ||
    /\bve\b/i.test(normalizedMsg) ||
    lowerMsg.includes('tem uma') ||
    lowerMsg.includes('não lembro') ||
    lowerMsg.includes('nao lembro') ||
    lowerMsg.includes('não sei') ||
    lowerMsg.includes('nao sei') ||
    lowerMsg.includes('sabe') ||
    lowerMsg.includes('qual foi') ||
    lowerMsg.includes('quanto foi');

  const isCreateAction =
    !hasEditOrQuery &&
    (lowerMsg.includes('comprei') ||
      (lowerMsg.includes('fiz uma compra') && !lowerMsg.includes('editar')) ||
      lowerMsg.includes('lançar') ||
      lowerMsg.includes('lancar') ||
      lowerMsg.includes('registrar') ||
      lowerMsg.includes('cadastrar'));

  const isQueryOrUpdate = !isCreateAction && hasEditOrQuery;
  const isPaymentExecution =
    (lowerMsg.includes('paguei') || lowerMsg.includes('quitei')) &&
    !lowerMsg.includes('como paguei') &&
    !lowerMsg.includes('quanto paguei') &&
    !lowerMsg.includes('não lembro') &&
    !lowerMsg.includes('nao lembro') &&
    !lowerMsg.includes('editar') &&
    !lowerMsg.includes('corrigir');

  if (isQueryOrUpdate && !isPaymentExecution && !activeDraft) {
    const unknownFields = extractUnknownFieldsFromText(userMessage, activeDraft);

    let supplierName: string | null = null;
    if (lowerMsg.includes('bechara')) supplierName = 'Bechara';
    else if (lowerMsg.includes('kappesberg')) supplierName = 'Kappesberg';
    else if (lowerMsg.includes('copel')) supplierName = 'Copel';
    else if (lowerMsg.includes('sanepar')) supplierName = 'Sanepar';
    else {
      const match = lowerMsg.match(
        /(?:da|do|de|fornecedor|fábrica|fabrica)\s+([a-zA-ZáàâãéèêíïóôõöúçñA-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇÑ]+)/i
      );
      if (match && !['uma', 'um', 'compra', 'mercadoria'].includes(match[1].toLowerCase())) {
        supplierName = match[1].charAt(0).toUpperCase() + match[1].slice(1);
      }
    }

    const matchedPayables = await fetchPayableAccounts({
      mode: 'lookup',
      query: userMessage,
      supplier: supplierName,
    });

    if (matchedPayables.length === 1) {
      const single = matchedPayables[0];
      return validateParsedIntent(
        {
          intentType: 'QUERY_OR_UPDATE',
          matchedAccount: single,
          supplier: single.counterparty || single.description || supplierName,
          amount: single.amount,
          dueDate: single.due_date,
          unknownByUser: unknownFields,
          missingFields: [],
          confidence: 0.95,
          isReadyForConfirmation: true,
          questionToUser: `Encontrei esta compra de ${single.counterparty || single.description} no valor de R$ ${single.amount.toFixed(2)} (vencimento em ${single.due_date}). É essa que você quer editar?`,
        },
        todayStr
      );
    } else if (matchedPayables.length > 1) {
      return validateParsedIntent(
        {
          intentType: 'QUERY_OR_UPDATE',
          supplier: supplierName || 'fornecedor',
          candidateAccounts: matchedPayables,
          unknownByUser: unknownFields,
          missingFields: [],
          confidence: 0.85,
          isReadyForConfirmation: false,
          questionToUser: `Encontrei ${matchedPayables.length} compras de ${supplierName || 'fornecedor'} no ERP. Qual delas você gostaria de verificar?`,
        },
        todayStr
      );
    } else {
      return validateParsedIntent(
        {
          intentType: 'QUERY_OR_UPDATE',
          supplier: supplierName || 'fornecedor',
          unknownByUser: unknownFields,
          missingFields: [],
          confidence: 0.8,
          isReadyForConfirmation: false,
          questionToUser: `Nenhuma compra de ${supplierName || 'fornecedor'} foi encontrada no ERP com os dados disponíveis.`,
        },
        todayStr
      );
    }
  }

  // 3. Tentar verificar se é um pagamento de conta a pagar pendente já existente
  const paymentWords = ['paguei', 'baixa', 'quitei'];
  if (paymentWords.some((word) => userMessage.toLowerCase().includes(word))) {
    const matchedPayable = await findMatchingPayableAccount(null, userMessage);
    if (matchedPayable) {
      return validateParsedIntent(
        {
          intentType: 'MATCH_EXISTING',
          type: 'expense',
          amount: matchedPayable.amount,
          description: matchedPayable.description,
          categoryName: matchedPayable.category_name || 'Despesa',
          categoryId: matchedPayable.category_id,
          supplier: matchedPayable.counterparty || matchedPayable.description,
          dueDate: matchedPayable.due_date || matchedPayable.date,
          matchedAccount: matchedPayable,
          missingFields: [],
          confidence: 0.95,
          isReadyForConfirmation: true,
        },
        todayStr
      );
    }
  }

  const systemPrompt = buildFinancialIntentSystemPrompt({
    todayStr,
    userMessage,
    history,
    activeDraft,
  });

  try {
    const resJson = await MobileAgentClient.generateContent({
      contents: [{ parts: [{ text: systemPrompt }] }],
      temperature: 0.1,
    }, abortSignal);
    const rawText = resJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (rawText) {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as ParsedFinancialIntent;
        return validateParsedIntent(parsed, todayStr);
      }
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw err;
    }
    console.warn(
      'Erro ao chamar OpenAI no assistente financeiro; fallback determinístico acionado:',
      err
    );
  }

  const rawHeuristic = fallbackHeuristicParser(userMessage, categories, todayStr, activeDraft);
  return validateParsedIntent(rawHeuristic, todayStr);
};

// Alias para imports legados; o parser atual envia as solicitações ao GPT-6 Luna.
export const parseFinancialIntentWithGemini = parseFinancialIntentWithOpenAI;

export const parseIncrementalDraftDelta = async (
  deltaText: string,
  currentDraft: ParsedFinancialIntent | null,
  categories: FinancialCategory[],
  abortSignal?: AbortSignal
): Promise<ParsedFinancialIntent> => {
  const todayStr = new Date().toISOString().split('T')[0];
  if (currentDraft) {
    const patched = trySlotFillingFallback(deltaText, currentDraft, todayStr);
    if (patched) return patched;
  }
  return parseFinancialIntentWithOpenAI(deltaText, [], categories, currentDraft, abortSignal);
};

export const consolidateFinalFinancialIntent = async (
  fullSessionText: string,
  activeDraft: ParsedFinancialIntent | null,
  categories: FinancialCategory[],
  abortSignal?: AbortSignal
): Promise<ParsedFinancialIntent> => {
  const todayStr = new Date().toISOString().split('T')[0];
  if (activeDraft) {
    const patched = trySlotFillingFallback(fullSessionText, activeDraft, todayStr);
    if (patched) return patched;
  }
  return parseFinancialIntentWithOpenAI(fullSessionText, [], categories, activeDraft, abortSignal);
};
