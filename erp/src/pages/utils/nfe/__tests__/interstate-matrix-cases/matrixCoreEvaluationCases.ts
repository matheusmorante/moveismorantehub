import { expect, it, vi } from 'vitest';
import { resolveFiscalDocument } from '../../../../../../../api/nfe/fiscalSnapshot';
import {
  hasApprovedInterstateOutboundRoute,
  INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES,
  resolveInterstateOutboundFiscalMatrix,
  resolveInterstateStRole,
} from '../../../../../../../api/nfe/interstateOutboundFiscalMatrix';
import { createNormalSaleRuleSet } from '../../../../../../../api/nfe/normalSaleRuleSet';
import { resolveFiscalCfopOrderScope } from '../../../../../../../shared-utils/fiscalCfopModel';
import { makeInterstateFacts } from '../fixtures/fiscalCfopMatrix.fixtures';
import {
  anyDestinationRule,
  completeRule,
  facts,
  genericRule,
  interstateEmissionFacts,
} from './interstateMatrixFixtures';

export function registerMatrixCoreEvaluationCases() {
  it('mantém somente as seis famílias gerais, sem aprovação fiscal interestadual', () => {
    expect(INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES).toHaveLength(6);
    expect(
      INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.filter((rule) => rule.status === 'APPROVED')
    ).toHaveLength(0);
    expect(
      INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.filter((rule) => rule.status === 'BLOCKED')
    ).toHaveLength(1);
    expect(
      INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.filter((rule) => rule.status === 'DRAFT')
    ).toHaveLength(5);

    const generalFamilies = INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.filter(
      (rule) => rule.id.endsWith('-BASE') && rule.candidateCfops.length > 0
    );
    expect(generalFamilies).toHaveLength(5);
    expect(generalFamilies.every((rule) => rule.status === 'DRAFT')).toBe(true);
    expect(generalFamilies.every((rule) => rule.pendingReview.length > 0)).toBe(true);
    expect(generalFamilies.map((rule) => rule.treatment.csosn)).toEqual([
      '103',
      '103',
      '103',
      '103',
      '103',
    ]);
    expect(generalFamilies.every((rule) => rule.criteria.destinationUf === null)).toBe(true);
    expect(
      generalFamilies.every((rule) =>
        rule.pendingReview.some((item) => item.includes('sem override por estado'))
      )
    ).toBe(true);
    expect(
      generalFamilies.every(
        (rule) =>
          !rule.approvedBy &&
          !rule.approvedAt &&
          !rule.effectiveFrom &&
          !rule.reviewedWildcards?.length &&
          !rule.xmlEvidence &&
          !rule.testEvidence
      )
    ).toBe(true);

    const expectedIds = [
      'INTERSTATE-TAXPAYER-NONFINAL-BASE',
      'INTERSTATE-TAXPAYER-FINAL-BASE',
      'INTERSTATE-EXEMPT-NONFINAL-BASE',
      'INTERSTATE-EXEMPT-FINAL-BASE',
      'INTERSTATE-NONTAXPAYER-FINAL-BASE',
      'INTERSTATE-NONTAXPAYER-NONFINAL-BASE',
    ];
    expect(INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.map((r) => r.id)).toEqual(expectedIds);
    expect(hasApprovedInterstateOutboundRoute(facts)).toBe(false);
  });

  it('bloqueia operação com ST não configurada (INTERSTATE_ST_RULE_NOT_CONFIGURED)', () => {
    const withSt = { ...facts, hasSt: true, stRole: 'SUBSTITUTE' as const };
    expect(resolveInterstateOutboundFiscalMatrix(withSt)).toMatchObject({
      status: 'not_approved',
      code: 'INTERSTATE_ST_RULE_NOT_CONFIGURED',
      reason: expect.stringContaining('Substituição Tributária interestadual'),
    });
  });

  it('bloqueia quando faltam fatos obrigatórios do perfil fiscal', () => {
    const incomplete = { ...facts, recipientIeStatus: undefined };
    expect(resolveInterstateOutboundFiscalMatrix(incomplete)).toMatchObject({
      status: 'not_approved',
      code: 'INTERSTATE_TAX_PROFILE_INCOMPLETE',
      missingFacts: expect.arrayContaining(['recipientIeStatus']),
    });
  });

  it('não interpreta hasSt ausente como false', () => {
    const withoutSt = { ...facts };
    delete withoutSt.hasSt;
    expect(resolveInterstateOutboundFiscalMatrix(withoutSt)).toMatchObject({
      status: 'not_approved',
      code: 'INTERSTATE_TAX_PROFILE_INCOMPLETE',
      missingFacts: expect.arrayContaining(['hasSt']),
      reason: expect.stringContaining('CEST vazio ou ausente'),
    });
    expect(
      resolveInterstateOutboundFiscalMatrix({
        ...facts,
        hasSt: undefined,
      })
    ).toMatchObject({ status: 'not_approved', missingFacts: expect.arrayContaining(['hasSt']) });
  });

  it('o resolvedor ST também preserva estado desconhecido quando hasSt não foi informado', () => {
    expect(
      resolveInterstateStRole({
        ncm: '85165000',
        issuerUf: 'PR',
        destinationUf: 'SC',
      })
    ).toMatchObject({
      role: null,
      isSt: null,
      status: 'UNCONFIGURED',
      errorCode: 'INTERSTATE_TAX_PROFILE_INCOMPLETE',
    });
  });

  it('não infere papel de substituído apenas de hasSt=true ou CST 500', () => {
    for (const context of [{ hasSt: true }, { catalogCst: '500' }, { itemFiscalCst: '500' }])
      expect(
        resolveInterstateStRole({
          ...context,
          ncm: '85165000',
          issuerUf: 'PR',
          destinationUf: 'SC',
        })
      ).toMatchObject({
        role: null,
        isSt: null,
        status: 'UNCONFIGURED',
        errorCode: 'INTERSTATE_TAX_PROFILE_INCOMPLETE',
        reason: expect.stringContaining('papel do emitente'),
      });
  });

  it('só permite resolução sintética com regra APPROVED completa e sem conflito', () => {
    expect(hasApprovedInterstateOutboundRoute(facts, [completeRule()])).toBe(true);
    expect(resolveInterstateOutboundFiscalMatrix(facts, [completeRule()])).toMatchObject({
      status: 'approved',
      rule: { id: 'APPROVED-TEST' },
    });
    expect(
      resolveInterstateOutboundFiscalMatrix(facts, [completeRule(), completeRule('DUPLICATE')])
    ).toMatchObject({
      status: 'ambiguous',
      code: 'HML_INTERSTATE_MATRIX_AMBIGUOUS',
    });
  });

  it('rejeita registro APPROVED incompleto em vez de usar seus valores parciais', () => {
    const incomplete = completeRule('INCOMPLETE');
    incomplete.treatment.difal.applicable = null;
    expect(resolveInterstateOutboundFiscalMatrix(facts, [incomplete])).toMatchObject({
      status: 'invalid_approved_rule',
      code: 'HML_INTERSTATE_MATRIX_INVALID',
    });
  });

  it('retorna o tratamento fiscal completo da regra sem recalcular CSOSN ou grupo de ICMS', () => {
    const rule = completeRule('COMPLETE-TREATMENT-TEST');
    rule.criteria.allowsIcmsCredit = false;
    rule.treatment.csosn = '103';
    const result = resolveInterstateOutboundFiscalMatrix({ ...facts, allowsIcmsCredit: false }, [
      rule,
    ]);

    expect(result).toMatchObject({ status: 'approved', ruleId: rule.id });
    if (result.status === 'approved') expect(result.treatment).toEqual(rule.treatment);
  });

  it('separa validação técnica de indIEDest=2 da aprovação do tratamento tributário', () => {
    // SC não consta na lista de UFs bloqueadas pela RV 805, mas a família tributária segue DRAFT.
    const resultSc = resolveInterstateOutboundFiscalMatrix({
      ...facts,
      destinationUf: 'SC',
      recipientIeStatus: 'exempt',
      finalConsumer: false,
    });
    expect(resultSc).toMatchObject({
      status: 'not_approved',
      matchingDraftRuleIds: ['INTERSTATE-EXEMPT-NONFINAL-BASE'],
    });

    // SP NÃO aceita isento em operação interestadual (RV 805 / E16a-30)
    const resultSp = resolveInterstateOutboundFiscalMatrix({
      ...facts,
      destinationUf: 'SP',
      recipientIeStatus: 'exempt',
      finalConsumer: false,
    });
    expect(resultSp).toMatchObject({
      status: 'not_approved',
      code: 'INTERSTATE_EXEMPT_IE_NOT_ALLOWED',
      reason: expect.stringContaining('não permite destinatário como contribuinte isento'),
    });
  });

  it('bloqueia não contribuinte não final pela RV 696 (BLOCKED)', () => {
    const input = { ...facts, recipientIeStatus: 'non_taxpayer' as const, finalConsumer: false };
    expect(resolveInterstateOutboundFiscalMatrix(input)).toMatchObject({
      status: 'not_approved',
      code: 'INTERSTATE_RULE_INVALID_COMBINATION',
      reason: expect.stringContaining('696'),
    });
  });
  it('uma regra APPROVED mais específica pode vencer um DRAFT mais amplo', () => {
    const broadDraft = anyDestinationRule();
    broadDraft.status = 'DRAFT';
    broadDraft.priority = 999;
    broadDraft.pendingReview = ['DRAFT amplo de teste'];
    const specificApproved = completeRule('APPROVED-SPECIFIC');
    specificApproved.priority = 1;

    expect(
      resolveInterstateOutboundFiscalMatrix(facts, [broadDraft, specificApproved])
    ).toMatchObject({ status: 'approved', ruleId: specificApproved.id });
  });

  it('PR→RS para PJ contribuinte continua bloqueado enquanto a família geral estiver DRAFT', () => {
    const input = {
      ...facts,
      destinationUf: 'RS',
      recipientIeStatus: 'taxpayer' as const,
      finalConsumer: false,
    };
    expect(
      resolveFiscalCfopOrderScope({
        issuerUf: 'PR',
        deliveryMethod: 'delivery',
        shipping: { useCustomerAddress: false, deliveryAddress: { state: 'RS' } },
        customerAddress: { state: 'PR' },
      })
    ).toMatchObject({ scope: 'interstate', destination: '2' });
    expect(resolveInterstateOutboundFiscalMatrix(input)).toMatchObject({
      status: 'not_approved',
      matchingDraftRuleIds: ['INTERSTATE-TAXPAYER-NONFINAL-BASE'],
    });
  });

  it('PR→SC usa a mesma família geral DRAFT, sem regra de destino específica', () => {
    const result = resolveInterstateOutboundFiscalMatrix(facts);
    expect(result).toMatchObject({
      status: 'not_approved',
      matchingDraftRuleIds: ['INTERSTATE-TAXPAYER-FINAL-BASE'],
    });
    expect(INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES.some((rule) => rule.id.includes('PR-SC'))).toBe(
      false
    );
  });

}
