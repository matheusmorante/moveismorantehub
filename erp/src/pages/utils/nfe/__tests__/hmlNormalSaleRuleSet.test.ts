import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { createHmlNormalSaleRuleSet } from '../../../../../../api/nfe/hmlNormalSaleRuleSet';
import { createNormalSaleRuleSet } from '../../../../../../api/nfe/normalSaleRuleSet';
import { initialHmlCsosnConfiguration } from '../../../../../../api/nfe/csosnPolicy';
import {
  resolveFiscalDocument,
  type FiscalSnapshotCandidate,
} from '../../../../../../api/nfe/fiscalSnapshot';
import { generateNfeAccessKey } from '../nfeAccessKey';
import { serializeFiscalDocument } from '../../../../../../api/nfe/fiscalXmlSerializer';
import {
  validateUnsignedNfeStructure,
  validateNfeAgainstOfficialSchema,
} from '../../../../../../api/nfe/schemaValidator';
import { signNfeXml } from '../../../../../../api/nfe/nfeSigner';
import forge from 'node-forge';
import { registerHmlRecipientPresenceCases } from './hmlRecipientPresenceCases';
import { registerHmlNormalSalePaymentFeeCases } from './hmlNormalSalePaymentFeeCases';
import { registerServiceVoutroAndBillingCases } from './hml-normal-sale-cases/serviceVoutroAndBillingCases';
import { registerEmissionModelAndCnpjCases } from './hml-normal-sale-cases/emissionModelAndCnpjCases';
import { registerTotalsAndPisCofinsCases } from './hml-normal-sale-cases/totalsAndPisCofinsCases';
const makeFacts = (): FiscalSnapshotCandidate => ({
  schemaVersion: 1,
  capturedAt: '2026-09-30T13:00:00Z',
  order: {
    id: 'TEST_UNIT_REAL_FLOW',
    type: 'sale',
    status: 'fulfilled',
    deleted: false,
    version: 1,
    updatedAt: '2026-09-30T12:00:00Z',
    data: {
      shipping: { value: 30, deliveryMethod: 'pickup' },
      customerData: {
        fullAddress: JSON.stringify({
          street: 'RUA TESTE',
          number: '10',
          neighborhood: 'CENTRO',
          city: 'Curitiba',
          state: 'PR',
          cep: '80010000',
        }),
      },
      items: [
        {
          productId: 'P-1',
          quantity: 1,
          description: 'BALCÃO TESTE UNITÁRIO',
          unitPrice: 349,
          unitDiscount: 0,
          discountType: 'fixed',
        },
      ],
      payments: [{ method: 'Cartão de Crédito 10x', amount: 379 }],
    },
  },
  issuerProfile: {
    companyCnpj: '12345678000195',
    companyCRT: '1',
    companyUF: 'PR',
    companyName: 'EMPRESA TESTE UNITÁRIO',
    companyIE: '1234567890',
    companyLogradouro: 'RUA TESTE',
    companyNumero: '10',
    companyBairro: 'CENTRO',
    companyCMun: '4105805',
    companyXMun: 'COLOMBO',
    companyCEP: '83410270',
  },
  fiscalInputs: {
    products: { 'P-1': { ncm: '94036000' } },
    customer: {
      id: 'TEST_UNIT_CUSTOMER',
      fullName: 'CLIENTE TESTE UNITÁRIO',
      personType: 'PF',
      cpfCnpj: '12345678909',
      address: JSON.stringify({
        street: 'RUA TESTE',
        number: '10',
        neighborhood: 'CENTRO',
        city: 'Curitiba',
        state: 'PR',
        cep: '80010000',
      }),
    },
    contributionDecision: {
      scope: { models: ['55', '65'], operation: 'normal_sale', issuerCrt: '1' },
      pis: { cst: '99', base: 0, rate: 0, value: 0 },
      cofins: { cst: '99', base: 0, rate: 0, value: 0 },
      confirmedAt: '2026-09-01T00:00:00Z',
      confirmedBy: 'TEST_UNIT_APPROVED',
      productionApproved: false,
    },
  },
  emissionRequest: {
    id: 'f19b3e63-6f84-45ea-8c5f-39476d709a3d',
    environment: 2,
    finalConsumer: false,
    recipientIeIndicator: '1',
    recipientIe: '1234567890',
    itemFiscalSelections: {
      '1': { ncm: '94034000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
    },
  },
});

describe('pedido real no fluxo normal de homologação (fatos unitários controlados)', () => {
  beforeAll(() =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => [{ id: 4106902, nome: 'Curitiba' }] }))
    )
  );
  afterAll(() => vi.unstubAllGlobals());
  registerHmlNormalSalePaymentFeeCases({ makeFacts });
  registerServiceVoutroAndBillingCases({ makeFacts });
  registerEmissionModelAndCnpjCases({ makeFacts });
  registerHmlRecipientPresenceCases({ makeFacts });
  registerTotalsAndPisCofinsCases({ makeFacts });
});
