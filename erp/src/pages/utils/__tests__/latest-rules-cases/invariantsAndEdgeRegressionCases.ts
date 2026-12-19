import { describe, test, expect } from 'vitest';

export type LatestRulesBatteryCaseDeps = {
  parseFinancialIntentWithGemini: any;
  fallbackHeuristicParser: any;
  validateParsedIntent: any;
  trySlotFillingFallback: any;
  buildDraftAnalysisChips: any;
  mockCategories: Array<{ id: string; name: string; type: 'income' | 'expense' }>;
};

export function registerInvariantsAndEdgeRegressionCases({
  parseFinancialIntentWithGemini,
  fallbackHeuristicParser,
  validateParsedIntent,
  trySlotFillingFallback,
  buildDraftAnalysisChips,
  mockCategories,
}: LatestRulesBatteryCaseDeps) {
  // GRUPO 23 — INVARIANTES (A a J)
  describe('GRUPO 23 — INVARIANTES A a J', () => {
    test('INVARIANTE A: Nenhuma frase de parcelamento gera N transações automaticamente', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei em 10x de R$ 500.',
        [],
        mockCategories
      );
      expect(draft.installmentList).toBeFalsy();
      expect(draft.amount).toBeNull();
    });

    test('INVARIANTE B: Nenhuma recorrência gera transações futuras', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Pago R$ 1.500 todo mês.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
    });

    test('INVARIANTE C: "Paguei uma parcela" gera no máximo 1 movimentação', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei uma parcela da Bechara R$ 500 no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(500);
      expect(draft.installmentList).toBeFalsy();
    });

    test('INVARIANTE D: Gasto potencialmente pessoal/empresarial não recebe categoria empresarial definitiva sem contexto', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei um ar-condicionado por R$ 3.000 no Pix.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('UNKNOWN');
    });

    test('INVARIANTE E: Combustível nunca é classificado como Pró-labore', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Gasolina do meu carro R$ 150 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Combustível');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('INVARIANTE F: Manutenção de veículo nunca é classificada como Pró-labore', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Troca de óleo do meu carro R$ 250 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Manutenção de Veículos');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('INVARIANTE G: Combustível e Manutenção de Veículos possuem categorias distintas', () => {
      const c1 = mockCategories.find((c) => c.name === 'Combustível');
      const c2 = mockCategories.find((c) => c.name === 'Manutenção de Veículos');
      expect(c1?.id).not.toBe(c2?.id);
    });

    test('INVARIANTE H: Campo já conhecido não desaparece em patch de draft', () => {
      const active: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 2500,
        description: 'Geladeira',
        paymentMethod: 'Pix',
        businessPurpose: 'UNKNOWN',
        missingFields: ['businessPurpose'],
        isReadyForConfirmation: false,
      };

      const patched = trySlotFillingFallback('É para a loja', active, '2026-09-06');
      expect(patched?.amount).toBe(2500);
      expect(patched?.paymentMethod).toBe('Pix');
    });

    test('INVARIANTE I: Forma de pagamento não informada permanece UNKNOWN', async () => {
      const draft = await parseFinancialIntentWithGemini('Abasteci 100.', [], mockCategories);
      expect(draft.paymentMethod).toBe('UNKNOWN');
    });

    test('INVARIANTE J: Movimentação futura/intenção não entra como realizada', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Vou pagar 500 amanhã.',
        [],
        mockCategories
      );
      expect(draft.amount).toBeNull();
      expect(draft.isReadyForConfirmation).toBe(false);
    });
  });

  // RODADA EXTRA DE REGRESSÃO — CASOS DE BORDA (15 TESTES)
  describe('RODADA EXTRA DE REGRESSÃO — CASOS DE BORDA', () => {
    test('1. "Comprei uma TV." -> perguntar loja ou pessoal', async () => {
      const draft = await parseFinancialIntentWithGemini('Comprei uma TV.', [], mockCategories);
      expect(draft.businessPurpose).toBe('UNKNOWN');
      expect(draft.questionToUser).toMatch(/loja ou é uma compra pessoal\?/i);
    });

    test('2. "Comprei uma TV pra sala." -> ainda ambíguo, perguntar loja ou casa', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma TV pra sala.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('UNKNOWN');
      expect(draft.questionToUser).toMatch(/loja ou é uma compra pessoal\?/i);
    });

    test('3. "Comprei uma televisão para a sala de espera da loja." -> BUSINESS, Equipamentos da Empresa', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma televisão para a sala de espera da loja R$ 2.000 no Pix.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('BUSINESS');
      expect(draft.categoryName).toBe('Equipamentos da Empresa');
    });

    test('4. "Comprei uma geladeira pra cozinha." -> ainda ambíguo, perguntar', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma geladeira pra cozinha.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('UNKNOWN');
      expect(draft.questionToUser).toMatch(/loja ou é uma compra pessoal\?/i);
    });

    test('5. "Comprei uma geladeira pra cozinha da loja." -> BUSINESS', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma geladeira pra cozinha da loja R$ 2.500 no Pix.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('BUSINESS');
      expect(draft.categoryName).toBe('Equipamentos da Empresa');
    });

    test('6. "Comprei uma geladeira pra minha mãe." -> PERSONAL / Pró-labore', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma geladeira pra minha mãe R$ 2.500 no Pix.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('PERSONAL');
      expect(draft.categoryName).toBe('Pró-labore');
    });

    test('7. "Abasteci meu carro com R$ 200." -> Combustível, BUSINESS, NÃO Pró-labore', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Abasteci meu carro com R$ 200 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Combustível');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('8. "Troquei os pneus do meu carro." -> Manutenção de Veículos, BUSINESS', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Troquei os pneus do meu carro R$ 900 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Manutenção de Veículos');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('9. "Comprei gasolina e uma televisão." -> dois drafts (gasolina BUSINESS, televisão UNKNOWN)', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 200 de gasolina e 2.000 numa televisão no Pix.',
        [],
        mockCategories
      );
      expect(draft.batchDraftsList?.length).toBe(2);
      const d1 = draft.batchDraftsList![0];
      const d2 = draft.batchDraftsList![1];
      expect(d1.categoryName).toBe('Combustível');
      expect(d1.businessPurpose).toBe('BUSINESS');
      expect(d2.businessPurpose).toBe('UNKNOWN');
      expect(draft.questionToUser).toMatch(/televisão/i);
    });

    test('10. "Comprei uma TV R$ 2.000 no Pix" -> "É pessoal" -> "Não, falei errado, é pra loja" -> corrige para BUSINESS', () => {
      const draft1: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 2000,
        description: 'Comprei uma TV de R$ 2.000 no Pix.',
        paymentMethod: 'Pix',
        businessPurpose: 'PERSONAL',
        categoryName: 'Pró-labore',
        missingFields: [],
        isReadyForConfirmation: true,
      };

      const patched = trySlotFillingFallback(
        'Não, falei errado, é pra loja.',
        draft1,
        '2026-09-06'
      );
      expect(patched?.businessPurpose).toBe('BUSINESS');
      expect(patched?.categoryName).toBe('Equipamentos da Empresa');
      expect(patched?.amount).toBe(2000);
      expect(patched?.paymentMethod).toBe('Pix');
    });

    test('11. "Comprei uma geladeira por dois mil e quinhentos no Pix." -> R$ 2.500,00, pergunta destino', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma geladeira por dois mil e quinhentos no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(2500);
      expect(draft.paymentMethod).toBe('Pix');
      expect(draft.businessPurpose).toBe('UNKNOWN');
    });

    test('12. "Troquei o óleo, deu 237 e 89 centavos." -> R$ 237.89, Manutenção de Veículos, BUSINESS', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Troquei o óleo, deu 237 e 89 centavos no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(237.89);
      expect(draft.categoryName).toBe('Manutenção de Veículos');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('13. "Abasteci 200." -> Combustível, paymentMethod UNKNOWN', async () => {
      const draft = await parseFinancialIntentWithGemini('Abasteci 200.', [], mockCategories);
      expect(draft.categoryName).toBe('Combustível');
      expect(draft.paymentMethod).toBe('UNKNOWN');
      expect(draft.missingFields).toContain('paymentMethod');
    });

    test('14. "Comprei uma televisão no cartão." -> pergunta loja/pessoal + débito/crédito', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma televisão no cartão por 2000.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('UNKNOWN');
      expect(draft.paymentMethod).toBe('UNKNOWN');
    });

    test('15. "Comprei uma TV para a loja no cartão de débito por 2000." -> BUSINESS, Equipamentos da Empresa, Débito', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma TV para a loja no cartão de débito por 2000.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('BUSINESS');
      expect(draft.categoryName).toBe('Equipamentos da Empresa');
      expect(draft.paymentMethod).toBe('Cartão de Débito');
      expect(draft.isReadyForConfirmation).toBe(true);
    });
  });
}
