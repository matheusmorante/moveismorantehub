import { describe, test, expect, vi } from 'vitest';

global.fetch = vi.fn().mockImplementation(() => Promise.reject(new Error('Offline unit test')));

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  },
}));

vi.mock('../../../../mobile/src/services/supabaseClient', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => Promise.resolve({ data: [] }),
          maybeSingle: () => Promise.resolve({ data: null }),
          limit: () => Promise.resolve({ data: [] }),
        }),
        limit: () => Promise.resolve({ data: [] }),
      }),
      insert: () => ({
        select: () =>
          Object.assign(Promise.resolve({ data: [{ id: 'tx-123' }], error: null }), {
            single: () => Promise.resolve({ data: { id: 'tx-123' }, error: null }),
          }),
      }),
    }),
  },
}));

import type { ParsedFinancialIntent } from '../../';
import { parseFinancialIntentWithGemini, fallbackHeuristicParser } from '../../';
import { validateParsedIntent } from '../../';
import { trySlotFillingFallback } from '../../';
import { buildDraftAnalysisChips } from '../../';
import { registerUtilityExpenseClassificationCases } from './latestRulesBatteryUtilityCases';
import { registerSingleInstallmentAndFutureCases } from './latest-rules-cases/singleInstallmentAndFutureCases';
import { registerValuesDraftAndAdversarialCases } from './latest-rules-cases/valuesDraftAndAdversarialCases';
import { registerInvariantsAndEdgeRegressionCases } from './latest-rules-cases/invariantsAndEdgeRegressionCases';

const mockCategories: Array<{ id: string; name: string; type: 'income' | 'expense' }> = [
  { id: 'cat-1', name: 'Combustível', type: 'expense' },
  { id: 'cat-2', name: 'Manutenção de Veículos', type: 'expense' },
  { id: 'cat-3', name: 'Contas de Consumo', type: 'expense' },
  { id: 'cat-4', name: 'Equipamentos da Empresa', type: 'expense' },
  { id: 'cat-5', name: 'Pró-labore', type: 'expense' },
  { id: 'cat-6', name: 'Compra de estoque', type: 'expense' },
  { id: 'cat-7', name: 'Frete', type: 'expense' },
  { id: 'cat-8', name: 'Alimentação', type: 'expense' },
  { id: 'cat-9', name: 'Vendas', type: 'income' },
  { id: 'cat-10', name: 'Outras receitas', type: 'income' },
  { id: 'cat-11', name: 'Empréstimos', type: 'income' },
];

describe('BATERIA DE TESTES DAS ÚLTIMAS REGRAS DO ASSISTENTE FINANCEIRO', () => {
  const deps = {
    parseFinancialIntentWithGemini,
    fallbackHeuristicParser,
    validateParsedIntent,
    trySlotFillingFallback,
    buildDraftAnalysisChips,
    mockCategories,
  };
  registerSingleInstallmentAndFutureCases(deps);
  registerUtilityExpenseClassificationCases(mockCategories);
  registerValuesDraftAndAdversarialCases(deps);
  registerInvariantsAndEdgeRegressionCases(deps);
});
