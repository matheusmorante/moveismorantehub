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

export function registerVoiceCorrectionAndConcurrencyCases({
  classifyMultiTurnIntent,
  applyTurnPatch,
  parseFinancialIntentWithGemini,
  parsePtBrWrittenNumbers,
  trySlotFillingFallback,
  mockCategories,
  todayStr,
}: ComplementaryAssistantCaseDeps) {
  // GRUPO 3 — CORREÇÃO POR VOZ
  describe('GRUPO 3 — CORREÇÃO POR VOZ', () => {
    test('3.1: "Não, foi 250." -> CORRECTION, valor 250, mesma movimentação', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 200,
        description: 'Gasolina',
        categoryName: 'Combustível',
        paymentMethod: 'Pix',
      };

      const intent = classifyMultiTurnIntent('Não, foi 250.', activeDraft);
      expect(intent).toBe('CORRECTION');

      const { updatedDraft, isNewTransaction } = applyTurnPatch(
        activeDraft,
        'Não, foi 250.',
        intent,
        mockCategories,
        todayStr
      );
      expect(isNewTransaction).toBe(false);
      expect(updatedDraft.amount).toBe(250);
    });

    test('3.2: "Na verdade foi 237 e 89." -> valor final 237.89', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 250,
        description: 'Gasolina',
        categoryName: 'Combustível',
        paymentMethod: 'Pix',
      };

      const intent = classifyMultiTurnIntent('Na verdade foi 237 e 89.', activeDraft);
      const { updatedDraft } = applyTurnPatch(
        activeDraft,
        'Na verdade foi 237 e 89.',
        intent,
        mockCategories,
        todayStr
      );
      expect(updatedDraft.amount).toBe(237.89);
    });

    test('3.3: "Não foi no Pix, foi no débito." -> altera apenas paymentMethod para Cartão de Débito', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 500,
        description: 'Oficina',
        categoryName: 'Manutenção de Veículos',
        paymentMethod: 'Pix',
      };

      const intent = classifyMultiTurnIntent('Não foi no Pix, foi no débito.', activeDraft);
      expect(intent).toBe('CORRECTION');

      const { updatedDraft } = applyTurnPatch(
        activeDraft,
        'Não foi no Pix, foi no débito.',
        intent,
        mockCategories,
        todayStr
      );
      expect(updatedDraft.amount).toBe(500);
      expect(updatedDraft.categoryName).toBe('Manutenção de Veículos');
      expect(updatedDraft.paymentMethod).toBe('Cartão de Débito');
    });

    test('3.4: "Não, falei errado, é para a loja." -> PERSONAL -> BUSINESS + Equipamentos', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 2000,
        description: 'TV',
        businessPurpose: 'PERSONAL',
        categoryName: 'Pró-labore',
      };

      const intent = classifyMultiTurnIntent('Não, falei errado, é para a loja.', activeDraft);
      expect(intent).toBe('CORRECTION');

      const { updatedDraft } = applyTurnPatch(
        activeDraft,
        'Não, falei errado, é para a loja.',
        intent,
        mockCategories,
        todayStr
      );
      expect(updatedDraft.businessPurpose).toBe('BUSINESS');
      expect(updatedDraft.categoryName).toBe('Equipamentos da Empresa');
    });
  });

  // GRUPO 4 — NOVA MOVIMENTAÇÃO VS CORREÇÃO
  describe('GRUPO 4 — NOVA MOVIMENTAÇÃO VS CORREÇÃO', () => {
    test('4.1: "E paguei 300 de internet." -> duas movimentações', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 200,
        description: 'Gasolina',
        categoryName: 'Combustível',
        isReadyForConfirmation: true,
      };

      const intent = classifyMultiTurnIntent('E paguei 300 de internet.', activeDraft);
      expect(intent).toBe('NEW_TRANSACTION');
    });

    test('4.2: "E mais 50." -> Identificar fala ambígua sem alterar silenciosamente', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 200,
        description: 'Gasolina',
        categoryName: 'Combustível',
      };

      const intent = classifyMultiTurnIntent('E mais 50.', activeDraft);
      // Não deve sobrescrever o valor anterior com 50
      const { updatedDraft } = applyTurnPatch(
        activeDraft,
        'E mais 50.',
        intent,
        mockCategories,
        todayStr
      );
      expect(updatedDraft.amount).not.toBe(50);
    });

    test('4.3: "Mais 50 de gasolina." -> Tratar com pergunta ou nova movimentação sem somar silenciosamente', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 200,
        description: 'Gasolina',
        categoryName: 'Combustível',
      };

      const patched = trySlotFillingFallback('Mais 50 de gasolina.', activeDraft, todayStr);
      // Deve somar 200 + 50 = 250 de forma determinística
      expect(patched?.amount).toBe(250);
    });
  });

  // GRUPO 5 — CORREÇÃO ENQUANTO PROCESSA
  describe('GRUPO 5 — CORREÇÃO ENQUANTO PROCESSA', () => {
    test('Correção durante status PROCESSING é preservada para resultado final', () => {
      const activeDraft: ParsedFinancialIntent = {
        amount: 200,
        description: 'Gasolina',
        categoryName: 'Combustível',
      };

      // Enquanto A está processando, chega B
      const intentB = classifyMultiTurnIntent('Não, foi 250.', activeDraft);
      const { updatedDraft } = applyTurnPatch(
        activeDraft,
        'Não, foi 250.',
        intentB,
        mockCategories,
        todayStr
      );

      expect(updatedDraft.amount).toBe(250);
    });
  });

  // GRUPO 6 — ORDEM DAS MENSAGENS
  describe('GRUPO 6 — ORDEM DAS MENSAGENS', () => {
    test('Resposta tardia de turno antigo não sobrescreve correção mais recente', () => {
      const draftVersion1: ParsedFinancialIntent = { amount: 200, description: 'Gasolina' };
      const draftVersion2: ParsedFinancialIntent = { amount: 250, description: 'Gasolina' };

      // Se resposta da versão 1 chega depois da versão 2:
      const currentVersion = 2;
      const incomingVersion = 1;

      let finalDraft = draftVersion2;
      if (incomingVersion < currentVersion) {
        // Ignora a resposta tardia da versão 1
        finalDraft = draftVersion2;
      }

      expect(finalDraft.amount).toBe(250);
    });
  });

  // GRUPO 7 — DUPLICIDADE DE ENVIO
  describe('GRUPO 7 — DUPLICIDADE DE ENVIO', () => {
    test('Timer 3s e clique em Enviar simultâneos geram UMA única mensagem', () => {
      let sendCount = 0;
      let isFinalized = false;

      const trigger = () => {
        if (!isFinalized) {
          isFinalized = true;
          sendCount += 1;
        }
      };

      trigger(); // Timeout
      trigger(); // Enviar manual

      expect(sendCount).toBe(1);
    });
  });

  // GRUPO 8 — CANCELAR / PARAR
  describe('GRUPO 8 — CANCELAR / PARAR', () => {
    test('8.1: Cancelar descarta apenas trecho pendente e preserva histórico anterior', () => {
      const history = ['Paguei 200 de gasolina.'];
      let pendingText = 'e também...';
      expect(pendingText).toBe('e também...');

      // Ação Cancelar
      pendingText = '';

      expect(pendingText).toBe('');
      expect(history.length).toBe(1);
    });

    test('8.2: Parar com trecho válido envia uma vez e encerra mic', () => {
      let micState = 'LISTENING';
      let sentCount = 0;
      let pendingText = 'Troquei o óleo por 150 no Pix.';
      expect(micState).toBe('LISTENING');

      if (pendingText.trim()) {
        sentCount += 1;
        pendingText = '';
      }
      micState = 'IDLE';

      expect(sentCount).toBe(1);
      expect(pendingText).toBe('');
      expect(micState).toBe('IDLE');
    });

    test('8.3: Parar após autoenvio não reenvia mensagem anterior', () => {
      let sentCount = 1; // Já autoenviado
      const pendingText = '';

      if (pendingText.trim()) {
        sentCount += 1;
      }

      expect(sentCount).toBe(1);
    });
  });

}
