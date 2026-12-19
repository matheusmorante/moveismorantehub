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

export function registerMatrixRoutingCases() {
  it('mantém bloqueadas todas as 26 UFs de destino pela matriz geral sem APPROVED', () => {
    const interstateUfs = [
      'AC',
      'AL',
      'AP',
      'AM',
      'BA',
      'CE',
      'DF',
      'ES',
      'GO',
      'MA',
      'MT',
      'MS',
      'MG',
      'PA',
      'PB',
      'PE',
      'PI',
      'RJ',
      'RN',
      'RS',
      'RO',
      'RR',
      'SC',
      'SP',
      'SE',
      'TO',
    ];
    for (const destinationUf of interstateUfs) {
      const routeFacts = {
        ...facts,
        destinationUf,
        recipientIeStatus: 'taxpayer' as const,
        finalConsumer: false,
      };
      expect(hasApprovedInterstateOutboundRoute(routeFacts)).toBe(false);
      expect(resolveInterstateOutboundFiscalMatrix(routeFacts)).toMatchObject({
        status: 'not_approved',
        matchingDraftRuleIds: ['INTERSTATE-TAXPAYER-NONFINAL-BASE'],
      });
    }
  });

  it('bloqueia PR→SC antes de chamar o serializer quando nenhuma família está aprovada', async () => {
    const input = interstateEmissionFacts('SC', true, '1');
    const serializer = vi.fn();
    const prepareThenSerialize = async () => {
      const ruleSet = await createNormalSaleRuleSet(input);
      const resolved = resolveFiscalDocument(input, ruleSet);
      if (resolved.status !== 'ready') throw new Error(JSON.stringify(resolved.blockers));
      return serializer(resolved.document);
    };

    await expect(prepareThenSerialize()).rejects.toThrow('HML_INTERSTATE_MATRIX_NOT_APPROVED');
    expect(serializer).not.toHaveBeenCalled();
  });

  it.each([1, 2] as const)(
    'exige finalidade persistida antes da matriz no ambiente %s',
    async (environment) => {
      const input = interstateEmissionFacts('SC', true, '1');
      input.emissionRequest.environment = environment;
      delete (input.order.data.fiscalContext as Record<string, unknown>).acquisitionPurpose;
      await expect(createNormalSaleRuleSet(input)).rejects.toThrow('ACQUISITION_PURPOSE_REQUIRED');
    }
  );

  it.each([
    ['resale', true],
    ['use_consumption', false],
    ['fixed_asset', false],
  ])(
    'rejeita indFinal incompatível com finalidade %s persistida',
    async (acquisitionPurpose, finalConsumer) => {
      const input = interstateEmissionFacts('SC', finalConsumer as boolean, '1');
      (input.order.data.fiscalContext as Record<string, unknown>).acquisitionPurpose =
        acquisitionPurpose;
      await expect(createNormalSaleRuleSet(input)).rejects.toThrow('ACQUISITION_PURPOSE_MISMATCH');
    }
  );

  it('bloqueia cenário interestadual antes do serializer sem depender de um status tributário candidato', async () => {
    const input = interstateEmissionFacts('RS', false, '9');
    const serializer = vi.fn();
    const prepareThenSerialize = async () => {
      const ruleSet = await createNormalSaleRuleSet(input);
      const resolved = resolveFiscalDocument(input, ruleSet);
      if (resolved.status !== 'ready') throw new Error(JSON.stringify(resolved.blockers));
      return serializer(resolved.document);
    };

    await expect(prepareThenSerialize()).rejects.toThrow('HML_INTERSTATE_MATRIX_NOT_APPROVED');
    expect(serializer).not.toHaveBeenCalled();
  });

  it('mantém a família bloqueada mesmo se o usuário escolher um CSOSN candidato', async () => {
    const input = interstateEmissionFacts('RS', true, '1');
    input.emissionRequest.itemFiscalSelections!['1'].csosn = '103';
    const serializer = vi.fn();
    const prepareThenSerialize = async () => {
      const ruleSet = await createNormalSaleRuleSet(input);
      const resolved = resolveFiscalDocument(input, ruleSet);
      if (resolved.status !== 'ready') throw new Error(JSON.stringify(resolved.blockers));
      return serializer(resolved.document);
    };

    await expect(prepareThenSerialize()).rejects.toThrow('HML_INTERSTATE_MATRIX_NOT_APPROVED');
    expect(input.emissionRequest.itemFiscalSelections!['1'].csosn).toBe('103');
    expect(serializer).not.toHaveBeenCalled();
  });

  it('PR→PR segue interno e não casa com wildcard interestadual mesmo em fixture APPROVED', () => {
    const input = { ...facts, destinationUf: 'PR' };
    expect(
      resolveFiscalCfopOrderScope({
        issuerUf: 'PR',
        deliveryMethod: 'delivery',
        shipping: { useCustomerAddress: false, deliveryAddress: { state: 'PR' } },
        customerAddress: { state: 'SC' },
      })
    ).toMatchObject({ scope: 'internal', destination: '1' });
    expect(hasApprovedInterstateOutboundRoute(input, [anyDestinationRule()])).toBe(false);
    expect(resolveInterstateOutboundFiscalMatrix(input, [anyDestinationRule()])).toMatchObject({
      status: 'not_approved',
    });
  });

  it('retirada usa o estabelecimento ou endereço efetivo da retirada, não a UF cadastral', () => {
    const input = { issuerUf: 'PR', deliveryMethod: 'pickup', customerAddress: { state: 'SC' } };
    expect(resolveFiscalCfopOrderScope(input)).toMatchObject({
      scope: 'internal',
      operationUf: 'PR',
    });
    expect(
      resolveFiscalCfopOrderScope({ ...input, shipping: { pickupAddress: { state: 'RS' } } })
    ).toMatchObject({ scope: 'interstate', operationUf: 'RS' });
  });

  it.each(['EX', 'ZZ', '', 'PR'])(
    'wildcard só aceita destino brasileiro diferente da origem: %s',
    (destinationUf) => {
      expect(
        resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf }, [anyDestinationRule()])
      ).toMatchObject({ status: 'not_approved' });
      expect(
        hasApprovedInterstateOutboundRoute({ ...facts, destinationUf }, [anyDestinationRule()])
      ).toBe(false);
    }
  );

  it('mesma base sintética aceita todos os outros 26 destinos e não atende outra origem/finalidade/modelo', () => {
    const rule = anyDestinationRule();
    for (const destinationUf of [
      'AC',
      'AL',
      'AP',
      'AM',
      'BA',
      'CE',
      'DF',
      'ES',
      'GO',
      'MA',
      'MT',
      'MS',
      'MG',
      'PA',
      'PB',
      'PE',
      'PI',
      'RJ',
      'RN',
      'RS',
      'RO',
      'RR',
      'SC',
      'SP',
      'SE',
      'TO',
    ]) {
      expect(
        resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf }, [rule])
      ).toMatchObject({ status: 'approved', ruleId: rule.id });
      expect(hasApprovedInterstateOutboundRoute({ ...facts, destinationUf }, [rule])).toBe(true);
    }
    for (const change of [
      { issuerUf: 'SP' },
      { purpose: '4' as const },
      { model: '65' as const },
    ]) {
      expect(resolveInterstateOutboundFiscalMatrix({ ...facts, ...change }, [rule])).toMatchObject({
        status: 'not_approved',
      });
      expect(hasApprovedInterstateOutboundRoute({ ...facts, ...change }, [rule])).toBe(false);
    }
  });

  it('override sintético SC ganha somente em SC; SP e RS permanecem na regra geral', () => {
    const general = anyDestinationRule();
    general.priority = 999;
    const sc = genericRule();
    sc.id = 'INTERSTATE-SC-TEST';
    sc.normativeScope = 'DESTINATION_STATE';
    sc.normativeSources = [
      { id: 'SC-TEST', scope: 'DESTINATION_STATE', destinationUf: 'SC', url: 'TEST_SC' },
    ];
    sc.sourceReferences = ['TEST_SC'];
    for (const rules of [
      [general, sc],
      [sc, general],
    ]) {
      expect(resolveInterstateOutboundFiscalMatrix(facts, rules)).toMatchObject({
        status: 'approved',
        ruleId: sc.id,
        normativeSources: [
          expect.objectContaining({ scope: 'DESTINATION_STATE', destinationUf: 'SC' }),
        ],
      });
      for (const destinationUf of ['SP', 'RS'])
        expect(
          resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf }, rules)
        ).toMatchObject({ status: 'approved', ruleId: general.id });
    }
    expect(
      resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf: 'SP' }, [sc])
    ).toMatchObject({ status: 'not_approved' });
  });
}

export function registerMatrixApprovalAndValidityCases() {
  it('aprovação exige fontes classificadas e revisão explícita do wildcard geográfico', () => {
    const rule = anyDestinationRule();
    rule.normativeSources = [];
    expect(resolveInterstateOutboundFiscalMatrix(facts, [rule])).toMatchObject({
      status: 'invalid_approved_rule',
    });
    const unreviewed = anyDestinationRule();
    unreviewed.reviewedWildcards = ['ncm', 'cest'];
    expect(resolveInterstateOutboundFiscalMatrix(facts, [unreviewed])).toMatchObject({
      status: 'invalid_approved_rule',
    });
  });

  it('escopo e finalidade permanecem fatos obrigatórios sem inferência pela UF ou CFOP', () => {
    const result = resolveInterstateOutboundFiscalMatrix(
      { ...facts, destinationScope: undefined, purpose: undefined },
      [anyDestinationRule()]
    );
    expect(result).toMatchObject({
      status: 'not_approved',
      missingFacts: expect.arrayContaining(['destinationScope', 'purpose']),
    });
  });

  it('aceita fontes sintéticas de origem/par somente com seus vínculos explícitos', () => {
    const origin = anyDestinationRule();
    origin.normativeScope = 'ORIGIN_STATE';
    origin.normativeSources = [
      { id: 'PR-TEST', scope: 'ORIGIN_STATE', issuerUf: 'PR', url: 'TEST_ONLY' },
    ];
    expect(
      resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf: 'SP' }, [origin])
    ).toMatchObject({ status: 'approved' });
    const pair = genericRule();
    pair.normativeScope = 'ORIGIN_DESTINATION_PAIR';
    pair.normativeSources = [
      {
        id: 'PAIR-TEST',
        scope: 'ORIGIN_DESTINATION_PAIR',
        issuerUf: 'PR',
        destinationUf: 'SC',
        url: 'TEST_ONLY',
      },
    ];
    expect(resolveInterstateOutboundFiscalMatrix(facts, [pair])).toMatchObject({
      status: 'approved',
    });
    expect(
      resolveInterstateOutboundFiscalMatrix({ ...facts, destinationUf: 'RS' }, [pair])
    ).toMatchObject({ status: 'not_approved' });
  });

  it('seleciona NCM específico sobre genérico, devolvendo ID, motivo e fontes', () => {
    const generic = genericRule();
    generic.priority = 999;
    const specific = completeRule('NCM-TEST');
    expect(resolveInterstateOutboundFiscalMatrix(facts, [generic, specific])).toMatchObject({
      status: 'approved',
      ruleId: 'NCM-TEST',
      reason: expect.any(String),
      sources: ['TEST_ONLY'],
    });
    expect(resolveInterstateOutboundFiscalMatrix(facts, [specific, generic])).toMatchObject({
      status: 'approved',
      ruleId: 'NCM-TEST',
    });
  });

  it.each([{ effectiveFrom: '2026-10-07T00:00:00Z' }, { effectiveUntil: '2026-10-06T11:59:59Z' }])(
    'ignora regra específica fora da vigência antes de selecionar a genérica: %j',
    (validity) => {
      const specific = { ...completeRule('OUTSIDE-TEST'), ...validity };
      expect(resolveInterstateOutboundFiscalMatrix(facts, [specific, genericRule()])).toMatchObject(
        { status: 'approved', ruleId: 'GENERIC-TEST' }
      );
      expect(resolveInterstateOutboundFiscalMatrix(facts, [specific])).toMatchObject({
        status: 'not_approved',
        code: 'HML_INTERSTATE_MATRIX_NOT_APPROVED',
      });
    }
  );

  it('inclui ambos os instantes exatos da vigência e rejeita intervalos invertidos', () => {
    const rule = completeRule();
    delete rule.criteria.effectiveAt;
    rule.effectiveUntil = facts.effectiveAt;
    expect(
      resolveInterstateOutboundFiscalMatrix({ ...facts, effectiveAt: rule.effectiveFrom }, [rule])
    ).toMatchObject({ status: 'approved' });
    expect(resolveInterstateOutboundFiscalMatrix(facts, [rule])).toMatchObject({
      status: 'approved',
    });
    rule.effectiveUntil = '2026-09-01T00:00:00Z';
    expect(hasApprovedInterstateOutboundRoute(facts, [rule])).toBe(false);
  });

  it('empates genéricos bloqueiam e wildcard não revisado não amplia aprovação', () => {
    const generic = genericRule();
    expect(
      resolveInterstateOutboundFiscalMatrix(facts, [generic, { ...generic, id: 'TIE' }])
    ).toMatchObject({ status: 'ambiguous', ruleIds: ['GENERIC-TEST', 'TIE'] });
    generic.reviewedWildcards = [];
    expect(resolveInterstateOutboundFiscalMatrix(facts, [generic])).toMatchObject({
      status: 'invalid_approved_rule',
    });
  });

  it.each(['fcpSt', 'st', 'difal'] as const)(
    'não converte incidência desconhecida de %s em falso',
    (tax) => {
      const rule = completeRule();
      rule.treatment[tax].applicable = null;
      expect(resolveInterstateOutboundFiscalMatrix(facts, [rule])).toMatchObject({
        status: 'invalid_approved_rule',
      });
      expect(hasApprovedInterstateOutboundRoute(facts, [rule])).toBe(false);
    }
  );

  it('exige evidência de XML e testes antes de considerar APPROVED utilizável', () => {
    const rule = completeRule();
    delete rule.xmlEvidence;
    expect(resolveInterstateOutboundFiscalMatrix(facts, [rule])).toMatchObject({
      status: 'invalid_approved_rule',
    });
  });

}
