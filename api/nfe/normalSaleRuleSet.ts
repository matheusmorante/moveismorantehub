import {
  assertServiceFiscalCompositionReady,
  composeServiceFiscalValues,
  getItemNetCents,
} from '../../erp/src/pages/utils/nfe/serviceFiscalComposition';
import { resolveFiscalCfopOrderScope } from '../../shared-utils/fiscalCfopModel';
import {
  decideFiscalRecipientRequirements,
  fiscalPresence,
  getFiscalRecipientAddress,
  resolveOrderFiscalModel,
} from '../../shared-utils/fiscalDocumentModel';
import {
  type DeliveryMethod,
  resolveEffectiveFiscalDeliveryMethod,
  resolveFiscalScopeDeliveryMethod,
} from '../../shared-utils/fiscalTransportModel';
import { normalizeRecipientTaxId } from '../../shared-utils/recipientTaxId';
import type { ApprovedFiscalRuleSet } from './fiscalCore';
import type { FiscalDocument, FiscalSnapshotCandidate } from './fiscalSnapshot';
import { NORMAL_SALE_RULESET_VERSION } from './normal-sale/constants';
import { determineNormalSaleDocument } from './normal-sale/determineNormalSaleDocument';
import {
  resolveInterstateFinalConsumer,
  validateInterstateNormalSaleMatrix,
} from './normal-sale/interstateValidation';
import { composePaymentFeeVoutro, resolvePaymentFeeRows } from './normal-sale/paymentFeeVoutro';
import {
  resolveNormalSaleCustomer,
  resolveNormalSaleRecipientAddress,
  resolveRecipientIeContext,
  validateNormalSaleRecipientRequirements,
} from './normal-sale/recipientScope';
import { money, obj } from './normal-sale/values';
import { resolveNormalSaleContribution } from './simplesNormalSaleContribution';

export { loadNormalSaleInputs } from './normal-sale/inputLoader';
export { NORMAL_SALE_RULESET_VERSION };

export async function createNormalSaleRuleSet(
  facts: FiscalSnapshotCandidate,
  ruleSetVersion = NORMAL_SALE_RULESET_VERSION
): Promise<ApprovedFiscalRuleSet> {
  const environment = facts.emissionRequest.environment;
  if (environment !== 1 && environment !== 2) throw new Error('Ambiente fiscal inválido.');

  const inputs = obj(facts.fiscalInputs);
  const orderData = facts.order.data;
  const paymentFees = resolvePaymentFeeRows(orderData);
  const contextData = orderData.fiscalContext ? obj(orderData.fiscalContext) : {};
  const shippingData = orderData.shipping ? obj(orderData.shipping) : {};

  if (!['delivery', 'pickup'].includes(String(shippingData.deliveryMethod || ''))) {
    throw new Error(
      'Modalidade atual do pedido ausente ou inválida; confirme entrega ou retirada.'
    );
  }

  const persistedDeliveryMethod = shippingData.deliveryMethod as DeliveryMethod;
  const fiscalDeliveryMethod = resolveFiscalScopeDeliveryMethod({
    orderDeliveryMethod: persistedDeliveryMethod,
    hasTransport: facts.emissionRequest.hasTransport,
    transportResponsible: facts.emissionRequest.transportResponsible,
  });
  const fiscalShippingData = {
    ...shippingData,
    deliveryMethod: fiscalDeliveryMethod,
  };
  const fiscalOrderData = {
    ...orderData,
    shipping: fiscalShippingData,
  };

  const customer = resolveNormalSaleCustomer(orderData, inputs);
  const { ieIndicator, recipientIe } = resolveRecipientIeContext(facts, customer, contextData);

  const address = getFiscalRecipientAddress({
    ...fiscalOrderData,
    customerData: { ...obj(orderData.customerData || {}), fullAddress: customer.address },
  });

  const operationScope = resolveFiscalCfopOrderScope({
    issuerUf: String(facts.issuerProfile.companyUF || ''),
    deliveryMethod: fiscalDeliveryMethod,
    shipping: fiscalShippingData,
    customerAddress: customer.address,
  });

  if (operationScope.destination === null) {
    throw new Error(operationScope.reason || 'Local físico da operação fiscal não identificado.');
  }
  if (operationScope.scope === 'foreign') {
    throw new Error('Operação com exterior exige matriz fiscal específica aprovada.');
  }

  const finalConsumer = resolveInterstateFinalConsumer(
    operationScope,
    contextData,
    facts.emissionRequest.finalConsumer
  );

  const modelSelectionTotal =
    (orderData.items as any[]).reduce((sum, item) => sum + getItemNetCents(item), 0) +
    money(shippingData.value ?? 0, 'Frete comercial') +
    paymentFees.totalFeeCents;

  const decisionOrder = {
    ...fiscalOrderData,
    orderType: facts.order.type,
    paymentsSummary: { totalOrderValue: modelSelectionTotal / 100 },
    items: (orderData.items as Array<Record<string, any>>)
      .filter((item) => item.itemType !== 'service')
      .map((item, index) => ({
        ...item,
        fiscal: {
          ...item.fiscal,
          cfop:
            facts.emissionRequest.itemFiscalSelections?.[String(index + 1)]?.cfop ||
            item.fiscal?.cfop,
        },
      })),
  };

  const modelDecision = resolveOrderFiscalModel(decisionOrder, {
    issuerUf: String(facts.issuerProfile.companyUF || ''),
    finalConsumer,
    recipientAddress: address,
  });

  if (modelDecision.status !== 'ready') throw new Error(modelDecision.reason);
  if (
    modelDecision.reasons.some(
      (reason) =>
        ![
          'RETAIL_FINAL_CONSUMER_IN_STATE',
          'INTERSTATE_OPERATION',
          'RESALE',
          'VALUE_LIMIT',
        ].includes(reason) &&
        !(
          reason === 'OTHER_FISCAL_REQUIREMENT' &&
          (ieIndicator === '1' || contextData.otherFiscalRequirement === true)
        )
    )
  ) {
    throw new Error(
      `${modelDecision.reason} Esta operação exige matriz tributária específica aprovada.`
    );
  }

  const initialComposition = composeServiceFiscalValues(
    orderData.items as any,
    modelDecision.model
  );
  assertServiceFiscalCompositionReady(initialComposition);
  const modelTotal =
    initialComposition.products.reduce((sum, item) => sum + item.vProdCents - item.vDescCents, 0) +
    initialComposition.vOutroCents +
    paymentFees.totalFeeCents +
    money(shippingData.value ?? 0, 'Frete comercial');
  composePaymentFeeVoutro({
    snapshot: facts,
    model: modelDecision.model,
    itemNetCents: initialComposition.products.map((item) => item.vProdCents - item.vDescCents),
    paymentFees,
  });

  const deliveryMethod = resolveEffectiveFiscalDeliveryMethod({
    fiscalModel: modelDecision.model,
    orderDeliveryMethod: persistedDeliveryMethod,
    hasTransport: facts.emissionRequest.hasTransport,
    transportResponsible: facts.emissionRequest.transportResponsible,
  });
  if (deliveryMethod !== fiscalDeliveryMethod) {
    throw new Error('Modalidade fiscal de entrega divergiu do escopo geográfico da operação.');
  }

  validateInterstateNormalSaleMatrix({
    facts,
    operationScope,
    modelDecision,
    initialComposition,
    customer,
    ieIndicator,
    finalConsumer,
    ruleSetVersion,
  });

  const contribution = resolveNormalSaleContribution(inputs, modelDecision.model);
  const issuerCnpj = normalizeRecipientTaxId(String(facts.issuerProfile.companyCnpj || ''));
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(issuerCnpj)) throw new Error('CNPJ do emitente inválido.');
  if (facts.issuerProfile.companyCRT !== '1' || facts.issuerProfile.companyUF !== 'PR') {
    throw new Error('Regra de venda normal exige emitente Simples Nacional no Paraná.');
  }

  const cpfCnpj = normalizeRecipientTaxId(
    String(facts.emissionRequest.recipientTaxId ?? customer.cpfCnpj ?? '')
  );
  const personType =
    customer.personType === 'PF' || customer.personType === 'PJ' ? customer.personType : undefined;
  const presence = fiscalPresence(modelDecision.model, deliveryMethod, contextData.presence);

  const requirements = decideFiscalRecipientRequirements({
    model: modelDecision.model,
    presence,
    total: modelTotal / 100,
    personType,
    recipientTaxId: cpfCnpj,
    operationScope: 'NORMAL_DOMESTIC_SALE',
  });

  const { recipientAddress, municipalityCode: code } = await resolveNormalSaleRecipientAddress({
    address,
    requirements,
    issuerProfile: facts.issuerProfile,
  });

  validateNormalSaleRecipientRequirements({
    requirements,
    model: modelDecision.model,
    cpfCnpj,
    personType,
    ieIndicator,
    recipientIe,
    finalConsumer: modelDecision.finalConsumer,
    facts,
    shippingData,
    operationDestination: operationScope.destination,
  });

  return {
    version: ruleSetVersion,
    approvedBy: contribution.confirmedBy,
    approvedAt: contribution.confirmedAt,
    effectiveFrom: contribution.confirmedAt,
    issuerCnpj,
    determine: (snapshot: FiscalSnapshotCandidate, hash: string): FiscalDocument =>
      determineNormalSaleDocument(
        {
          environment,
          deliveryMethod,
          customer,
          ieIndicator,
          recipientIe,
          personType,
          recipientAddress,
          presence,
          modelDecision,
          contribution,
          ruleSetVersion,
          code,
        },
        snapshot,
        hash
      ),
  };
}
