import { describe, test, expect } from 'vitest';

export type LatestRulesBatteryCaseDeps = {
  parseFinancialIntentWithGemini: any;
  fallbackHeuristicParser: any;
  validateParsedIntent: any;
  trySlotFillingFallback: any;
  buildDraftAnalysisChips: any;
  mockCategories: Array<{ id: string; name: string; type: 'income' | 'expense' }>;
};

export function registerValuesDraftAndAdversarialCases({
  parseFinancialIntentWithGemini,
  fallbackHeuristicParser,
  validateParsedIntent,
  trySlotFillingFallback,
  buildDraftAnalysisChips,
  mockCategories,
}: LatestRulesBatteryCaseDeps) {
  // GRUPO 16 — VALORES E CENTAVOS
  describe('GRUPO 16 — VALORES E CENTAVOS', () => {
    test('"237 e 89 centavos" -> 237.89', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 237 e 89 centavos no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(237.89);
    });

    test('"duzentos e trinta e sete reais e oitenta e nove centavos" -> 237.89', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei duzentos e trinta e sete reais e oitenta e nove centavos no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(237.89);
    });

    test('"20 mil" -> 20000', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 20 mil no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(20000);
    });

    test('"vinte mil" -> 20000', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei vinte mil no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(20000);
    });

    test('"2,5 mil" -> 2500', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 2,5 mil no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(2500);
    });

    test('"89 centavos" -> 0.89', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 89 centavos no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(0.89);
    });
  });

  // GRUPO 17 — PATCH DO DRAFT
  describe('GRUPO 17 — PATCH DO DRAFT', () => {
    test('Preservar amount e objeto ao responder o destino', () => {
      const activeDraft: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 2500,
        description: 'Comprei uma geladeira por R$ 2.500 no Pix.',
        paymentMethod: 'Pix',
        businessPurpose: 'UNKNOWN',
        missingFields: ['businessPurpose'],
        questionToUser: 'Essa geladeira é para a loja ou é uma compra pessoal?',
        confidence: 0.9,
        isReadyForConfirmation: false,
      };

      const patched = trySlotFillingFallback('É para a loja.', activeDraft, '2026-09-06');
      expect(patched?.amount).toBe(2500);
      expect(patched?.paymentMethod).toBe('Pix');
      expect(patched?.businessPurpose).toBe('BUSINESS');
      expect(patched?.categoryName).toBe('Equipamentos da Empresa');
      expect(patched?.isReadyForConfirmation).toBe(true);
    });
  });

  // GRUPO 18 — CORREÇÕES DO USUÁRIO
  describe('GRUPO 18 — CORREÇÕES DO USUÁRIO', () => {
    test('Correção de destino: "Não, é para a loja." substitui pessoal', () => {
      const activeDraft: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 2000,
        description: 'Comprei uma TV de R$ 2.000 para casa no Pix.',
        paymentMethod: 'Pix',
        businessPurpose: 'PERSONAL',
        categoryName: 'Pró-labore',
        missingFields: [],
        confidence: 0.9,
        isReadyForConfirmation: true,
      };

      const patched = trySlotFillingFallback('Não, é para a loja.', activeDraft, '2026-09-06');
      expect(patched?.businessPurpose).toBe('BUSINESS');
      expect(patched?.categoryName).toBe('Equipamentos da Empresa');
    });

    test('Correção de valor: "Na verdade foi 237,89."', () => {
      const activeDraft: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 200,
        description: 'Abasteci 200 no Pix.',
        paymentMethod: 'Pix',
        categoryName: 'Combustível',
        businessPurpose: 'BUSINESS',
        missingFields: [],
        confidence: 0.9,
        isReadyForConfirmation: true,
      };

      const patched = trySlotFillingFallback('Na verdade foi 237,89.', activeDraft, '2026-09-06');
      expect(patched?.amount).toBe(237.89);
      expect(patched?.categoryName).toBe('Combustível');
    });
  });

  // GRUPO 19 — LABELS DA ANÁLISE EM TEMPO REAL
  describe('GRUPO 19 — LABELS DA ANÁLISE EM TEMPO REAL', () => {
    test('Geladeira com destino UNKNOWN exibe chip de categoria pendente A identificar', () => {
      const draft: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 2500,
        description: 'Geladeira',
        paymentMethod: 'Pix',
        businessPurpose: 'UNKNOWN',
        categoryName: 'UNKNOWN',
        missingFields: ['businessPurpose'],
        confidence: 0.9,
        isReadyForConfirmation: false,
      };

      const chips = buildDraftAnalysisChips(draft);
      const catChip = chips.find((c) => c.key === 'category');
      expect(catChip).toBeDefined();
      expect(catChip?.type).toBe('pending');
      expect(catChip?.label).toBe('Despesa: A identificar');
    });

    test('Combustível exibe diretamente chip de Categoria: Combustível', () => {
      const draft: ParsedFinancialIntent = {
        intentType: 'SINGLE_TRANSACTION',
        type: 'expense',
        amount: 200,
        description: 'Gasolina',
        paymentMethod: 'Pix',
        businessPurpose: 'BUSINESS',
        categoryName: 'Combustível',
        missingFields: [],
        confidence: 0.9,
        isReadyForConfirmation: true,
      };

      const chips = buildDraftAnalysisChips(draft);
      const catChip = chips.find((c) => c.key === 'category');
      expect(catChip).toBeDefined();
      expect(catChip?.label).toBe('Categoria: Combustível');
    });
  });

  // GRUPO 20 — NÃO CRIAR CATEGORIAS INVENTADAS
  describe('GRUPO 20 — NÃO CRIAR CATEGORIAS INVENTADAS', () => {
    test('Utiliza categorias oficiais sem nomes inventados', async () => {
      const draftGasolina = await parseFinancialIntentWithGemini(
        'Abasteci 150 no Pix.',
        [],
        mockCategories
      );
      expect(draftGasolina.categoryName).toBe('Combustível');
      expect(draftGasolina.categoryName).not.toBe('Automóveis');
      expect(draftGasolina.categoryName).not.toBe('Carro');

      const draftOficina = await parseFinancialIntentWithGemini(
        'Paguei 400 na oficina no Pix.',
        [],
        mockCategories
      );
      expect(draftOficina.categoryName).toBe('Manutenção de Veículos');
      expect(draftOficina.categoryName).not.toBe('Despesas automotivas');
    });
  });

  // GRUPO 21 — TESTES ADVERSARIAIS
  describe('GRUPO 21 — TESTES ADVERSARIAIS', () => {
    test('"Coloquei gasolina no meu carro." -> Combustível BUSINESS (mesmo com "meu carro")', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Coloquei gasolina no meu carro R$ 200 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Combustível');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });

    test('"Levei meu carro na oficina." -> Manutenção de Veículos BUSINESS', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Levei meu carro na oficina deu 500 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Manutenção de Veículos');
      expect(draft.businessPurpose).toBe('BUSINESS');
    });
  });

  // GRUPO 22 — MÚLTIPLAS MOVIMENTAÇÕES
  describe('GRUPO 22 — MÚLTIPLAS MOVIMENTAÇÕES DÚBIAS E NÃO DÚBIAS', () => {
    test('"Paguei R$ 200 de gasolina e R$ 2.500 numa geladeira no Pix." -> Pergunta refere-se apenas à geladeira', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei R$ 200 de gasolina e R$ 2.500 numa geladeira no Pix.',
        [],
        mockCategories
      );
      expect(draft.batchDraftsList).not.toBeNull();
      expect(draft.batchDraftsList?.length).toBe(2);

      const d1 = draft.batchDraftsList![0];
      const d2 = draft.batchDraftsList![1];

      expect(d1.categoryName).toBe('Combustível');
      expect(d1.businessPurpose).toBe('BUSINESS');

      expect(d2.businessPurpose).toBe('UNKNOWN');
      expect(d2.questionToUser).toMatch(/essa geladeira é para a loja ou é uma compra pessoal\?/i);
    });
  });

}
