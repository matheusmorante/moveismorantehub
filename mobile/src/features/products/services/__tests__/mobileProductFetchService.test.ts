import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn(), rpc: vi.fn() } }));

vi.mock('../../../../services/supabaseClient', () => ({ supabase: supabaseMock }));

import { fetchMobileProductsPage } from '../products/mobileProductFetchService';
import { PRODUCT_LIST_DRAFT_FILTER } from '../../../../../../shared-utils/productListDraftFilters';
import { NON_TEST_PRODUCT_ARTIFACT_FILTER } from '../../../../../../shared-utils/testing/testArtifactQueries';

import { registerSearchFiltersAndSummaryCases } from './fetch-service-cases/searchFiltersAndSummaryCases';
import { registerPricingMediaAndVisibilityCases } from './fetch-service-cases/pricingMediaAndVisibilityCases';
describe('fetchMobileProductsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  registerSearchFiltersAndSummaryCases({ supabaseMock });
  registerPricingMediaAndVisibilityCases({ supabaseMock });
});
