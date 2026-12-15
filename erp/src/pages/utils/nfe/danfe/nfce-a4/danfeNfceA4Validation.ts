import type { DanfeData } from '../danfe.types';
import { escapeDanfeHtml } from '../danfeHtmlUtils';
import {
  ACCESS_KEY_PATTERN,
  hasValidAccessKeyDigit,
  normalizeFiscalIdentifier,
} from '../../../../../../../shared-utils/fiscalIdentifiers.js';
import {
  formatRecipientTaxId,
  isValidRecipientTaxId,
  normalizeRecipientTaxId,
} from '../../../../../../../shared-utils/recipientTaxId';
import { generateQrCodeSvg, getQrPayload } from '../danfeNfceQrCode';

const DEFAULT_DANFE_NFCE_LOGO_URL = '/images/logo-morante.svg';

/** Formata CPF ou CNPJ para exibição visual. */
export function formatDocumentId(doc: string | undefined): string {
  if (!doc) return 'Consumidor não identificado';
  return formatRecipientTaxId(doc);
}

/** Formata CEP (00000-000). */
export function formatPostalCode(cep: string | undefined): string {
  if (!cep) return '';
  const clean = cep.replace(/\D/g, '');
  if (clean.length === 8) {
    return clean.replace(/(\d{5})(\d{3})/, '$1-$2');
  }
  return escapeDanfeHtml(cep);
}

function isValidConsultationUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function getDanfeLogoUrl(value: string | undefined): string | null {
  if (value === undefined) return DEFAULT_DANFE_NFCE_LOGO_URL;
  const logoUrl = value?.trim();
  if (!logoUrl) return null;
  if (
    logoUrl.startsWith('/') &&
    !logoUrl.startsWith('//') &&
    !logoUrl.includes('..') &&
    !logoUrl.includes('\\')
  ) {
    return logoUrl;
  }
  try {
    const url = new URL(logoUrl);
    return url.protocol === 'https:' ? url.href : DEFAULT_DANFE_NFCE_LOGO_URL;
  } catch {
    return DEFAULT_DANFE_NFCE_LOGO_URL;
  }
}

export function canGenerateDanfeNfceQrCode(data: DanfeData): boolean {
  return getDanfeNfceA4UnavailableReason(data) === null;
}

/** Valida a identidade do XML autorizado e a chave/ambiente carregados no payload do QR Code. */
export function getDanfeNfceA4UnavailableReason(data: DanfeData): string | null {
  const fiscalDetails = data.fiscalDetails;
  if (!fiscalDetails) return 'O XML autorizado não está disponível para validar o DANFE A4.';

  const { general, issuer } = fiscalDetails;
  const xmlKey = normalizeFiscalIdentifier(general.accessKey);
  const documentKey = normalizeFiscalIdentifier(data.accessKey);
  if (
    data.model !== '65' ||
    !ACCESS_KEY_PATTERN.test(xmlKey) ||
    !hasValidAccessKeyDigit(xmlKey) ||
    xmlKey.slice(20, 22) !== '65'
  ) {
    return 'A chave de acesso do XML autorizado está ausente ou inválida.';
  }
  if (documentKey !== xmlKey) {
    return 'A chave de acesso do XML não corresponde ao documento selecionado.';
  }
  if (general.model !== '65' || String(general.environment) !== String(data.environment)) {
    return 'O XML autorizado não corresponde ao modelo e ambiente deste documento.';
  }
  if (!general.stateCode || xmlKey.slice(0, 2) !== general.stateCode) {
    return 'A chave de acesso não corresponde à UF do XML autorizado.';
  }
  const issueDate = general.issueDate.match(/^(\d{4})-(\d{2})/);
  if (!issueDate || xmlKey.slice(2, 6) !== `${issueDate[1].slice(2)}${issueDate[2]}`) {
    return 'A chave de acesso não corresponde ao mês de emissão do XML autorizado.';
  }
  if (
    !general.series ||
    !general.number ||
    Number(general.series) !== Number(xmlKey.slice(22, 25)) ||
    Number(general.number) !== Number(xmlKey.slice(25, 34)) ||
    general.emissionType !== xmlKey.slice(34, 35) ||
    Number(data.nfeNumber) !== Number(general.number) ||
    Number(data.series) !== Number(general.series)
  ) {
    return 'A chave de acesso não corresponde ao número e à série do XML autorizado.';
  }

  const normalizedIssuerId = normalizeRecipientTaxId(issuer.taxId || '');
  if (!issuer.name?.trim() || !isValidRecipientTaxId(normalizedIssuerId)) {
    return 'O XML autorizado não contém uma razão social e um CNPJ/CPF válidos para o emitente.';
  }
  if (!issuer.stateRegistration?.trim()) {
    return 'O XML autorizado não contém a Inscrição Estadual do emitente para o cabeçalho.';
  }
  if (normalizedIssuerId.length === 14 && xmlKey.slice(6, 20) !== normalizedIssuerId) {
    return 'A chave de acesso não corresponde ao CNPJ do emitente no XML autorizado.';
  }
  if (
    !issuer.street?.trim() ||
    !issuer.number?.trim() ||
    !issuer.district?.trim() ||
    !issuer.municipality?.trim() ||
    !issuer.state?.trim() ||
    !issuer.postalCode?.trim()
  ) {
    return 'O XML autorizado não contém o endereço completo do emitente para o cabeçalho.';
  }
  if (
    !general.total ||
    !fiscalDetails.summary.products ||
    fiscalDetails.items.length === 0 ||
    fiscalDetails.payments.length === 0
  ) {
    return 'O XML autorizado não contém todos os itens, totais e pagamentos necessários ao DANFE A4.';
  }
  if (!isValidConsultationUrl(general.consultationUrl || '')) {
    return 'A URL de consulta do XML autorizado está ausente ou inválida.';
  }

  const qrCodeText = general.qrCode?.trim() || '';
  const qrPayload = getQrPayload(qrCodeText);
  if (!qrPayload || !generateQrCodeSvg(qrCodeText)) {
    return 'O QR Code do XML autorizado está ausente ou inválido.';
  }
  if (
    qrPayload.accessKey !== xmlKey ||
    qrPayload.environment !== String(general.environment) ||
    !['2', '3'].includes(qrPayload.version)
  ) {
    return 'O QR Code não corresponde à chave, versão ou ambiente do XML autorizado.';
  }
  return null;
}
