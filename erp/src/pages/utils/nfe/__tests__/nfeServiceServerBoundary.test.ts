import { afterEach, beforeEach, describe, vi } from 'vitest';
import { registerNfeServiceServerBoundaryPreparationRecoveryCases } from './nfeServiceServerBoundaryPreparationRecoveryCases';
import { registerBoundaryErrorAndRetryCases } from './nfe-service-server-boundary-cases/boundaryErrorAndRetryCases';
import { registerBoundaryPayloadAndIntentCases } from './nfe-service-server-boundary-cases/boundaryPayloadAndIntentCases';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  print: vi.fn(),
  maybeSingle: vi.fn(),
  from: vi.fn(),
}));

vi.mock('../../supabaseConfig', () => ({
  supabase: { auth: { getSession: mocks.getSession }, from: mocks.from },
}));
vi.mock('../danfeGenerator', () => ({ openDanfePrintWindow: mocks.print }));
vi.mock('../../settingsService', () => ({ getSettings: vi.fn().mockResolvedValue({}) }));

describe('emissão NF-e no ERP', () => {
  beforeEach(() => {
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'operator-token' } },
      error: null,
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  registerBoundaryErrorAndRetryCases();
  registerBoundaryPayloadAndIntentCases(mocks);
  registerNfeServiceServerBoundaryPreparationRecoveryCases(mocks);
});
