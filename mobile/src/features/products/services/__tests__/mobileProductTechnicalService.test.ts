import { beforeEach, describe, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({
  supabaseMock: {
    from: vi.fn(),
  },
}));

vi.mock('../../../../services/supabaseClient', () => ({ supabase: supabaseMock }));

import {
  fetchMobileProductTechnicalFields,
  invalidateMobileProductTechnicalFieldsCache,
} from '../categories/mobileProductTechnicalService';
import { missingCategoryApplicationsQuery } from './mobileProductTechnicalService.testUtils';
import { registerMobileProductTechnicalCatalogFailureCases } from './mobileProductTechnicalServiceCatalogFailureCases';
import { registerTechnicalLinksAndDependenciesCases } from './mobile-technical-service-cases/technicalLinksAndDependenciesCases';
import { registerTechnicalWeightMeasureAndOptionsCases } from './mobile-technical-service-cases/technicalWeightMeasureAndOptionsCases';

describe('mobileProductTechnicalService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateMobileProductTechnicalFieldsCache();
  });

  const ctx = { supabaseMock, fetchMobileProductTechnicalFields };
  registerTechnicalLinksAndDependenciesCases(ctx);
  registerTechnicalWeightMeasureAndOptionsCases(ctx);
  registerMobileProductTechnicalCatalogFailureCases({
    supabaseMock,
    fetchMobileProductTechnicalFields,
    missingCategoryApplicationsQuery,
  });
});
