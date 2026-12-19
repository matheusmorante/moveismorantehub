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

export function registerFuzzingAndAsrRegressionCases({
  classifyMultiTurnIntent,
  applyTurnPatch,
  parseFinancialIntentWithGemini,
  parsePtBrWrittenNumbers,
  trySlotFillingFallback,
  mockCategories,
  todayStr,
}: ComplementaryAssistantCaseDeps) {
  // GRUPO 43 — FUZZING / FRASES NATURAIS
  describe('GRUPO 43 — FUZZING / FRASES NATURAIS DE ABASTECIMENTO', () => {
    const phrases = [
      'Paguei 200 de gasolina no Pix.',
      'Gastei 200 abastecendo no Pix.',
      'Deu 200 no posto no Pix.',
      'Abasteci e ficou 200 no Pix.',
      'Foi 200 de gasolina no Pix.',
    ];

    phrases.forEach((phrase, idx) => {
      test(`Frase ${idx + 1}: "${phrase}" -> Combustível, 200, Pix`, async () => {
        const draft = await parseFinancialIntentWithGemini(phrase, [], mockCategories);
        expect(draft.categoryName).toBe('Combustível');
        expect(draft.amount).toBe(200);
        expect(draft.paymentMethod).toBe('Pix');
      });
    });
  });

  // GRUPO 44 — ERROS DE FALA / TRANSCRIÇÃO (ASR)
  describe('GRUPO 44 — ERROS DE FALA / TRANSCRIÇÃO (ASR)', () => {
    test('"pics" -> Pix', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 100 de luz no pics.',
        [],
        mockCategories
      );
      expect(draft.paymentMethod).toBe('Pix');
    });

    test('"duzento" -> 200', () => {
      const val = parsePtBrWrittenNumbers('duzento reais');
      expect(val).toBe(200);
    });

    test('"trêis mil" -> 3000', () => {
      const val = parsePtBrWrittenNumbers('trêis mil reais');
      expect(val).toBe(3000);
    });

    test('"cartão de credto" -> Cartão de Crédito', async () => {
      const draft = await parseFinancialIntentWithGemini(
        'Paguei 100 no cartão de credto.',
        [],
        mockCategories
      );
      expect(draft.paymentMethod).toBe('Cartão de Crédito');
    });
  });
}
