import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consultAuthorizedHmlTechnical,
  emitHmlTechnical,
  recoverHmlTechnical,
  retryHmlTechnical,
} from '../../../../../../api/nfe/emitHmlTechnical';
import type { FiscalSnapshotCandidate } from '../../../../../../api/nfe/fiscalSnapshot';
import {
  HML_CSOSN_SETTINGS_ID,
  initialHmlCsosnConfiguration,
} from '../../../../../../api/nfe/csosnPolicy';
import { embeddedNfeXml } from '../../../../../../api/nfe/xmlEnvelope';
import { registerHmlTechnicalEmissionAttemptRecoveryCases } from './hmlTechnicalEmissionAttemptRecoveryCases';

const mocks = vi.hoisted(() => ({
  sendSoapToSefaz: vi.fn(),
  validateUnsignedNfeStructure: vi.fn(),
  validateNfeAgainstOfficialSchema: vi.fn(),
  extractCertificateAndKey: vi.fn(),
  signNfeXml: vi.fn(),
}));
vi.mock('../../../../../../api/nfe/sefazClient', () => ({
  sendSoapToSefaz: mocks.sendSoapToSefaz,
}));
vi.mock('../../../../../../api/nfe/schemaValidator', () => ({
  validateUnsignedNfeStructure: mocks.validateUnsignedNfeStructure,
  validateNfeAgainstOfficialSchema: mocks.validateNfeAgainstOfficialSchema,
}));
vi.mock('../../../../../../api/nfe/nfeSigner', () => ({
  extractCertificateAndKey: mocks.extractCertificateAndKey,
  signNfeXml: mocks.signNfeXml,
}));

import { candidate, command, database } from './hml-technical-emission-cases/hmlEmissionFixtures';
import { registerHmlValidationAndRejectionCases } from './hml-technical-emission-cases/hmlValidationAndRejectionCases';
import { registerHmlAuthorizationAndRetryCases } from './hml-technical-emission-cases/hmlAuthorizationAndRetryCases';
import { registerHmlLocksAndInterstateCases } from './hml-technical-emission-cases/hmlLocksAndInterstateCases';

describe('pipeline técnico NF-e 55 HML', () => {
  registerHmlTechnicalEmissionAttemptRecoveryCases({ mocks, database, command, candidate });
  registerHmlValidationAndRejectionCases({ mocks });
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NFE_CERTIFICATE_BASE64', 'certificado-sintetico');
    vi.stubEnv('NFE_RESP_TECH_CNPJ', '12345678000195');
    vi.stubEnv('NFE_RESP_TECH_CONTACT', 'TECNICO HML');
    vi.stubEnv('NFE_RESP_TECH_EMAIL', 'hml@example.test');
    vi.stubEnv('NFE_RESP_TECH_PHONE', '41999999999');
    vi.stubEnv('NFE_CSRT_ID', '01');
    vi.stubEnv('NFE_CSRT_SECRET', '1234567890ABCDEF');
    mocks.extractCertificateAndKey.mockReturnValue({
      privateKeyPem: 'private',
      certPem: 'certificate',
      certDerBase64: 'cert-der',
    });
    mocks.signNfeXml.mockImplementation((xml: string) => xml);
  });
  afterEach(() => vi.unstubAllEnvs());

  registerHmlAuthorizationAndRetryCases({ mocks });
  registerHmlLocksAndInterstateCases({ mocks });
});
