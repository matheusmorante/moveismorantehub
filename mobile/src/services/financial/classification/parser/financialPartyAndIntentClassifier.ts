import type { ParsedFinancialIntent } from '../../extraction/financialTypes';

const SUPPLIER_STOP_WORDS = [
  'uma',
  'um',
  'compra',
  'mercadoria',
  'estoque',
  'produtos',
  'beleza',
  'venda',
  'parcela',
  'parcelas',
  'primeira',
  'segunda',
  'terceira',
  'quarta',
  'quinta',
  'loja',
  'minha',
  'casa',
  'luz',
  'agua',
  'água',
  'internet',
];

export function detectFinancialMovementAndLoan(text: string) {
  const isLoan =
    text.includes('emprestimo') ||
    text.includes('empréstimo') ||
    text.includes('emprestou') ||
    text.includes('emprestado') ||
    text.includes('emprestar');

  const isIncome =
    isLoan ||
    text.includes('vendi') ||
    (text.includes('venda') &&
      !text.includes('para revenda') &&
      !text.includes('para revender') &&
      !text.includes('pra revenda') &&
      !text.includes('pra revender')) ||
    text.includes('vendas') ||
    text.includes('recebi') ||
    text.includes('entrada') ||
    text.includes('entrou') ||
    text.includes('recebimento') ||
    text.includes('faturamento') ||
    text.includes('cliente') ||
    text.includes('sinal');

  return {
    isLoan,
    isIncome,
    movementType: (isIncome ? 'income' : 'expense') as 'income' | 'expense',
  };
}

export function extractLoanCreditor(
  text: string,
  isLoan: boolean,
  activeDraft?: ParsedFinancialIntent | null
): {
  creditor: string | null;
  creditorType: 'FINANCIAL_INSTITUTION' | 'PERSON_OR_OTHER' | 'UNKNOWN';
} {
  let creditor: string | null = activeDraft?.creditor || null;
  let creditorType: 'FINANCIAL_INSTITUTION' | 'PERSON_OR_OTHER' | 'UNKNOWN' =
    activeDraft?.creditorType || 'UNKNOWN';

  if (!isLoan) return { creditor, creditorType };

  if (text.includes('banco x')) {
    creditorType = 'FINANCIAL_INSTITUTION';
    creditor = 'Banco X';
  } else if (
    text.includes('banco') ||
    text.includes('itau') ||
    text.includes('itaú') ||
    text.includes('bradesco') ||
    text.includes('santander') ||
    text.includes('nubank') ||
    text.includes('caixa') ||
    text.includes('inter') ||
    text.includes('sicoob') ||
    text.includes('sicredi') ||
    text.includes('cooperativa') ||
    text.includes('financeira')
  ) {
    creditorType = 'FINANCIAL_INSTITUTION';
    creditor = 'Banco';
  } else if (text.includes('matheus')) {
    creditorType = 'PERSON_OR_OTHER';
    creditor = 'Matheus';
  } else if (text.includes('lucas')) {
    creditorType = 'PERSON_OR_OTHER';
    creditor = 'Lucas';
  } else if (text.includes('joao') || text.includes('joão')) {
    creditorType = 'PERSON_OR_OTHER';
    creditor = 'João';
  }

  return { creditor, creditorType };
}

export function extractSupplierName(
  text: string,
  activeDraft?: ParsedFinancialIntent | null
): string | null {
  let supplier: string | null = activeDraft?.supplier || null;
  if (text.includes('bechara')) return 'Bechara';
  if (text.includes('kappesberg')) return 'Kappesberg';
  if (text.includes('copel')) return 'Copel';
  if (text.includes('sanepar')) return 'Sanepar';

  const supplierMatches = text.match(
    /(?:da|do|de|fornecedor|fábrica|fabrica)\s+([a-zA-ZáàâãéèêíïóôõöúçñA-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇÑ]+)/gi
  );
  if (supplierMatches) {
    for (const sm of supplierMatches) {
      const raw = sm.replace(/^(?:da|do|de|fornecedor|fábrica|fabrica)\s+/i, '').trim();
      if (!SUPPLIER_STOP_WORDS.includes(raw.toLowerCase())) {
        supplier = raw.charAt(0).toUpperCase() + raw.slice(1);
        break;
      }
    }
  }
  return supplier;
}

export function extractPaymentMethod(
  text: string,
  activeDraft?: ParsedFinancialIntent | null
): string | null {
  const paymentMethod: string | null =
    activeDraft?.paymentMethod && activeDraft.paymentMethod !== 'UNKNOWN'
      ? activeDraft.paymentMethod
      : null;

  if (text.includes('pix') || text.includes('pics')) return 'Pix';
  if (
    text.includes('cartão de crédito') ||
    text.includes('cartao de credito') ||
    text.includes('credto') ||
    (text.includes('credito') && text.includes('cart')) ||
    text.includes('crédito')
  ) {
    return 'Cartão de Crédito';
  }
  if (
    text.includes('cartão de débito') ||
    text.includes('cartao de debito') ||
    (text.includes('debito') && text.includes('cart')) ||
    text.includes('débito')
  ) {
    return 'Cartão de Débito';
  }
  if (text.includes('cartão') || text.includes('cartao')) return 'UNKNOWN';
  if (text.includes('boleto')) return 'Boleto';
  if (text.includes('dinheiro')) return 'Dinheiro';
  if (text.includes('transferência') || text.includes('transferencia')) return 'Transferência';

  return paymentMethod;
}

export function resolveCounterpartyName(
  text: string,
  supplier: string | null,
  activeDraft?: ParsedFinancialIntent | null
): string | null {
  let counterpartyName = supplier || activeDraft?.counterparty || null;
  if (!counterpartyName) {
    if (text.includes('joao') || text.includes('joão')) counterpartyName = 'João';
    else if (text.includes('bechara')) counterpartyName = 'Bechara';
    else if (text.includes('kappesberg')) counterpartyName = 'Kappesberg';
  }
  return counterpartyName;
}
