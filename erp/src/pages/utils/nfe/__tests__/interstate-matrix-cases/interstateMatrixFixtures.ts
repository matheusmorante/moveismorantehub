import type {
  InterstateOutboundFiscalMatrixFacts,
  InterstateOutboundFiscalMatrixRule,
} from '../../../../../../../api/nfe/interstateOutboundFiscalMatrix';
import { makeInterstateFacts } from '../fixtures/fiscalCfopMatrix.fixtures';

export const facts: InterstateOutboundFiscalMatrixFacts = {
    environment: 2,
    model: '55',
    issuerRegime: '1',
    issuerUf: 'PR',
    destinationUf: 'SC',
    destinationScope: 'INTERSTATE',
    operationType: 'sale',
    purpose: '1',
    recipientPersonType: 'PJ',
    recipientIeStatus: 'taxpayer',
    finalConsumer: true,
    merchandiseOrigin: 'third_party',
    productOrigin: '0',
    ncm: '94035000',
    cest: '',
    hasSt: false,
    effectiveAt: '2026-10-06T12:00:00Z',
  };

export const completeRule = (id = 'APPROVED-TEST'): InterstateOutboundFiscalMatrixRule => ({
    id,
    normativeScope: 'NATIONAL',
    status: 'APPROVED',
    criteria: { ...facts },
    priority: 1,
    treatment: {
      cfop: '6102',
      csosn: '102',
      icms: {
        xmlGroup: 'ICMSSN102',
        framework: 'TEST',
        ratePercent: 0,
        baseMethod: 'TEST',
        reductionPercent: 0,
      },
      st: {
        responsibility: 'none',
        applicable: false,
        agreementOrProtocol: 'not_applicable',
        baseMethod: 'none',
        ratePercent: 0,
      },
      difal: {
        responsibility: 'none',
        applicable: false,
        internalRatePercent: 0,
        interstateRatePercent: 0,
        destinationSharePercent: 0,
      },
      fcp: { applicable: false, ratePercent: 0 },
      fcpSt: { applicable: false, ratePercent: 0 },
    },
    candidateCfops: [],
    pendingReview: [],
    sourceReferences: ['TEST_ONLY'],
    normativeSources: [{ id: 'TEST', scope: 'NATIONAL', url: 'TEST_ONLY' }],
    approvedBy: 'TEST_ONLY',
    approvedAt: '2026-10-01T00:00:00Z',
    effectiveFrom: '2026-10-01T00:00:00Z',
    xmlEvidence: 'TEST_ONLY: synthetic serializer coverage, not fiscal approval',
    testEvidence: 'TEST_ONLY: selector fixture',
  });

export const interstateEmissionFacts = (
    destinationUf: string,
    finalConsumer: boolean,
    recipientIeIndicator: '1' | '9'
  ) => {
    const cfop = recipientIeIndicator === '1' ? '6102' : '6108';
    const input = makeInterstateFacts({ recipientUf: destinationUf, cfop });
    input.capturedAt = facts.effectiveAt;
    input.emissionRequest.finalConsumer = finalConsumer;
    input.emissionRequest.recipientIeIndicator = recipientIeIndicator;
    input.emissionRequest.recipientTaxId = '11222333000181';
    if (recipientIeIndicator === '1') input.emissionRequest.recipientIe = '123456789';
    const customer = input.fiscalInputs!.customer as Record<string, unknown>;
    input.fiscalInputs!.customer = {
      ...customer,
      personType: 'PJ',
      cpfCnpj: '11222333000181',
      ieIndicator: recipientIeIndicator,
      ...(recipientIeIndicator === '1' ? { ie: '123456789' } : {}),
    };
    const products = input.fiscalInputs!.products as Record<string, Record<string, unknown>>;
    products['PROD-MOVEL-1'] = { ...products['PROD-MOVEL-1'], hasSt: false };
    input.order.data.fiscalContext = {
      recipientIeIndicator,
      acquisitionPurpose: finalConsumer ? 'use_consumption' : 'resale',
      finalConsumer,
      purpose: '1',
    };
    return input;
  };

export const genericRule = (): InterstateOutboundFiscalMatrixRule => {
    const rule = completeRule('GENERIC-TEST');
    delete rule.criteria.ncm;
    delete rule.criteria.cest;
    delete rule.criteria.effectiveAt;
    rule.reviewedWildcards = ['ncm', 'cest'];
    return rule;
  };

export const anyDestinationRule = (): InterstateOutboundFiscalMatrixRule => {
    const rule = genericRule();
    rule.criteria.destinationUf = null;
    rule.reviewedWildcards = [...rule.reviewedWildcards!, 'destinationUf'];
    return rule;
  };
