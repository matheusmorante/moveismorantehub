import { formatToBRDate } from '../../../shared/formatters';
import { formatAccessKey } from '../../nfeAccessKey';
import { escapeDanfeHtml } from '../danfeHtmlUtils';
import type { DanfeData } from '../danfe.types';
import {
  formatRecipientTaxId,
  normalizeRecipientTaxId,
} from '../../../../../../../shared-utils/recipientTaxId';
import { generateQrCodeSvg } from '../danfeNfceQrCode';
import {
  buildDanfeNfceA4ItemTable,
  formatDanfeNfceA4Currency as formatCurrency,
} from '../danfeNfceA4Presentation';
import { formatDocumentId, formatPostalCode, getDanfeLogoUrl } from './danfeNfceA4Validation';

export interface DanfeNfceA4ViewModel {
  isHomologacao: boolean;
  isContingency: boolean;
  emissionType: string;
  invoiceNumber: number;
  invoiceSeries: string;
  issuerName: string;
  issuerTaxId: string;
  issuerTaxIdLabel: 'CPF' | 'CNPJ';
  issuerIe: string;
  issuerFullAddress: string;
  issuerLogoUrl: string | null;
  issueDateTimeStr: string;
  hasNcm: boolean;
  hasCfop: boolean;
  itemColumnWidths: string[];
  itemsColumnCount: number;
  itemsHtml: string;
  totalItemsCount: number;
  productsTotal: string;
  discountTotal: string;
  freightTotal: string;
  insuranceTotal: string;
  otherExpenses: string;
  invoiceTotal: string;
  paymentsCount: number;
  paidTotalFormatted: string;
  paymentsHtml: string;
  changeHtml: string;
  estimatedTaxesText: string;
  displayedRecipientName: string;
  recipientTaxIdDisplay: string;
  recipientAddress: string;
  recipientMunicipality: string;
  recipientState: string;
  operationTypeLabel: string;
  qrSvg: string;
  formattedKey: string;
  sefazUrl: string;
  protocolText: string;
  protocolDate: string;
  complementaryInfo: string;
  taxAuthorityInfo: string;
}

/** Constrói os dados formatados do XML autorizado para renderização do DANFE NFC-e A4. */
export function buildDanfeNfceA4ViewModel(data: DanfeData): DanfeNfceA4ViewModel {
  const { fiscalDetails, protocolNumber, protocolDate, settings } = data;
  const { general, issuer } = fiscalDetails!;
  const isHomologacao = general.environment === '2';
  const isContingency = Boolean(general.emissionType && general.emissionType !== '1');
  const issuerComplement = issuer.complement || '';

  const addressParts: string[] = [];
  if (issuer.street) {
    addressParts.push(
      `${issuer.street}${issuer.number ? `, ${issuer.number}` : ''}${issuerComplement ? ` - ${issuerComplement}` : ''}`
    );
  }
  if (issuer.district) addressParts.push(issuer.district);
  if (issuer.municipality) addressParts.push(`${issuer.municipality} - ${issuer.state}`);
  if (issuer.postalCode) addressParts.push(`CEP: ${formatPostalCode(issuer.postalCode)}`);
  if (issuer.phone) addressParts.push(`Fone: ${issuer.phone}`);

  const issueDateRaw = fiscalDetails?.general.issueDate || '';
  const formattedIssueDate = formatToBRDate(issueDateRaw);
  const issueTime = issueDateRaw.match(/T(\d{2}:\d{2}(?::\d{2})?)/)?.[1] || '';

  const rawItems = fiscalDetails?.items || [];
  const itemTable = buildDanfeNfceA4ItemTable(rawItems);

  const payments = fiscalDetails?.payments || [];
  const paidTotal = payments.reduce((total, payment) => total + Number(payment.value || 0), 0);
  const paymentsHtml = payments
    .map(
      (payment) => `
      <tr>
        <td>${escapeDanfeHtml(payment.method)}</td>
        <td class="text-right font-bold">${formatCurrency(payment.value)}</td>
      </tr>
    `
    )
    .join('');

  const changeValue = fiscalDetails?.changeValue;
  const changeHtml =
    changeValue && Number(changeValue) > 0
      ? `
      <tr class="change-row">
        <td>Troco</td>
        <td class="text-right font-bold">${formatCurrency(changeValue)}</td>
      </tr>
    `
      : '';

  const estimatedTaxesEntry = fiscalDetails!.totals.find(
    (entry) => entry.label.toLowerCase() === 'tributos aproximados'
  );
  const recipientName = fiscalDetails?.recipient.name || 'Consumidor não identificado';
  const recipientTaxId = fiscalDetails?.recipient.taxId || '';
  const normalizedRecipientName = recipientName.trim().toLocaleLowerCase('pt-BR');
  const isConsumerIdentified = Boolean(
    recipientTaxId ||
      (normalizedRecipientName &&
        normalizedRecipientName !== 'consumidor não identificado' &&
        normalizedRecipientName !== 'consumidor nao identificado' &&
        normalizedRecipientName !== 'consumidor final')
  );
  const recipient = fiscalDetails?.recipient;
  const recipientAddressParts: string[] = [];
  if (recipient?.street) {
    recipientAddressParts.push(
      `${recipient.street}${recipient.number ? `, ${recipient.number}` : ''}${recipient.complement ? ` - ${recipient.complement}` : ''}`
    );
  }
  if (recipient?.district) recipientAddressParts.push(recipient.district);
  if (recipient?.postalCode) {
    recipientAddressParts.push(`CEP: ${formatPostalCode(recipient.postalCode)}`);
  }

  return {
    isHomologacao,
    isContingency,
    emissionType: general.emissionType || '',
    invoiceNumber: Number(general.number),
    invoiceSeries: general.series,
    issuerName: issuer.name,
    issuerTaxId: formatRecipientTaxId(issuer.taxId),
    issuerTaxIdLabel: normalizeRecipientTaxId(issuer.taxId).length === 11 ? 'CPF' : 'CNPJ',
    issuerIe: issuer.stateRegistration.trim(),
    issuerFullAddress: addressParts.join(' · '),
    issuerLogoUrl: getDanfeLogoUrl(settings.companyDanfeLogoUrl),
    issueDateTimeStr: issueTime ? `${formattedIssueDate} às ${issueTime}` : formattedIssueDate,
    hasNcm: itemTable.hasNcm,
    hasCfop: itemTable.hasCfop,
    itemColumnWidths: itemTable.itemColumnWidths,
    itemsColumnCount: itemTable.itemsColumnCount,
    itemsHtml: itemTable.itemsHtml,
    totalItemsCount: rawItems.length,
    productsTotal: fiscalDetails!.summary.products || '',
    discountTotal: fiscalDetails?.summary.discount || '',
    freightTotal: fiscalDetails?.summary.freight || '',
    insuranceTotal: fiscalDetails?.summary.insurance || '',
    otherExpenses: fiscalDetails?.summary.otherExpenses || '',
    invoiceTotal: general.total,
    paymentsCount: payments.length,
    paidTotalFormatted: formatCurrency(paidTotal.toFixed(2)),
    paymentsHtml,
    changeHtml,
    estimatedTaxesText: estimatedTaxesEntry
      ? `Informação dos Tributos Totais Incidentes (Lei Federal 12.741/2012): ${formatCurrency(estimatedTaxesEntry.value)}`
      : '',
    displayedRecipientName: isConsumerIdentified ? recipientName : 'Consumidor não identificado',
    recipientTaxIdDisplay:
      isConsumerIdentified && recipientTaxId ? formatDocumentId(recipientTaxId) : '—',
    recipientAddress: recipientAddressParts.join(' · '),
    recipientMunicipality: recipient?.municipality || '',
    recipientState: recipient?.state || '',
    operationTypeLabel:
      general.operationType === '0'
        ? '0 - Entrada'
        : general.operationType === '1'
          ? '1 - Saída'
          : '',
    qrSvg: generateQrCodeSvg(general.qrCode || '') || '',
    formattedKey: formatAccessKey(general.accessKey || ''),
    sefazUrl: general.consultationUrl || '',
    protocolText: protocolNumber
      ? escapeDanfeHtml(protocolNumber)
      : isContingency
        ? 'Autorização pendente de processamento'
        : 'Não informado no XML de autorização',
    protocolDate: protocolDate || 'Não informado',
    complementaryInfo: general.additionalInfo || '',
    taxAuthorityInfo: general.taxAuthorityInfo || '',
  };
}
