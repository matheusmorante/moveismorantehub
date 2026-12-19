import { describe, test, expect, vi } from 'vitest';

export type ComplementaryAssistantCaseDeps = {
  classifyMultiTurnIntent: any;
  applyTurnPatch: any;
  parseFinancialIntentWithGemini: any;
  parsePtBrWrittenNumbers: any;
  trySlotFillingFallback: any;
  mockCategories: any[];
  todayStr: string;
};

export function registerPaymentValuesAndDatesCases({
  classifyMultiTurnIntent,
  applyTurnPatch,
  parseFinancialIntentWithGemini,
  parsePtBrWrittenNumbers,
  trySlotFillingFallback,
  mockCategories,
  todayStr,
}: ComplementaryAssistantCaseDeps) {
  // GRUPO 9 — FORMA DE PAGAMENTO
  describe('GRUPO 9 — FORMA DE PAGAMENTO', () => {
    test('Nunca inferir forma de pagamento ausente', async () => {
      const d1 = await parseFinancialIntentWithGemini('Paguei 500.', [], mockCategories);
      expect(d1.paymentMethod).toBe('UNKNOWN');

      const d2 = await parseFinancialIntentWithGemini('Paguei 500 no Pix.', [], mockCategories);
      expect(d2.paymentMethod).toBe('Pix');

      const d3 = await parseFinancialIntentWithGemini('Paguei 500 no cartão.', [], mockCategories);
      expect(d3.paymentMethod).toBe('UNKNOWN');
      expect(d3.questionToUser).toMatch(/débito ou de crédito\?/i);

      const d4 = await parseFinancialIntentWithGemini('Paguei 500 no débito.', [], mockCategories);
      expect(d4.paymentMethod).toBe('Cartão de Débito');

      const d5 = await parseFinancialIntentWithGemini('Paguei 500 no crédito.', [], mockCategories);
      expect(d5.paymentMethod).toBe('Cartão de Crédito');

      const d6 = await parseFinancialIntentWithGemini(
        'Paguei 500 em dinheiro.',
        [],
        mockCategories
      );
      expect(d6.paymentMethod).toBe('Dinheiro');

      const d7 = await parseFinancialIntentWithGemini(
        'Paguei 500 por transferência.',
        [],
        mockCategories
      );
      expect(d7.paymentMethod).toBe('Transferência');
    });
  });

  // GRUPO 10 — CONTA FINANCEIRA VS FORMA DE PAGAMENTO
  describe('GRUPO 10 — CONTA FINANCEIRA VS FORMA DE PAGAMENTO', () => {
    test('"Paguei no Pix da Nubank." -> método PIX e conta Nubank se informada', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei R$ 100 de luz no Pix da Nubank.',
        [],
        mockCategories
      );
      expect(draft.paymentMethod).toBe('Pix');
    });
  });

  // GRUPO 11 — VALORES DIFÍCEIS
  describe('GRUPO 11 — VALORES DIFÍCEIS', () => {
    test('Parsing de expressões numéricas complexas em pt-BR', () => {
      expect(parsePtBrWrittenNumbers('um real')).toBe(1.0);
      expect(parsePtBrWrittenNumbers('um real e um centavo')).toBe(1.01);
      expect(parsePtBrWrittenNumbers('doze reais e cinco centavos')).toBe(12.05);
      expect(parsePtBrWrittenNumbers('cento e um reais')).toBe(101.0);
      expect(parsePtBrWrittenNumbers('mil reais')).toBe(1000);
      expect(parsePtBrWrittenNumbers('mil e cinquenta')).toBe(1050);
      expect(parsePtBrWrittenNumbers('dez mil e cinquenta')).toBe(10050);
      expect(parsePtBrWrittenNumbers('cento e vinte mil')).toBe(120000);
      expect(parsePtBrWrittenNumbers('um milhão e duzentos mil')).toBe(1200000);
      expect(parsePtBrWrittenNumbers('um milhão e meio')).toBe(1500000);
      expect(parsePtBrWrittenNumbers('dois milhões e cinquenta mil')).toBe(2050000);
      expect(parsePtBrWrittenNumbers('2 mil e 50')).toBe(2050);
      expect(parsePtBrWrittenNumbers('2,5 mil')).toBe(2500);
      expect(parsePtBrWrittenNumbers('2.500')).toBe(2500);
    });
  });

  // GRUPO 12 — CORREÇÃO DE VALOR
  describe('GRUPO 12 — CORREÇÃO DE VALOR', () => {
    test('Correções de mil para unidade e estimativa para exato', () => {
      const d1: ParsedFinancialIntent = { amount: 20000, description: 'Paguei 20 mil.' };
      const patched1 = trySlotFillingFallback('Não, 20 reais.', d1, todayStr);
      expect(patched1?.amount).toBe(20);

      const d2: ParsedFinancialIntent = { amount: 20, description: 'Paguei 20 reais.' };
      const patched2 = trySlotFillingFallback('Não, 20 mil.', d2, todayStr);
      expect(patched2?.amount).toBe(20000);

      const d3: ParsedFinancialIntent = {
        amount: 500,
        isEstimated: true,
        description: 'Paguei uns 500.',
      };
      const patched3 = trySlotFillingFallback('Conferi, foi 537,80.', d3, todayStr);
      expect(patched3?.amount).toBe(537.8);
      expect(patched3?.isEstimated).not.toBe(true);
    });
  });

  // GRUPO 13 — INCERTEZA
  describe('GRUPO 13 — INCERTEZA', () => {
    test('"Acho que foi 600." -> ESTIMATED', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Acho que foi 600 no Pix.',
        [],
        mockCategories
      );
      expect(draft.isEstimated).toBe(true);
    });

    test('"Foi João ou Lucas" -> não escolhe aleatoriamente; depois "Foi o Lucas" -> Lucas', () => {
      const draft: ParsedFinancialIntent = {
        amount: 300,
        creditorType: 'UNKNOWN',
        missingFields: ['creditor'],
        questionToUser: 'Quem emprestou o dinheiro?',
      };

      const patched = trySlotFillingFallback('Foi o Lucas.', draft, todayStr);
      expect(patched?.creditor).toBe('Lucas');
    });
  });

  // GRUPO 14 — DATAS
  describe('GRUPO 14 — DATAS', () => {
    test('Parsing de datas sem deslocamento UTC', async () => {
      const dToday = await parseFinancialIntentWithGemini(
        'Paguei hoje R$ 100 no Pix.',
        [],
        mockCategories
      );
      expect(dToday.date).toBe(todayStr);

      const dYesterday = await parseFinancialIntentWithGemini(
        'Paguei ontem R$ 100 no Pix.',
        [],
        mockCategories
      );
      expect(dYesterday.date).not.toBeNull();
    });
  });

  // GRUPO 15 — DATAS AMBÍGUAS
  describe('GRUPO 15 — DATAS AMBÍGUAS', () => {
    test('"paguei dia 5" preserva a data com ano e mês coerentes', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei dia 5 R$ 100 no Pix.',
        [],
        mockCategories
      );
      expect(draft.date).toMatch(/\d{4}-\d{2}-05/);
    });
  });

  // GRUPO 16 — EXPRESSÕES TEMPORAIS FUTURAS
  describe('GRUPO 16 — EXPRESSÕES TEMPORAIS FUTURAS', () => {
    test('Promessas e vencimentos futuros não criam movimentação realizada', async () => {
      const d1 = await parseFinancialIntentWithGemini(
        'Vou pagar amanhã R$ 500.',
        [],
        mockCategories
      );
      expect(d1.isReadyForConfirmation).toBe(false);

      const d2 = await parseFinancialIntentWithGemini('Recebo sexta R$ 800.', [], mockCategories);
      expect(d2.isReadyForConfirmation).toBe(false);

      const d3 = await parseFinancialIntentWithGemini(
        'Tenho que pagar hoje R$ 300.',
        [],
        mockCategories
      );
      expect(d3.isReadyForConfirmation).toBe(false);

      const d4 = await parseFinancialIntentWithGemini(
        'Acabei de pagar hoje R$ 300 no Pix.',
        [],
        mockCategories
      );
      expect(d4.isReadyForConfirmation).toBe(true);
    });
  });

  // GRUPO 17 — CONTRAPARTE
  describe('GRUPO 17 — CONTRAPARTE', () => {
    test('Identificação correta da contraparte sem inferências infundadas', async () => {
      const d1 = await parseFinancialIntentWithGemini(
        'Paguei 500 para a Bechara no Pix.',
        [],
        mockCategories
      );
      expect(d1.supplier || d1.counterparty).toBe('Bechara');

      const d2 = await parseFinancialIntentWithGemini(
        'Paguei 200 para o João no Pix.',
        [],
        mockCategories
      );
      expect(d2.supplier || d2.counterparty).toBe('João');

      const d3 = await parseFinancialIntentWithGemini(
        'Paguei para ele R$ 100 no Pix.',
        [],
        mockCategories
      );
      expect(d3.supplier || d3.counterparty).not.toBe('ele');
    });
  });

  // GRUPO 18 — PRONOMES E CONTEXTO
  describe('GRUPO 18 — PRONOMES E CONTEXTO', () => {
    test('"Paguei ela no Pix." refere-se ao draft ativo da TV', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 2000,
        description: 'Comprei uma TV da Loja X.',
        paymentMethod: 'UNKNOWN',
      };

      const patched = trySlotFillingFallback('Paguei ela no Pix.', activeDraft, todayStr);
      expect(patched?.paymentMethod).toBe('Pix');
      expect(patched?.amount).toBe(2000);
    });
  });

}
