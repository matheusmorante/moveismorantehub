import type Order from '@/pages/types/order.type';
import { fiscalPresence } from '../../../../../../../../shared-utils/fiscalDocumentModel';
import type { DeliveryMethod } from '../../../../../../../../shared-utils/fiscalTransportModel';
import { isValidRecipientTaxId } from '../../../../../../../../shared-utils/recipientTaxId';

function recipientDocumentStatus(value?: string) {
  if (!value?.trim()) return 'Ausente';
  return isValidRecipientTaxId(value) ? 'Presente, válido' : 'Presente, inválido';
}

export function collectOrderSensitiveValues(order?: Order | null): string[] {
  return [
    order?.customerData?.fullName,
    order?.customerData?.phone,
    order?.customerData?.email,
    order?.customerData?.cpfCnpj,
    order?.customerData?.document,
    order?.customerData?.ie,
    order?.customerData?.rgIe,
    ...Object.values(order?.customerData?.fullAddress || {}).filter(
      (value): value is string => typeof value === 'string'
    ),
    ...(order?.customerData?.additionalContacts || []).flatMap((contact) => [
      contact.name,
      contact.phone,
    ]),
  ].filter((value): value is string => typeof value === 'string' && value.trim().length >= 3);
}

export function buildNfeModalFiscalEvidence(params: {
  selectedModel?: '55' | '65';
  invoiceTotal: number;
  deliveryMethod: DeliveryMethod;
  order: Order;
  hasTransport: boolean;
  customerPersonType?: 'PF' | 'PJ' | null;
  orderWithFiscalDraft?: Order | null;
  recipientTaxId: string;
  recipientRequirements: {
    supported: boolean;
    documentRequired?: boolean;
    reasonCodes?: string[];
  };
}) {
  const {
    selectedModel,
    invoiceTotal,
    deliveryMethod,
    order,
    hasTransport,
    customerPersonType,
    orderWithFiscalDraft,
    recipientTaxId,
    recipientRequirements,
  } = params;

  return {
    model: selectedModel,
    invoiceTotal,
    deliveryMethod,
    presence: selectedModel
      ? fiscalPresence(selectedModel, deliveryMethod, order.fiscalContext?.presence)
      : undefined,
    hasTransport,
    recipientPersonType:
      customerPersonType === 'PF' || customerPersonType === 'PJ'
        ? customerPersonType
        : 'Não identificado',
    customerRecipientDocumentStatus: recipientDocumentStatus(
      order.customerData?.cpfCnpj || order.customerData?.document
    ),
    draftRecipientDocumentStatus: recipientDocumentStatus(
      orderWithFiscalDraft?.nfeDraft?.['2']?.recipientTaxId ||
        orderWithFiscalDraft?.nfeDraft?.['1']?.recipientTaxId
    ),
    emissionRecipientDocumentStatus: recipientDocumentStatus(recipientTaxId),
    recipientDocumentRequirement: !selectedModel
      ? undefined
      : !recipientRequirements.supported
        ? 'Não determinada'
        : recipientRequirements.documentRequired
          ? 'Obrigatória'
          : 'Opcional',
    recipientRequirementReasons:
      selectedModel && recipientRequirements.supported
        ? recipientRequirements.reasonCodes
        : undefined,
  };
}
