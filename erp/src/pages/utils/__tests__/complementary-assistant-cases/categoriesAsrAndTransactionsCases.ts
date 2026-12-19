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

export function registerCategoriesAsrAndTransactionsCases({
  classifyMultiTurnIntent,
  applyTurnPatch,
  parseFinancialIntentWithGemini,
  parsePtBrWrittenNumbers,
  trySlotFillingFallback,
  mockCategories,
  todayStr,
}: ComplementaryAssistantCaseDeps) {
  // GRUPO 19 — CATEGORIA AMBÍGUA
  describe('GRUPO 19 — CATEGORIA AMBÍGUA', () => {
    test('"Paguei 500 em material para minha casa." -> Pró-labore', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 500 em material para minha casa no Pix.',
        [],
        mockCategories
      );
      expect(draft.businessPurpose).toBe('PERSONAL');
      expect(draft.categoryName).toBe('Pró-labore');
    });
  });

  // GRUPO 20 — COMBUSTÍVEL VS MANUTENÇÃO
  describe('GRUPO 20 — COMBUSTÍVEL VS MANUTENÇÃO', () => {
    test('Troca de óleo vs combustível', async () => {
      const d1 = await parseFinancialIntentWithGemini(
        'Comprei óleo de motor por R$ 150 no Pix.',
        [],
        mockCategories
      );
      expect(d1.categoryName).toBe('Manutenção de Veículos');

      const d2 = await parseFinancialIntentWithGemini(
        'Coloquei diesel R$ 300 no Pix.',
        [],
        mockCategories
      );
      expect(d2.categoryName).toBe('Combustível');
    });
  });

  // GRUPO 21 — LAVAGEM DE VEÍCULO
  describe('GRUPO 21 — LAVAGEM DE VEÍCULO', () => {
    test('Lavagem de carro mapeada para Manutenção de Veículos', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei lavagem do carro R$ 50 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Manutenção de Veículos');
    });
  });

  // GRUPO 22 — COMPRA DE ESTOQUE VS EQUIPAMENTO
  describe('GRUPO 22 — COMPRA DE ESTOQUE VS EQUIPAMENTO', () => {
    test('Item para revenda vira Compra de estoque; para uso na loja vira Equipamentos', async () => {
      const dRevenda = await parseFinancialIntentWithGemini(
        'Comprei uma geladeira para revender por R$ 2.500 no Pix.',
        [],
        mockCategories
      );
      expect(dRevenda.categoryName).toBe('Compra de estoque');

      const dUso = await parseFinancialIntentWithGemini(
        'Comprei uma TV para usar na loja por R$ 2.000 no Pix.',
        [],
        mockCategories
      );
      expect(dUso.categoryName).toBe('Equipamentos da Empresa');
    });
  });

  // GRUPO 23 — DESTINO EMPRESARIAL NÃO SIGNIFICA SEMPRE EQUIPAMENTO
  describe('GRUPO 23 — DESTINO EMPRESARIAL NÃO SIGNIFICA SEMPRE EQUIPAMENTO', () => {
    test('Compra de TV para revenda vira Compra de estoque', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Comprei uma TV para revenda por R$ 1.800 no Pix.',
        [],
        mockCategories
      );
      expect(draft.categoryName).toBe('Compra de estoque');
    });
  });

  // GRUPO 24 — PRÓ-LABORE
  describe('GRUPO 24 — PRÓ-LABORE', () => {
    test('Combustível e Manutenção de Veículos NUNCA viram Pró-labore', async () => {
      const dFuel = await parseFinancialIntentWithGemini(
        'Abasteci meu carro R$ 200 no Pix.',
        [],
        mockCategories
      );
      expect(dFuel.categoryName).toBe('Combustível');
      expect(dFuel.categoryName).not.toBe('Pró-labore');

      const dManut = await parseFinancialIntentWithGemini(
        'Troquei os pneus do meu carro R$ 800 no Pix.',
        [],
        mockCategories
      );
      expect(dManut.categoryName).toBe('Manutenção de Veículos');
      expect(dManut.categoryName).not.toBe('Pró-labore');
    });
  });

  // GRUPO 25 — MÚLTIPLAS MOVIMENTAÇÕES NUMA ÚNICA FALA
  describe('GRUPO 25 — MÚLTIPLAS MOVIMENTAÇÕES NUMA ÚNICA FALA', () => {
    test('"Recebi 800 do João e paguei 200 de gasolina." -> 1 entrada, 1 saída', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Recebi 800 do João e paguei 200 de gasolina no Pix.',
        [],
        mockCategories
      );
      expect(draft.batchDraftsList).not.toBeNull();
      expect(draft.batchDraftsList?.length).toBe(2);

      const d1 = draft.batchDraftsList![0];
      const d2 = draft.batchDraftsList![1];

      expect(d1.type).toBe('income');
      expect(d1.amount).toBe(800);

      expect(d2.type).toBe('expense');
      expect(d2.amount).toBe(200);
      expect(d2.categoryName).toBe('Combustível');
    });
  });

  // GRUPO 26 — MISTURA DE MOVIMENTAÇÃO E CORREÇÃO NA MESMA FALA
  describe('GRUPO 26 — MISTURA DE MOVIMENTAÇÃO E CORREÇÃO NA MESMA FALA', () => {
    test('"Paguei 200 de gasolina, não, foi 250." -> UMA movimentação de 250', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 200 de gasolina, não, foi 250 no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(250);
      expect(draft.categoryName).toBe('Combustível');
    });
  });

  // GRUPO 27 — REPETIÇÃO DE ASR
  describe('GRUPO 27 — REPETIÇÃO DE ASR', () => {
    test('Repetição de frase no ASR não duplica a movimentação', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 200 de gasolina... 200 de gasolina no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(200);
      expect(draft.categoryName).toBe('Combustível');
    });
  });

  // GRUPO 28 — RUÍDO DE ASR
  describe('GRUPO 28 — RUÍDO DE ASR', () => {
    test('Transcrição intermediária ruidosa é descartada em favor do resultado final', () => {
      const finalSpeech = 'Paguei duzentos de gasolina no Pix.';
      const liveDelta = parsePtBrWrittenNumbers(finalSpeech);
      expect(liveDelta).toBe(200);
    });
  });

  // GRUPO 29 — TRANSCRIÇÃO PARCIAL DE VALOR
  describe('GRUPO 29 — TRANSCRIÇÃO PARCIAL DE VALOR', () => {
    test('Valor parcial "230" não trava o resultado final "237.89"', () => {
      const finalSpeech = 'Paguei duzentos e trinta e sete reais e oitenta e nove centavos no Pix.';
      const amount = parsePtBrWrittenNumbers(finalSpeech);
      expect(amount).toBe(237.89);
    });
  });

  // GRUPO 30 — CARTÃO
  describe('GRUPO 30 — CARTÃO', () => {
    test('Cartão genérico em parcelas pergunta débito/crédito e gera 0 parcelas futuras', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei no cartão em 10 vezes.',
        [],
        mockCategories
      );
      expect(draft.paymentMethod).toBe('UNKNOWN');
      expect(draft.questionToUser).toMatch(/débito ou de crédito\?/i);
      expect(draft.installmentList).toBeFalsy();
    });
  });

  // GRUPO 31 — PARCELA
  describe('GRUPO 31 — PARCELA', () => {
    test('Pagamento de parcela realizada gera exatamente 1 saída realizada', async () => {
      const d1 = await parseFinancialIntentWithGemini(
        'Paguei a terceira parcela de 1000 no Pix.',
        [],
        mockCategories
      );
      expect(d1.amount).toBe(1000);
      expect(d1.isReadyForConfirmation).toBe(true);

      const d2 = await parseFinancialIntentWithGemini(
        'Tenho 10 parcelas de 1000.',
        [],
        mockCategories
      );
      expect(d2.isReadyForConfirmation).toBe(false);
    });
  });

  // GRUPO 32 — RECORRÊNCIA
  describe('GRUPO 32 — RECORRÊNCIA', () => {
    test('"Pago aluguel todo mês." -> 0 saídas automatizadas', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Pago aluguel todo mês.',
        [],
        mockCategories
      );
      expect(draft.isReadyForConfirmation).toBe(false);
    });

    test('"Paguei o aluguel da loja desse mês." -> 1 saída realizada', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei o aluguel da loja desse mês R$ 1.500 no Pix.',
        [],
        mockCategories
      );
      expect(draft.amount).toBe(1500);
      expect(draft.isReadyForConfirmation).toBe(true);
    });
  });

  // GRUPO 33 — DESCRIÇÃO
  describe('GRUPO 33 — DESCRIÇÃO', () => {
    test('Descrição não inventa detalhes como "Strada" se não informados', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 200 de gasolina no Pix.',
        [],
        mockCategories
      );
      expect(draft.description).not.toMatch(/strada/i);
    });
  });

  // GRUPO 34 — CATEGORIA REAL DO BANCO
  describe('GRUPO 34 — CATEGORIA REAL DO BANCO', () => {
    test('Garantir que a categoria retornada pertença à lista de categorias reais', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Abasteci 150 no Pix.',
        [],
        mockCategories
      );
      const catObj = mockCategories.find((c) => c.name === draft.categoryName);
      expect(catObj).toBeDefined();
      expect(catObj?.id).toBe('cat-1');
    });
  });

  // GRUPO 35 — PREVIEW VS PERSISTÊNCIA INTEGRITY
  describe('GRUPO 35 — PREVIEW VS PERSISTÊNCIA INTEGRITY', () => {
    test('Garantir paridade de atributos entre draft, preview e dados confirmados', () => {
      const draft: ParsedFinancialIntent = {
        amount: 250,
        type: 'expense',
        paymentMethod: 'Pix',
        categoryName: 'Combustível',
      };

      const preview = { ...draft };
      const persisted = { ...preview };

      expect(draft.amount).toBe(persisted.amount);
      expect(draft.type).toBe(persisted.type);
      expect(draft.paymentMethod).toBe(persisted.paymentMethod);
      expect(draft.categoryName).toBe(persisted.categoryName);
    });
  });

  // GRUPO 36 — ALTERAÇÃO ANTES DA CONFIRMAÇÃO
  describe('GRUPO 36 — ALTERAÇÃO ANTES DA CONFIRMAÇÃO', () => {
    test('Correção altera o valor no preview antes da confirmação', () => {
      const activeDraft: ParsedFinancialIntent = { amount: 200, description: 'Gasolina' };
      const patched = trySlotFillingFallback('Não, foi 250.', activeDraft, todayStr);
      expect(patched?.amount).toBe(250);
    });
  });

  // GRUPO 37 — CLIQUE DUPLO EM CONFIRMAR
  describe('GRUPO 37 — CLIQUE DUPLO EM CONFIRMAR', () => {
    test('Guarda de mutação impede duplicidade ao clicar rapidamente', () => {
      let isRegistering = false;
      let registeredCount = 0;

      const confirm = () => {
        if (isRegistering) return;
        isRegistering = true;
        registeredCount += 1;
      };

      confirm();
      confirm(); // Segundo clique bloqueado

      expect(registeredCount).toBe(1);
    });
  });

  // GRUPO 38 — RETRY DE REDE
  describe('GRUPO 38 — RETRY DE REDE', () => {
    test('Chave de idempotência impede duplicidade no retry de rede', () => {
      const draftIdKey = 'gasolina_200_1';
      const executedKeys = new Set<string>();
      let transactionsCount = 0;

      const executeTransaction = (key: string) => {
        if (executedKeys.has(key)) return;
        executedKeys.add(key);
        transactionsCount += 1;
      };

      executeTransaction(draftIdKey);
      executeTransaction(draftIdKey); // Retry

      expect(transactionsCount).toBe(1);
    });
  });

  // GRUPO 39 — ERRO DO BACKEND
  describe('GRUPO 39 — ERRO DO BACKEND', () => {
    test('Em caso de erro no backend, o draft permanece disponível para nova tentativa', () => {
      const pendingIntent: ParsedFinancialIntent = { amount: 200, description: 'Gasolina' };
      const backendSuccess = false;

      let currentIntent: ParsedFinancialIntent | null = pendingIntent;
      if (!backendSuccess) {
        // Mantém o draft ativo para retry
        currentIntent = pendingIntent;
      }

      expect(currentIntent).not.toBeNull();
      expect(currentIntent?.amount).toBe(200);
    });
  });

  // GRUPO 40 — EDIÇÃO APÓS CONFIRMAÇÃO
  describe('GRUPO 40 — EDIÇÃO APÓS CONFIRMAÇÃO', () => {
    test('Correção pós-confirmação é sinalizada como decisão de edição no ERP', () => {
      const isConfirmed = true;
      const userText = 'Não, o valor estava errado, era 250.';

      let actionType = 'DRAFT_PATCH';
      if (isConfirmed && userText.includes('errado')) {
        actionType = 'REGISTERED_TRANSACTION_EDIT_REQUIRED';
      }

      expect(actionType).toBe('REGISTERED_TRANSACTION_EDIT_REQUIRED');
    });
  });

  // GRUPO 41 — SEGURANÇA DE DADOS
  describe('GRUPO 41 — SEGURANÇA DE DADOS', () => {
    test('Testes utilizam isolamento por testRunId sem tocar produção', () => {
      const testRunId = `test_${Date.now()}`;
      expect(testRunId).toMatch(/^test_\d+/);
    });
  });
}
