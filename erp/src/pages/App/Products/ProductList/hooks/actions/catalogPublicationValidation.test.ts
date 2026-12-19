import { describe, vi } from 'vitest';

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {},
  isTestEnvironment: false,
}));
import { registerCatalogVariationStatusMappingCases } from './catalogVariationStatusMappingCases';
import { registerCatalogBasicAndCategoryRulesCases } from './catalog-publication-cases/catalogBasicAndCategoryRulesCases';
import { registerCatalogOptionalGroupsAndVariationsCases } from './catalog-publication-cases/catalogOptionalGroupsAndVariationsCases';

describe('Validação de Publicação no Catálogo Digital', () => {
  registerCatalogBasicAndCategoryRulesCases();
  registerCatalogOptionalGroupsAndVariationsCases();
});

registerCatalogVariationStatusMappingCases();
