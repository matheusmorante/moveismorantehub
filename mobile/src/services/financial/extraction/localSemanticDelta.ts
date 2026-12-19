import { parsePtBrNumber } from '../classification/financialTextParser';

export interface LocalSemanticDelta {
  amountsFound: number[];
  amount?: number | null;
  categoryFound?: string | null;
  category?: string | null;
  supplierFound?: string | null;
  supplier?: string | null;
  dueDatesFound?: string[];
  isInstallment?: boolean;
  installmentsCount?: number | null;
  paymentMethod?: string | null;
}

export const extractLocalSemanticDelta = (text: string): LocalSemanticDelta => {
  const lower = text.toLowerCase();
  const amountsFound: number[] = [];

  const amountMatches = lower.match(/(?:r\$\s*|reais\s*)?(\d+(?:[.,]\d{1,2})?)(?:\s*mil|\s*k)?/g);
  if (amountMatches) {
    amountMatches.forEach((m) => {
      const numMatch = m.match(/(\d+(?:[.,]\d{1,2})?)/);
      if (numMatch) {
        const val = parsePtBrNumber(numMatch[1], m.includes('mil') || m.includes('k'));
        if (val > 0) amountsFound.push(val);
      }
    });
  }

  let supplierFound: string | null = null;
  if (lower.includes('bechara')) supplierFound = 'Bechara';
  else if (lower.includes('kappesberg')) supplierFound = 'Kappesberg';
  else if (lower.includes('copel')) supplierFound = 'Copel';

  let categoryFound: string | null = null;
  if (lower.includes('estoque') || lower.includes('compra')) categoryFound = 'Compra de estoque';
  else if (lower.includes('frete')) categoryFound = 'Frete / Logística';
  else if (lower.includes('venda')) categoryFound = 'Vendas';

  const isInstallment =
    lower.includes('boletos') ||
    lower.includes('parcelas') ||
    lower.includes('parcela') ||
    lower.includes('vezes');

  let installmentsCount: number | null = null;
  const countMatch = lower.match(/(?:em|em\s*até)?\s*(\d+)\s*(?:vezes|x|parcelas|boletos)/i);
  if (countMatch) installmentsCount = parseInt(countMatch[1], 10);

  let paymentMethod: string | null = null;
  if (lower.includes('pix')) paymentMethod = 'PIX';
  else if (lower.includes('cartão') || lower.includes('cartao'))
    paymentMethod = 'Cartão de Crédito';
  else if (lower.includes('boleto')) paymentMethod = 'Boleto';

  return {
    amountsFound,
    amount: amountsFound[0] || null,
    supplierFound,
    supplier: supplierFound,
    categoryFound,
    category: categoryFound,
    isInstallment,
    installmentsCount,
    paymentMethod,
  };
};

export const hasSignificantSemanticChange = (oldText: string, newText: string): boolean => {
  if (!oldText) return newText.trim().length > 3;

  const oldDelta = extractLocalSemanticDelta(oldText);
  const newDelta = extractLocalSemanticDelta(newText);

  if (oldDelta.amountsFound.length !== newDelta.amountsFound.length) return true;
  if (oldDelta.supplierFound !== newDelta.supplierFound) return true;
  if (oldDelta.categoryFound !== newDelta.categoryFound) return true;
  if (oldDelta.isInstallment !== newDelta.isInstallment) return true;

  const newWords = newText.trim().split(/\s+/).length;
  const oldWords = oldText.trim().split(/\s+/).length;
  return newWords - oldWords >= 4;
};
