import type { ParsedFinancialIntent } from '../extraction/financialTypes';
import { validateParsedIntent } from '../extraction/financialIntentValidator';
import { parsePtBrNumber } from '../classification/financialTextParser';
import { parsePtBrWrittenNumbers } from '../classification/wordToNumberPtBr';

const MONTH_NAME_MAP: Record<string, number> = {
  janeiro: 0,
  fevereiro: 1,
  marco: 2,
  março: 2,
  abril: 3,
  maio: 4,
  junho: 5,
  julho: 6,
  agosto: 7,
  setembro: 8,
  outubro: 9,
  novembro: 10,
  dezembro: 11,
};

const SINGLE_DATE_MONTH_TOKENS = [
  'dia',
  'outubro',
  'setembro',
  'novembro',
  'dezembro',
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
];

const resolveOrdinalIndex = (ordinalRaw: string, totalCount: number): number => {
  const ordinal = ordinalRaw.toLowerCase();
  if (ordinal.includes('primeir') || ordinal === '1' || ordinal === '1º') return 0;
  if (ordinal.includes('segund') || ordinal === '2' || ordinal === '2º') return 1;
  if (ordinal.includes('terceir') || ordinal === '3' || ordinal === '3º') return 2;
  if (ordinal.includes('quart') || ordinal === '4' || ordinal === '4º') return 3;
  if (ordinal.includes('últim') || ordinal.includes('ultim')) return totalCount - 1;
  return -1;
};

const applyPatchedSingleAmount = (
  draft: ParsedFinancialIntent,
  patchVal: number,
  todayStr: string
): ParsedFinancialIntent => {
  draft.amount = patchVal;
  draft.isEstimated = false;
  draft.missingFields = (draft.missingFields || []).filter((f) => f !== 'amount');
  if (!draft.paymentMethod || draft.paymentMethod === 'UNKNOWN') {
    draft.missingFields.push('paymentMethod');
    draft.isReadyForConfirmation = false;
    draft.questionToUser = 'Qual foi a forma de pagamento?';
  } else {
    draft.isReadyForConfirmation = true;
    draft.questionToUser = null;
  }
  return validateParsedIntent(draft, todayStr);
};

/** Ajusta data ou valor de uma parcela específica indicada por ordinal. */
export const tryPatchInstallmentOrdinalTurn = (
  text: string,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const hasOrdinal =
    /(primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|últim[oa]|ultim[oa]|\b1º|\b2º|\b3º|\b4º|\b1ª|\b2ª|\b3ª|\b4ª)/i.test(
      text
    );
  const isGlobalAll =
    text.includes('todos') || text.includes('tudo') || text.includes('cada') || text.includes('todas');

  if (!hasOrdinal || isGlobalAll || !draft.installmentList?.length) return null;

  const specificPatchMatch = text.match(
    /(primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|últim[oa]|ultim[oa]|\b1º|\b2º|\b3º|\b4º|\b1|\b2|\b3|\b4)\s*(?:boleto|parcela)?\s*(?:é|vence|ficou)?\s*(?:para\s*o\s*dia|dia)\s*(\d{1,2})(?:\s*de\s*([a-z]+))?/i
  );
  if (specificPatchMatch) {
    const targetIdx = resolveOrdinalIndex(specificPatchMatch[1], draft.installmentList.length);
    const day = parseInt(specificPatchMatch[2], 10);
    const monthName = specificPatchMatch[3];

    if (targetIdx >= 0 && targetIdx < draft.installmentList.length && day >= 1 && day <= 31) {
      const today = new Date(todayStr || Date.now());
      let targetYear = today.getFullYear();
      let targetMonth = today.getMonth();

      if (monthName && MONTH_NAME_MAP[monthName] !== undefined) {
        targetMonth = MONTH_NAME_MAP[monthName];
        if (targetMonth < today.getMonth()) targetYear += 1;
      } else if (draft.installmentList[targetIdx].dueDate) {
        const parts = draft.installmentList[targetIdx].dueDate!.split('-');
        targetYear = parseInt(parts[0], 10);
        targetMonth = parseInt(parts[1], 10) - 1;
      }

      const formattedMonth = String(targetMonth + 1).padStart(2, '0');
      const formattedDay = String(day).padStart(2, '0');
      draft.installmentList[targetIdx].dueDate = `${targetYear}-${formattedMonth}-${formattedDay}`;
      return validateParsedIntent(draft, todayStr);
    }
  }

  const ordinalValueMatch = text.match(
    /(primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|últim[oa]|ultim[oa]|\b1º|\b2º|\b3º|\b4º)\s*(?:boleto|parcela)?\s*(?:é|ficou|de)?\s*(?:r\$\s*)?(\d+(?:\.\d{3})?)(?:\s*mil|\s*k)?/i
  );
  if (ordinalValueMatch) {
    const targetIdx = resolveOrdinalIndex(ordinalValueMatch[1], draft.installmentList.length);
    const val = parsePtBrNumber(ordinalValueMatch[2], text.includes('mil') || text.includes('k'));
    if (targetIdx >= 0 && targetIdx < draft.installmentList.length && val > 0) {
      draft.installmentList[targetIdx].amount = val;
      draft.totalAmount = draft.installmentList.reduce((acc, curr) => acc + curr.amount, 0);
      draft.amount = draft.totalAmount;
      return validateParsedIntent(draft, todayStr);
    }
  }

  return null;
};

/** Ajusta data única quando o usuário informa dia e/ou mês isolado. */
export const tryPatchSingleDateTurn = (
  text: string,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const datePatchMatch = text.match(/(?:dia|no dia|para o dia)?\s*(\d{1,2})(?:\s*de\s*([a-z]+))?/i);
  if (!datePatchMatch || !SINGLE_DATE_MONTH_TOKENS.some((token) => text.includes(token))) return null;

  const day = parseInt(datePatchMatch[1], 10);
  if (day < 1 || day > 31) return null;

  const today = new Date(todayStr || Date.now());
  const y = today.getFullYear();
  let m = today.getMonth() + 1;
  if (text.includes('outubro')) m = 10;
  else if (text.includes('novembro')) m = 11;
  else if (text.includes('dezembro')) m = 12;
  else if (text.includes('setembro')) m = 9;

  const isoDate = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  draft.date = isoDate;
  draft.dueDate = isoDate;
  draft.missingFields = (draft.missingFields || []).filter((f) => f !== 'date' && f !== 'dueDate');
  return validateParsedIntent(draft, todayStr);
};

/** Ajusta o valor único da transação (reais/centavos ou numérico/extenso). */
export const tryPatchSingleAmountTurn = (
  text: string,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const shortCentsRegexMatch = text.match(
    /(?:valor|na verdade é|na verdade e|paguei|recebi|é|e|de|total|foi)?\s*(?:r\$\s*)?(\d+)\s+e\s+(\d{1,2})\b/i
  );
  if (
    shortCentsRegexMatch &&
    !text.includes('mil') &&
    !text.includes('reais') &&
    !text.includes('centavos')
  ) {
    const r = parseInt(shortCentsRegexMatch[1], 10);
    const c = parseInt(shortCentsRegexMatch[2], 10);
    if (r > 0 && c >= 0 && c <= 99) {
      return applyPatchedSingleAmount(draft, r + c / 100, todayStr);
    }
  }

  const singleNumMatch = text.match(
    /(?:valor|na verdade é|na verdade e|paguei|recebi|é|e|de|total)?\s*(?:r\$\s*)?(\d+(?:\.\d{3})?(?:,\d{1,2})?)/i
  );
  if (singleNumMatch || text.includes('mil') || text.includes('k')) {
    let patchVal: number | null = singleNumMatch
      ? parsePtBrNumber(singleNumMatch[1], text.includes('mil') || text.includes('k'))
      : null;
    if (!patchVal) patchVal = parsePtBrWrittenNumbers(text);

    if (patchVal && patchVal > 0) {
      const isAdditive = text.includes('mais') || text.includes('adiciona') || text.includes('soma');
      const baseAmount = isAdditive && draft.amount ? draft.amount : 0;
      return applyPatchedSingleAmount(draft, baseAmount + patchVal, todayStr);
    }
  }

  return null;
};
