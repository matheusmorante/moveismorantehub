import type { ParsedFinancialIntent } from '../../extraction/financialTypes';
import { parsePtBrWrittenNumbers } from '../wordToNumberPtBr';

export const parsePtBrNumber = (valStr: string, hasMilKeyword?: boolean): number => {
  let cleaned = valStr.trim();
  if (/\d+\.\d{3}/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else {
    cleaned = cleaned.replace(',', '.');
  }
  let num = parseFloat(cleaned);
  if (hasMilKeyword && num < 100) {
    num *= 1000;
  }
  return num;
};

/** Extrai valor monetário de padrões pt-BR (R$, mil/k, correção inline, extenso e centavos). */
export function extractFinancialAmount(
  text: string,
  activeDraft?: ParsedFinancialIntent | null
): number | null {
  const amountPattern = `(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)`;
  const totalMatch =
    text.match(new RegExp(`(?:r\\$\\s*)(${amountPattern})(?:\\s*mil|\\s*k)?`, 'i')) ||
    text.match(
      new RegExp(
        `(?:compra|lote|total|valor|paguei|gastei|recebi|entrou|vendi|sinal).*?\\b(${amountPattern})\\s*(?:mil|k)?`,
        'i'
      )
    ) ||
    text.match(new RegExp(`(${amountPattern})\\s*(?:reais|r\\$|\\s*mil|\\s*k)`, 'i')) ||
    text.match(new RegExp(`(${amountPattern})`, 'i'));

  let totalAmount = totalMatch
    ? parsePtBrNumber(totalMatch[1], text.includes('mil') || text.includes('k'))
    : activeDraft?.amount || activeDraft?.totalAmount || null;

  const inlineCorrectionMatch = text.match(
    /(?:não|nao|na\s+verdade|corrigindo|falei\s+errado|quis\s+dizer|ou\s+melhor|foi)\s+(?:r\$\s*)?(\d+(?:[.,]\d+)?)/i
  );
  if (inlineCorrectionMatch) {
    totalAmount = parsePtBrNumber(inlineCorrectionMatch[1]);
  }

  if (!totalAmount) {
    totalAmount = parsePtBrWrittenNumbers(text);
  }

  const centavosMatch =
    text.match(/(?:(\d+)\s*(?:reais|real)?)?\s*(?:e\s*)?(\d+)\s*centavos/i) ||
    text.match(/(\d+)\s+e\s+(\d{1,2})\b/i);
  if (centavosMatch) {
    const centavosPart = parseInt(centavosMatch[2], 10);
    const reaisPart = centavosMatch[1]
      ? parseInt(centavosMatch[1], 10)
      : totalAmount && totalAmount !== centavosPart
        ? Math.floor(totalAmount)
        : 0;
    totalAmount = reaisPart + centavosPart / 100;
  }

  return totalAmount;
}

/** Detecta solicitação composta com duas movimentações na mesma frase e monta os rascunhos em lote. */
export function extractBatchTransactionIntent(
  text: string,
  movementType: 'income' | 'expense'
): ParsedFinancialIntent | null {
  const multiMatch = text.match(
    /(?:paguei|gastei|comprei|recebi)\s+(\d+)\s+de\s+([a-záàâãéèêíïóôõöúçñ]+)\s+e\s+(\d+)\s+de\s+([a-záàâãéèêíïóôõöúçñ]+)/i
  );
  if (!multiMatch) return null;

  const val1 = parsePtBrNumber(multiMatch[1]);
  const cat1 = multiMatch[2];
  const val2 = parsePtBrNumber(multiMatch[3]);
  const cat2 = multiMatch[4];

  return {
    intentType: 'SINGLE_TRANSACTION',
    type: movementType,
    amount: val1,
    categoryName: cat1,
    batchDraftsList: [
      {
        type: movementType,
        amount: val1,
        description: cat1,
        categoryName: cat1,
        missingFields: [],
        isReadyForConfirmation: false,
      },
      {
        type: movementType,
        amount: val2,
        description: cat2,
        categoryName: cat2,
        missingFields: [],
        isReadyForConfirmation: false,
      },
    ],
    missingFields: [],
    confidence: 0.9,
    isReadyForConfirmation: false,
    questionToUser: `Identifiquei 2 movimentações independentes no seu pedido: 1) ${cat1} (R$ ${val1}), 2) ${cat2} (R$ ${val2}). Deseja confirmar os rascunhos em lote?`,
  };
}
