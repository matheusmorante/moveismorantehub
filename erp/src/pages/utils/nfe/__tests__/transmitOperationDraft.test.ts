import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTransmitOperationDraftProductionConfirmationCases } from './transmitOperationDraftProductionConfirmationCases';
import { generateNfeAccessKey } from '../nfeAccessKey';
import { buildReturnProductXml } from '../fiscalOperationReview';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  authorizeFiscalOperator: vi.fn(),
  validateNfeAgainstOfficialSchema: vi.fn(),
  validateUnsignedNfeStructure: vi.fn(),
  extractCertificateAndKey: vi.fn(),
  signNfeXml: vi.fn(),
  sendSoapToSefaz: vi.fn(),
  buildReviewedFiscalOperationXml: vi.fn(),
  parseAuthorizedInvoiceLines: vi.fn(),
  assertNfeSignature: vi.fn(),
}));

vi.mock('../../../../../../node_modules/@supabase/supabase-js/dist/index.mjs', () => ({
  createClient: mocks.createClient,
}));
vi.mock('../../../../../../api/nfe/fiscalAuthorization', () => ({
  authorizeFiscalOperator: mocks.authorizeFiscalOperator,
}));
vi.mock('../../../../../../api/nfe/schemaValidator', () => ({
  validateNfeAgainstOfficialSchema: mocks.validateNfeAgainstOfficialSchema,
  validateUnsignedNfeStructure: mocks.validateUnsignedNfeStructure,
}));
vi.mock('../../../../../../api/nfe/nfeSigner', () => ({
  extractCertificateAndKey: mocks.extractCertificateAndKey,
  signNfeXml: mocks.signNfeXml,
}));
vi.mock('../../../../../../api/nfe/fiscalXmlAudit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../../../api/nfe/fiscalXmlAudit')>()),
  assertNfeSignature: mocks.assertNfeSignature,
}));
vi.mock('../../../../../../api/nfe/sefazClient', () => ({
  sendSoapToSefaz: mocks.sendSoapToSefaz,
}));
vi.mock('../fiscalOperationXml', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../fiscalOperationXml')>()),
  buildReviewedFiscalOperationXml: mocks.buildReviewedFiscalOperationXml,
}));
vi.mock('../invoiceLineSnapshot', () => ({
  parseAuthorizedInvoiceLines: mocks.parseAuthorizedInvoiceLines,
}));

import {
  createDatabase,
  createResponse,
  parseSyntheticOperationLines,
  uncertainReply,
} from './transmit-operation-draft-cases/draftTestFixtures';
import { registerDraftValidationAndRejectionCases } from './transmit-operation-draft-cases/draftValidationAndRejectionCases';
import { registerDraftConcurrencyAndReconciliationCases } from './transmit-operation-draft-cases/draftConcurrencyAndReconciliationCases';
import { registerDraftIdentityAndPreviewCases } from './transmit-operation-draft-cases/draftIdentityAndPreviewCases';

async function getHandler() {
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  vi.resetModules();
  return (await import('../../../../../../api/nfe/transmit-operation-draft')).default;
}

describe('endpoint de transmissão do rascunho fiscal (SEFAZ simulada)', () => {
  beforeEach(async () => {
    const fiscalOperationXml = await vi.importActual<typeof import('../fiscalOperationXml')>(
      '../fiscalOperationXml'
    );
    vi.clearAllMocks();
    mocks.authorizeFiscalOperator.mockResolvedValue({ ok: true, userId: 'test-fiscal-operator' });
    vi.stubEnv('NFE_RESP_TECH_CNPJ', '12345678000195');
    vi.stubEnv('NFE_RESP_TECH_CONTACT', 'TEST_AUT');
    vi.stubEnv('NFE_RESP_TECH_EMAIL', 'test@example.invalid');
    vi.stubEnv('NFE_RESP_TECH_PHONE', '41999999999');
    vi.stubEnv('NFE_CSRT_ID', '01');
    vi.stubEnv('NFE_CSRT_SECRET', 'TESTAUT000000000000000000');
    process.env.NFE_CERTIFICATE_BASE64 = 'server-pfx';
    process.env.NFE_CERTIFICATE_PASSWORD = 'server-password';
    mocks.validateNfeAgainstOfficialSchema.mockResolvedValue(undefined);
    mocks.validateUnsignedNfeStructure.mockResolvedValue(undefined);
    mocks.assertNfeSignature.mockReturnValue(undefined);
    mocks.extractCertificateAndKey.mockReturnValue({
      certPem: 'mock-cert',
      privateKeyPem: 'mock-key',
      certDerBase64: 'mock-der',
    });
    mocks.signNfeXml.mockImplementation((xml: string) =>
      xml.replace('</NFe>', '<Signature/></NFe>')
    );
    mocks.buildReviewedFiscalOperationXml.mockImplementation(
      fiscalOperationXml.buildReviewedFiscalOperationXml
    );
    mocks.parseAuthorizedInvoiceLines.mockImplementation(parseSyntheticOperationLines);
  });
  afterEach(() => vi.unstubAllEnvs());

  registerTransmitOperationDraftProductionConfirmationCases({
    createDatabase,
    createResponse,
    getHandler,
    mocks,
    uncertainReply,
  });

  registerDraftValidationAndRejectionCases({ mocks, getHandler });
  registerDraftConcurrencyAndReconciliationCases({ mocks, getHandler });
  registerDraftIdentityAndPreviewCases({ mocks, getHandler });
});
