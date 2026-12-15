import type { ParsedFinancialIntent } from '../extraction/financialTypes';
import { validateParsedIntent } from '../extraction/financialIntentValidator';
import { inferBusinessPurpose } from '../extraction/financialPurposeReply';
import { parsePtBrNumber } from '../classification/financialTextParser';
import { detectFinancialPaymentMethod } from '../classification/financialPaymentMethodDetector';

const BUSINESS_EQUIPMENT_REGEX =
  /\b(televisão|televisao|tv|geladeira|refrigerador|freezer|micro-ondas|microondas|ar-condicionado|ar\s+condicionado|computador|notebook|laptop|celular|smartphone|impressora|móveis|moveis|móvel|movel|eletrodoméstico|eletrodomesticos|eletrônico|eletronicos|equipamento|equipamentos|utensílio|utensilios|fogão|fogao|filtro)\b/i;

const DESCRIPTION_KEYWORD_REGEX =
  /\b(?:conta|compra|venda|recebimento|pagamento|aluguel|energia|luz|internet|água|agua|combustível|combustivel|gasolina|frete|salário|salario|manutenção|manutencao)\b/i;

const resolveExpenseCategoryName = (description: string, isPersonal: boolean): string => {
  if (isPersonal) return 'Pró-labore';
  return BUSINESS_EQUIPMENT_REGEX.test(description) ? 'Equipamentos da Empresa' : 'Contas de Consumo';
};

/** Acumula descrição, valor, pagamento e finalidade em uma mesma resposta multi-campo. */
export const tryPatchMultiFieldTurn = (
  msg: string,
  text: string,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  let commonFieldsPatched = 0;

  if (!draft.description && DESCRIPTION_KEYWORD_REGEX.test(text)) {
    draft.description = msg.trim();
    commonFieldsPatched += 1;
  }

  if (!draft.amount && !draft.totalAmount) {
    const explicitAmountMatch = text.match(
      /(?:r\$\s*|\b(?:valor|total|foi|paguei|recebi)\s*(?:foi|de|era|\u00e9|e)?\s*)(\d+(?:\.\d{3})*(?:,\d{1,2})?)/i
    );
    if (explicitAmountMatch) {
      const parsedAmount = parsePtBrNumber(explicitAmountMatch[1], /\b(?:mil|k)\b/i.test(text));
      if (parsedAmount > 0) {
        draft.amount = parsedAmount;
        draft.isEstimated = false;
        draft.missingFields = (draft.missingFields || []).filter(
          (field) => field !== 'amount' && field !== 'totalAmount'
        );
        commonFieldsPatched += 1;
      }
    }
  }

  const paymentMethod = detectFinancialPaymentMethod(text);
  if (paymentMethod) {
    draft.paymentMethod = paymentMethod;
    draft.missingFields = (draft.missingFields || []).filter((field) => field !== 'paymentMethod');
    commonFieldsPatched += 1;
  }

  if (
    draft.type === 'expense' &&
    (!draft.businessPurpose ||
      draft.businessPurpose === 'UNKNOWN' ||
      draft.missingFields?.includes('businessPurpose'))
  ) {
    const purposeReply = inferBusinessPurpose(text);
    if (purposeReply === 'BUSINESS' || purposeReply === 'PERSONAL') {
      draft.businessPurpose = purposeReply;
      draft.categoryName = resolveExpenseCategoryName(
        (draft.description || '').toLowerCase(),
        purposeReply === 'PERSONAL'
      );
      draft.missingFields = (draft.missingFields || []).filter(
        (field) => field !== 'businessPurpose'
      );
      commonFieldsPatched += 1;
    }
  }

  const hasInstallmentOrDateOrOrdinal =
    /(primeir|segund|terceir|quart|últim|ultim|\b1º|\b2º|\b3º|\b4º)/i.test(text) ||
    /\b(?:dia|vence|vencimento|para o dia)\b/i.test(text);

  if (commonFieldsPatched >= 2 || (commonFieldsPatched >= 1 && !hasInstallmentOrDateOrOrdinal)) {
    draft.questionToUser = null;
    return validateParsedIntent(draft, todayStr);
  }
  return null;
};

/** Preenche finalidade empresarial/pessoal ou palavra-chave inicial de categoria. */
export const tryPatchExpensePurposeAndCategoryTurn = (
  text: string,
  activeDraft: ParsedFinancialIntent,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const isPurposeMissing =
    activeDraft.missingFields?.includes('businessPurpose') ||
    (activeDraft.questionToUser &&
      /loja ou é uma (?:compra|conta) pessoal/.test(activeDraft.questionToUser)) ||
    activeDraft.businessPurpose === 'UNKNOWN' ||
    /loja|empresa|comércio|comercio|escritório|escritorio|pessoal|casa/i.test(text);

  if (isPurposeMissing) {
    const purposeReply = inferBusinessPurpose(text);
    if (purposeReply === 'BUSINESS' || purposeReply === 'PERSONAL') {
      draft.businessPurpose = purposeReply;
      if (purposeReply === 'PERSONAL') {
        draft.categoryName = 'Pró-labore';
      } else if (
        !draft.categoryName ||
        draft.categoryName === 'UNKNOWN' ||
        draft.categoryName === 'Despesa não classificada' ||
        draft.categoryName === 'Pró-labore'
      ) {
        draft.categoryName = resolveExpenseCategoryName((draft.description || '').toLowerCase(), false);
      }
      draft.missingFields = (draft.missingFields || []).filter((f) => f !== 'businessPurpose');
      (draft as any).questions = ((draft as any).questions || []).filter(
        (q: string) => !/loja|pessoal|casa|businessPurpose/i.test(q)
      );
      draft.questionToUser = null;
      return validateParsedIntent(draft, todayStr);
    }
  }

  const isCategoryFilling =
    text.includes('compra de estoque') ||
    text.includes('estoque') ||
    text.includes('mercadoria') ||
    text.includes('matéria prima') ||
    text.includes('materia prima') ||
    text.includes('categoria') ||
    text.includes('combustível') ||
    text.includes('combustivel') ||
    text.includes('alimentação') ||
    text.includes('alimentacao') ||
    text.includes('aluguel') ||
    text.includes('frete') ||
    text.includes('manutenção') ||
    text.includes('manutencao') ||
    text.includes('despesa operacional') ||
    (text.startsWith('é ') &&
      !text.includes('pix') &&
      !text.includes('dia') &&
      !text.includes('boleto') &&
      !text.includes('dinheiro') &&
      !text.includes('cartão') &&
      !text.includes('cartao'));

  if (isCategoryFilling && !text.includes('para o dia') && !text.includes('vencimento')) {
    let catName = '';
    if (text.includes('compra de estoque') || text.includes('estoque')) catName = 'Compra de estoque';
    else if (text.includes('combustível') || text.includes('combustivel')) catName = 'Combustível';
    else if (text.includes('alimentação') || text.includes('alimentacao')) catName = 'Alimentação';
    else if (text.includes('aluguel')) catName = 'Aluguel';
    else if (text.includes('frete')) catName = 'Frete';
    else if (text.includes('manutenção') || text.includes('manutencao')) catName = 'Manutenção';
    else {
      const match = text.match(
        /(?:(?:troca|muda|altera)\s+a\s+categoria\s+para\s+|categoria\s+para\s+|categoria\s+é\s+|categoria\s+|é\s+compra[,\s]+é\s+|é\s+compra[,\s]+|é\s+)([a-zA-ZáàâãéèêíïóôõöúçñA-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇÑ\s]+)/i
      );
      if (match) {
        catName = match[1].trim();
        if (catName.toLowerCase().startsWith('para ')) catName = catName.slice(5).trim();
        catName = catName.charAt(0).toUpperCase() + catName.slice(1);
      }
    }

    if (catName) {
      draft.categoryName = catName;
      draft.missingFields = (draft.missingFields || []).filter((f) => f !== 'category');
      if (draft.installmentList?.some((i) => !i.dueDate)) {
        draft.missingFields = ['installmentDueDates'];
        draft.isReadyForConfirmation = false;
        draft.questionToUser =
          'Qual é o vencimento do primeiro boleto? Os demais vencem mensalmente na mesma data?';
      }
      return validateParsedIntent(draft, todayStr);
    }
  }

  return null;
};

/** Preenche forma de pagamento/recebimento ou troca explícita de categoria após parcelas. */
export const tryPatchPaymentOrCategoryFollowUpTurn = (
  text: string,
  draft: ParsedFinancialIntent,
  todayStr: string
): ParsedFinancialIntent | null => {
  const isPaymentMention =
    text.includes('forma de pagamento') ||
    text.includes('forma de recebimento') ||
    text.includes('pagamento') ||
    text.includes('recebimento') ||
    text.includes('débito') ||
    text.includes('debito') ||
    text.includes('crédito') ||
    text.includes('credito') ||
    text.includes('pix') ||
    text.includes('boleto') ||
    text.includes('cartão') ||
    text.includes('cartao') ||
    text.includes('dinheiro') ||
    text.includes('transferência') ||
    text.includes('transferencia');

  const isMissingPaymentMethod =
    !draft.paymentMethod ||
    draft.paymentMethod === 'UNKNOWN' ||
    draft.missingFields?.includes('paymentMethod');

  if ((isPaymentMention || isMissingPaymentMethod) && !text.includes('boletos') && !text.includes('parcelas')) {
    const capturedMethod = detectFinancialPaymentMethod(text);
    if (capturedMethod) {
      draft.paymentMethod = capturedMethod;
      draft.missingFields = (draft.missingFields || []).filter((f) => f !== 'paymentMethod');
      (draft as any).questions = ((draft as any).questions || []).filter(
        (q: string) => !/pagamento|recebimento|forma|paymentMethod/i.test(q)
      );
      draft.questionToUser = null;
      if (!text.includes('dia') && !text.includes('categoria') && !text.includes('mil') && !text.includes('k')) {
        return validateParsedIntent(draft, todayStr);
      }
    }
  }

  const isCategoryChange =
    text.includes('categoria') ||
    text.includes('móveis para revenda') ||
    text.includes('moveis para revenda') ||
    text.includes('fornecedores') ||
    text.includes('estoque');
  if (isCategoryChange) {
    if (text.includes('móveis para revenda') || text.includes('moveis para revenda')) {
      draft.categoryName = 'Móveis para revenda';
    } else if (text.includes('fornecedores')) {
      draft.categoryName = 'Fornecedores';
    } else if (text.includes('estoque')) {
      draft.categoryName = 'Compra de estoque';
    }

    if (!text.includes('dia')) {
      return validateParsedIntent(draft, todayStr);
    }
  }

  return null;
};
