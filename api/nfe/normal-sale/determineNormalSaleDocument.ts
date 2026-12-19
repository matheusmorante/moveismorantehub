import {
  assertServiceFiscalCompositionReady,
  composeServiceFiscalValues,
} from '../../../erp/src/pages/utils/nfe/serviceFiscalComposition';
import { resolveFiscalCfopOrderScope } from '../../../shared-utils/fiscalCfopModel';
import { parseFiscalItemSelections } from '../../../shared-utils/fiscalItemSelections';
import {
  type DeliveryMethod,
  resolveFiscalScopeDeliveryMethod,
  resolveTransport,
  type TransportResponsible,
} from '../../../shared-utils/fiscalTransportModel';
import { normalizeRecipientTaxId } from '../../../shared-utils/recipientTaxId';
import type { FiscalAddress, FiscalDocument, FiscalSnapshotCandidate } from '../fiscalSnapshot';
import { determineNormalSaleItems } from './items';
import { resolveNormalSalePayments } from './payments';
import {
  composePaymentFeeVoutro,
  joinFiscalAdditionalInformation,
  resolvePaymentFeeRows,
} from './paymentFeeVoutro';
import { money, obj, required } from './values';

export type DetermineNormalSaleContext = {
  environment: 1 | 2;
  deliveryMethod: DeliveryMethod;
  customer: {
    cpfCnpj?: string | null;
    address?: unknown;
    fullName?: string | null;
  };
  ieIndicator: '1' | '2' | '9';
  recipientIe: string;
  personType: 'PF' | 'PJ' | undefined;
  recipientAddress: FiscalAddress | undefined;
  presence: '1' | '2' | '3' | '4' | '9';
  modelDecision: any;
  contribution: any;
  ruleSetVersion: string;
  code: string;
};

export function determineNormalSaleDocument(
  context: DetermineNormalSaleContext,
  snapshot: FiscalSnapshotCandidate,
  hash: string
): FiscalDocument {
  const {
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
  } = context;

  if (
    snapshot.emissionRequest.environment !== environment ||
    snapshot.order.deleted ||
    snapshot.order.type !== 'sale' ||
    ['draft', 'cancelled', 'cancelado'].includes(snapshot.order.status.toLowerCase())
  ) {
    throw new Error('Pedido não elegível para venda normal neste ambiente.');
  }

  const data = snapshot.order.data;
  const snapshotShipping = data.shipping ? obj(data.shipping) : {};
  const snapshotCustomer = data.customerData ? obj(data.customerData) : {};
  const snapshotPersistedDeliveryMethod = String(
    snapshotShipping.deliveryMethod || ''
  ) as DeliveryMethod;
  const snapshotFiscalDeliveryMethod = resolveFiscalScopeDeliveryMethod({
    orderDeliveryMethod: snapshotPersistedDeliveryMethod,
    hasTransport: snapshot.emissionRequest.hasTransport,
    transportResponsible: snapshot.emissionRequest.transportResponsible,
  });
  const snapshotFiscalShipping = {
    ...snapshotShipping,
    deliveryMethod: snapshotFiscalDeliveryMethod,
  };
  if (snapshotFiscalDeliveryMethod !== deliveryMethod) {
    throw new Error('Modalidade fiscal divergiu durante a captura do snapshot.');
  }
  const snapshotScope = resolveFiscalCfopOrderScope({
    issuerUf: String(snapshot.issuerProfile.companyUF || ''),
    deliveryMethod: snapshotFiscalDeliveryMethod,
    shipping: snapshotFiscalShipping,
    customerAddress:
      snapshotCustomer.fullAddress || snapshotCustomer.address || customer.address || undefined,
  });

  if (snapshotScope.destination === null) {
    throw new Error(snapshotScope.reason || 'Local físico da operação fiscal não identificado.');
  }

  const recipientCpfCnpj = normalizeRecipientTaxId(
    String(snapshot.emissionRequest.recipientTaxId ?? customer.cpfCnpj ?? '')
  );
  const items = data.items as Array<Record<string, any>>;
  const selections = parseFiscalItemSelections(snapshot.emissionRequest.itemFiscalSelections);
  const composition = composeServiceFiscalValues(items as any, modelDecision.model);

  const paymentFeeComposition = composePaymentFeeVoutro({
    snapshot,
    model: modelDecision.model,
    itemNetCents: composition.products.map((item) => item.vProdCents - item.vDescCents),
    paymentFees: resolvePaymentFeeRows(data),
  });

  assertServiceFiscalCompositionReady(composition);

  if (
    !composition.products.length ||
    Object.keys(selections).length !== composition.products.length
  ) {
    throw new Error('Campos confirmados não cobrem todos os produtos.');
  }

  for (const item of items) {
    if (
      typeof item.quantity !== 'number' ||
      item.quantity <= 0 ||
      !Number.isFinite(item.quantity)
    ) {
      throw new Error('Quantidade comercial inválida.');
    }
    money(item.unitPrice, 'Preço comercial', true);
    if (item.unitDiscount !== undefined) money(item.unitDiscount, 'Desconto comercial');
    if (item.unitDiscount && !['fixed', 'percentage'].includes(item.discountType)) {
      throw new Error('Tipo de desconto ausente ou não suportado.');
    }
    if (
      (item.discountType === 'percentage' && item.unitDiscount > 100) ||
      (item.discountType === 'fixed' && item.unitDiscount > item.unitPrice)
    ) {
      throw new Error('Desconto excede o preço comercial.');
    }
  }

  const shipping = data.shipping ? obj(data.shipping) : {};
  const freight = money(shipping.value ?? 0, 'Frete comercial');
  const isNonTaxpayerInterstate = snapshotScope.scope === 'interstate' && ieIndicator === '9';
  const expectedCfop =
    snapshotScope.scope === 'internal' ? '5102' : isNonTaxpayerInterstate ? '6108' : '6102';

  const { traces, determinedItems, products, discount, invoice } = determineNormalSaleItems({
    snapshot,
    composition,
    selections,
    expectedCfop,
    isNonTaxpayerInterstate,
    snapshotScope,
    contribution,
    modelDecision,
    ruleSetVersion,
    code,
    freight,
    paymentFeeTotalCents: paymentFeeComposition.totalFeeCents,
    paymentFeeItemCents: paymentFeeComposition.itemFeeCents,
  });

  const { payments, payment, billingInstallments } = resolveNormalSalePayments({
    snapshot,
    data,
    shipping,
    modelDecision,
    traces,
    invoice,
    feeCentsByPayment: paymentFeeComposition.feeCentsByPayment,
  });

  const issuer = snapshot.issuerProfile;
  const issuerAddress: FiscalAddress = {
    street: required(issuer.companyLogradouro, 'Logradouro emitente'),
    number: required(issuer.companyNumero, 'Número emitente'),
    district: required(issuer.companyBairro, 'Bairro emitente'),
    municipalityCode: required(issuer.companyCMun, 'IBGE emitente'),
    municipality: required(issuer.companyXMun, 'Município emitente'),
    uf: required(issuer.companyUF, 'UF emitente'),
    postalCode: required(issuer.companyCEP, 'CEP emitente').replace(/\D/g, ''),
  };

  const effectiveTransporter = snapshot.emissionRequest.transporter || shipping.transporter;
  const rawResponsible: TransportResponsible | undefined =
    snapshot.emissionRequest.transportResponsible ||
    (snapshot.emissionRequest.deliveryByIssuer === true
      ? 'OWN_COMPANY'
      : snapshot.emissionRequest.deliveryByIssuer === false && effectiveTransporter
        ? 'THIRD_PARTY'
        : undefined);

  const resolvedTransport = resolveTransport({
    fiscalModel: modelDecision.model,
    deliveryMethod,
    hasTransport: snapshot.emissionRequest.hasTransport,
    transportResponsible: rawResponsible,
    freightContractResponsible: snapshot.emissionRequest.freightContractResponsible,
  });

  const resolvedTransporter =
    resolvedTransport.isEmitterTransporter && modelDecision.model === '55'
      ? {
          cnpj: normalizeRecipientTaxId(String(issuer.companyCnpj || '')),
          name: String(issuer.companyName || ''),
          ie: String(issuer.companyIE || '').replace(/\D/g, ''),
          city: issuerAddress.municipality,
          uf: issuerAddress.uf,
        }
      : resolvedTransport.requiresTransporterData && effectiveTransporter
        ? effectiveTransporter
        : undefined;
  const additionalInformation = joinFiscalAdditionalInformation(
    composition.additionalInformation,
    paymentFeeComposition.additionalInformation
  );

  return {
    snapshotHash: hash,
    ruleSetVersion,
    model: modelDecision.model,
    modelDecision,
    environment: snapshot.emissionRequest.environment,
    issuer: {
      cnpj: normalizeRecipientTaxId(required(issuer.companyCnpj, 'CNPJ emitente')),
      name: required(issuer.companyName, 'Razão social'),
      ie: required(issuer.companyIE, 'IE emitente').replace(/\D/g, ''),
      crt: '1',
      municipalityCode: issuerAddress.municipalityCode,
      address: issuerAddress,
    },
    recipient: {
      name: customer.fullName || 'CONSUMIDOR FINAL',
      cpfCnpj: recipientCpfCnpj,
      ...(personType ? { personType } : {}),
      ieIndicator,
      ...(ieIndicator === '1'
        ? { ie: required(recipientIe, 'IE destinatário').replace(/\D/g, '') }
        : {}),
      address: recipientAddress,
    },
    operation: {
      natureOfOperation: 'VENDA DE MERCADORIA',
      direction: 'outbound',
      purpose: '1',
      destination: snapshotScope.destination || '1',
      presence,
      finalConsumer: modelDecision.finalConsumer ? '1' : '0',
      freightMode: resolvedTransport.modFrete,
      ...(resolvedTransporter ? { transporter: resolvedTransporter } : {}),
    },
    items: determinedItems,
    payments,
    ...(additionalInformation ? { additionalInformation } : {}),
    ...(billingInstallments?.length ? { billingInstallments } : {}),
    decisions: traces,
    totals: {
      icmsBase: 0,
      products: products / 100,
      discount: discount / 100,
      freight: freight / 100,
      insurance: 0,
      otherExpenses: (composition.vOutroCents + paymentFeeComposition.totalFeeCents) / 100,
      icms: 0,
      icmsExempt: 0,
      fcp: 0,
      icmsStBase: 0,
      icmsSt: 0,
      fcpSt: 0,
      fcpStRetained: 0,
      ii: 0,
      ipi: 0,
      ipiReturned: 0,
      pis: 0,
      cofins: 0,
      invoice: invoice / 100,
      payment: payment / 100,
      change: 0,
    },
  };
}
