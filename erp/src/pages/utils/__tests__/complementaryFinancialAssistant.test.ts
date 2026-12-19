import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  classifyMultiTurnIntent,
  applyTurnPatch,
  parseFinancialIntentWithGemini,
  ParsedFinancialIntent,
  FinancialCategory,
} from '../../';
import { parsePtBrWrittenNumbers } from '../../';
import { trySlotFillingFallback } from '../../';
import { registerComplementaryAssistantInvariantCases } from './complementaryFinancialAssistantInvariantCases';
import { registerVoiceCorrectionAndConcurrencyCases } from './complementary-assistant-cases/voiceCorrectionAndConcurrencyCases';
import { registerPaymentValuesAndDatesCases } from './complementary-assistant-cases/paymentValuesAndDatesCases';
import { registerCategoriesAsrAndTransactionsCases } from './complementary-assistant-cases/categoriesAsrAndTransactionsCases';
import { registerFuzzingAndAsrRegressionCases } from './complementary-assistant-cases/fuzzingAndAsrRegressionCases';

// Mock dependencies
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}));

vi.mock('../../../../mobile/src/services/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
  },
}));

vi.mock('../../../../mobile/src/services/voiceRecorderService', () => ({
  startVoiceRecording: vi.fn().mockResolvedValue(true),
  stopVoiceRecording: vi.fn().mockResolvedValue(true),
}));

const mockCategories: FinancialCategory[] = [
  { id: 'cat-1', name: 'Combustível', active: true, type: 'expense' },
  { id: 'cat-2', name: 'Manutenção de Veículos', active: true, type: 'expense' },
  { id: 'cat-3', name: 'Contas de Consumo', active: true, type: 'expense' },
  { id: 'cat-4', name: 'Equipamentos da Empresa', active: true, type: 'expense' },
  { id: 'cat-5', name: 'Pró-labore', active: true, type: 'expense' },
  { id: 'cat-6', name: 'Compra de estoque', active: true, type: 'expense' },
];

describe('BATERIA COMPLEMENTAR DO ASSISTENTE FINANCEIRO (GRUPOS 1 A 45)', () => {
  const todayStr = new Date().toISOString().split('T')[0];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const deps = {
    classifyMultiTurnIntent,
    applyTurnPatch,
    parseFinancialIntentWithGemini,
    parsePtBrWrittenNumbers,
    trySlotFillingFallback,
    mockCategories,
    todayStr,
  };
  registerVoiceCorrectionAndConcurrencyCases(deps);
  registerPaymentValuesAndDatesCases(deps);
  registerCategoriesAsrAndTransactionsCases(deps);
  registerComplementaryAssistantInvariantCases(mockCategories, todayStr);
  registerFuzzingAndAsrRegressionCases(deps);
});
