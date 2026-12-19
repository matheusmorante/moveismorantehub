import { describe, test, expect } from 'vitest';

export type LatestRulesBatteryCaseDeps = {
  parseFinancialIntentWithGemini: any;
  fallbackHeuristicParser: any;
  validateParsedIntent: any;
  trySlotFillingFallback: any;
  buildDraftAnalysisChips: any;
  mockCategories: Array<{ id: string; name: string; type: 'income' | 'expense' }>;
};

export function registerSingleInstallmentAndFutureCases({
  parseFinancialIntentWithGemini,
  fallbackHeuristicParser,
  validateParsedIntent,
  trySlotFillingFallback,
  buildDraftAnalysisChips,
  mockCategories,
}: LatestRulesBatteryCaseDeps) {
  // GRUPO 1 — TRANSAÇÃO ÚNICA
  describe('GRUPO 1 — TRANSAÇÃO ÚNICA', () => {
    test('TESTE 1.1: "Paguei R$ 1.000 para a Bechara hoje no Pix."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei R$ 1.000 para a Bechara hoje no Pix.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('expense');
      expect(draft.amount).toBe(1000);
      expect(draft.supplier).toBe('Bechara');
      expect(draft.paymentMethod).toBe('Pix');
      expect(draft.date).toBeDefined();
      expect(draft.installmentList).toBeFalsy();
      expect(draft.batchDraftsList).toBeFalsy();
    });

    test('TESTE 1.2: "Recebi R$ 800 do João no Pix."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Recebi R$ 800 do João no Pix.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('income');
      expect(draft.amount).toBe(800);
      expect(draft.counterparty).toBe('João');
      expect(draft.paymentMethod).toBe('Pix');
      expect(draft.batchDraftsList).toBeFalsy();
    });
  });

  // GRUPO 2 — PARCELAMENTO NÃO GERA TRANSAÇÕES
  describe('GRUPO 2 — PARCELAMENTO NÃO GERA TRANSAÇÕES', () => {
    test('TESTE 2.1: "Fiz uma compra de R$ 10.000 em 10 vezes."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Fiz uma compra de R$ 10.000 em 10 vezes.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
      expect(draft.batchDraftsList).toBeFalsy();
    });

    test('TESTE 2.2: "Comprei uma televisão de R$ 6.000 em 6 vezes."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma televisão de R$ 6.000 em 6 vezes.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('TESTE 2.3: "Tenho 8 parcelas de R$ 500 para pagar."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Tenho 8 parcelas de R$ 500 para pagar.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });
  });

  // GRUPO 3 — PAGAMENTO DE PARCELA = UMA TRANSAÇÃO
  describe('GRUPO 3 — PAGAMENTO DE PARCELA = UMA TRANSAÇÃO', () => {
    test('TESTE 3.1: "Paguei uma parcela da Bechara de R$ 1.000 no Pix."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei uma parcela da Bechara de R$ 1.000 no Pix.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('expense');
      expect(draft.amount).toBe(1000);
      expect(draft.supplier).toBe('Bechara');
      expect(draft.paymentMethod).toBe('Pix');
      expect(draft.description).toMatch(/parcela/i);
      expect(draft.installmentList).toBeFalsy();
    });

    test('TESTE 3.2: "Paguei a terceira parcela da Bechara, R$ 1.000."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei a terceira parcela da Bechara, R$ 1.000.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('expense');
      expect(draft.amount).toBe(1000);
      expect(draft.description).toMatch(/3ª parcela/i);
      expect(draft.installmentList).toBeFalsy();
    });

    test('TESTE 3.3: "Recebi a segunda parcela do João, R$ 800 no Pix."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Recebi a segunda parcela do João, R$ 800 no Pix.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('income');
      expect(draft.amount).toBe(800);
      expect(draft.counterparty).toBe('João');
      expect(draft.paymentMethod).toBe('Pix');
      expect(draft.description).toMatch(/2ª parcela/i);
    });
  });

  // GRUPO 4 — RECORRÊNCIA NÃO GERA TRANSAÇÕES
  describe('GRUPO 4 — RECORRÊNCIA NÃO GERA TRANSAÇÕES', () => {
    test('TESTE 4.1: "Pago R$ 2.000 de aluguel todo mês."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Pago R$ 2.000 de aluguel todo mês.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('TESTE 4.2: "Todo mês pago 300 de internet."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Todo mês pago 300 de internet.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('TESTE 4.3: "Paguei R$ 2.000 do aluguel deste mês."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei R$ 2.000 do aluguel deste mês.',
        [],
        mockCategories
      );
      expect(draft.type).toBe('expense');
      expect(draft.amount).toBe(2000);
    });
  });

  // GRUPO 5 — FUTURO NÃO É REALIZADO
  describe('GRUPO 5 — FUTURO NÃO É REALIZADO', () => {
    test('TESTE 5.1: "Vou pagar R$ 1.000 amanhã."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Vou pagar R$ 1.000 amanhã.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('TESTE 5.2: "Tenho que pagar R$ 3.000 para a Bechara semana que vem."', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Tenho que pagar R$ 3.000 para a Bechara semana que vem.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('TESTE 5.3: "Acabei de pagar R$ 3.000 para a Bechara." vs "Vou pagar"', async () => {
      const realizado = await parseFinancialIntentWithGemini(
        'Acabei de pagar R$ 3.000 para a Bechara.',
        [],
        mockCategories
      );
      expect(realizado.amount).toBe(3000);

      const futuro = await parseFinancialIntentWithGemini(
        'Vou pagar R$ 3.000 para a Bechara.',
        [],
        mockCategories
      );
      expect(futuro.amount).toBeNull();
    });
  });

}
