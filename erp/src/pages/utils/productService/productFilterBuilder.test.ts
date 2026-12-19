import { describe, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: { from: mocks.from },
  isTestEnvironment: false,
}));

import { registerFilterCancellationAndBaseCases } from './product-filter-builder-cases/filterCancellationAndBaseCases';
import { registerFilterPaginationAndTrashCases } from './product-filter-builder-cases/filterPaginationAndTrashCases';
import { registerFilterVariationSearchAndExclusionCases } from './product-filter-builder-cases/filterVariationSearchAndExclusionCases';

describe('productFilterBuilder', () => {
  registerFilterCancellationAndBaseCases(mocks);
  registerFilterPaginationAndTrashCases(mocks);
  registerFilterVariationSearchAndExclusionCases(mocks);
});
