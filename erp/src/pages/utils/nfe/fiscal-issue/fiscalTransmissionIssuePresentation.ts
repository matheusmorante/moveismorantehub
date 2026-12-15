import type { FiscalIssuePresentation } from '../fiscalIssuePresentation';
import { REJECTION_COPY } from '../fiscalIssueMessageCatalog';
import {
  containsTechnicalFiscalIdentifier,
  safeFiscalIssueMessage,
} from '../fiscalIssueMessageSafety';
import type { FiscalIssueResult } from '../fiscalIssueResultDetails';

const TLS_CODES = new Set([
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

function getSefazReason(result: FiscalIssueResult, cStat: string): string | undefined {
  const mapped = REJECTION_COPY[cStat];
  if (mapped) return mapped;

  const raw = result.sefazMessage || result.xMotivo || '';
  const cleaned = raw
    .replace(/^\s*(?:Rejeição\s*:\s*)?/i, '')
    .replace(/^\s*\d{3}\s*[:–-]?\s*/i, '')
    .replace(/\s*\[(?:nItem|nitem):\s*\d+\]\s*$/i, '')
    .trim();
  return cleaned && !containsTechnicalFiscalIdentifier(cleaned) ? cleaned : undefined;
}

/** Resolve apresentações de transmissão incerta, transporte/certificado, numeração e rejeições SEFAZ. */
export function resolveTransmissionOrFallbackFiscalIssue(
  result: FiscalIssueResult,
  code: string,
  transportCode: string,
  cStat: string
): FiscalIssuePresentation {
  const isTlsFailure = TLS_CODES.has(transportCode);
  const transportFailure =
    code === 'SEFAZ_TRANSPORT_FAILED' ||
    result.technicalDetails?.diagnosticCategory === 'SEFAZ_TRANSPORT_FAILED' ||
    result.diagnosticCategory === 'SEFAZ_TRANSPORT_FAILED';

  const transmissionUncertain =
    result.pending === true ||
    code === 'HML_TRANSMISSION_UNCERTAIN' ||
    code === 'HML_RECONCILIATION_REQUIRED' ||
    (transportFailure && !(result.numberReserved === false && result.sefazContacted === false));

  if (transmissionUncertain) {
    return {
      tone: 'attention',
      title: 'Estamos confirmando o que aconteceu com esta nota',
      description: isTlsFailure
        ? 'A conexão segura com a SEFAZ falhou e ainda não recebemos a confirmação sobre esta nota.'
        : 'A comunicação terminou sem uma confirmação confiável da SEFAZ. Ainda não sabemos se a nota foi recebida.',
      nextStep:
        'Consulte a mesma tentativa antes de qualquer novo envio. Isso evita criar uma nota duplicada.',
      action: 'consult',
    };
  }

  if (code === 'HML_IDEMPOTENCY_MISMATCH') {
    const canStartFresh = result.environment === 2 && result.hmlCanAbandonTlsFailure === true;
    return {
      tone: 'attention',
      title: 'Os dados fiscais deste pedido mudaram',
      description:
        'Esta tentativa foi criada com dados fiscais anteriores e não pode ser reutilizada.',
      nextStep: canStartFresh
        ? 'A tentativa anterior será mantida no histórico. O sistema confirmou que é seguro iniciar uma nova tentativa.'
        : 'Consulte a tentativa original antes de continuar.',
      action: canStartFresh
        ? 'start-fresh-hml'
        : result.documentId || result.emissionRequestId
          ? 'consult'
          : 'none',
    };
  }

  if (result.hmlNewEmissionRequired || code === 'HML_NEW_EMISSION_REQUIRED') {
    return {
      tone: 'attention',
      title: 'A nota não foi encontrada na SEFAZ',
      description:
        'A consulta confirmou que esta tentativa não foi registrada. O ERP indicou que é necessária uma nova tentativa fiscal.',
      nextStep:
        'Inicie uma nova tentativa para gerar o documento com os dados e a numeração atuais.',
      action: 'start-fresh-hml',
    };
  }

  if (
    result.hmlConfirmedNotFound ||
    code === 'HML_CONFIRMED_NOT_FOUND' ||
    code === 'FISCAL_CONFIRMED_NOT_FOUND' ||
    cStat === '217'
  ) {
    const backendAllowsSameDocument =
      result.hmlConfirmedNotFound ||
      code === 'HML_CONFIRMED_NOT_FOUND' ||
      code === 'FISCAL_CONFIRMED_NOT_FOUND';
    return {
      tone: 'info',
      title: 'A nota não foi encontrada na SEFAZ',
      description: 'A consulta confirmou que esta tentativa não foi registrada na SEFAZ.',
      nextStep: backendAllowsSameDocument
        ? 'Você pode retransmitir o mesmo documento, mantendo a chave original.'
        : 'Aguarde a confirmação do ERP sobre a ação segura para esta tentativa.',
      action: backendAllowsSameDocument ? 'retransmit-same-document' : 'none',
    };
  }

  if (code === 'HML_CERTIFICATE_INVALID' || code === 'HML_CERTIFICATE_UNAVAILABLE') {
    return {
      tone: 'error',
      title: 'Não foi possível usar o certificado digital',
      description: 'O certificado A1 configurado não pôde ser lido ou validado.',
      nextStep: 'Verifique o certificado nas configurações fiscais antes de emitir.',
      action: 'configure-certificate',
    };
  }

  const safelyNotTransmitted =
    (transportFailure || isTlsFailure) &&
    result.pending === false &&
    result.numberReserved === false &&
    result.sefazContacted === false;
  if (safelyNotTransmitted) {
    return {
      tone: 'error',
      title: 'Não conseguimos falar com a SEFAZ',
      description: isTlsFailure
        ? 'A conexão segura falhou antes do envio. Esta tentativa não chegou à SEFAZ.'
        : 'A falha aconteceu antes do envio desta tentativa à SEFAZ.',
      nextStep: 'Verifique a conexão e tente novamente.',
      action: 'retry-safely',
    };
  }

  if (result.numberConflict || code === 'NFE_NUMBER_ALREADY_USED') {
    return {
      tone: 'error',
      title: 'O número da nota já está em uso',
      description: safeFiscalIssueMessage(
        result.error,
        'Escolha outro número antes de emitir a nota.'
      ),
      nextStep: 'Informe o número indicado e confirme a nova tentativa.',
      action: 'choose-number',
    };
  }

  if (cStat === '204') {
    return {
      tone: 'attention',
      title: 'Nota fiscal já autorizada na SEFAZ (Duplicidade)',
      description:
        'A SEFAZ informou que este mesmo número e chave de acesso já foram autorizados anteriormente (Rejeição 204). O documento já existe.',
      nextStep:
        'Consulte a SEFAZ para recuperar o protocolo de autorização e o XML válido sem gerar nova numeração.',
      action: 'consult',
    };
  }

  if (cStat === '539') {
    return {
      tone: 'attention',
      title: 'Número já utilizado em outra nota (Rejeição 539)',
      description:
        'A SEFAZ informou que o número desta nota já foi utilizado em outra emissão com chave de acesso ou dados diferentes.',
      nextStep:
        'Avance a numeração da sequência fiscal para o próximo número livre e confirme a emissão.',
      action: 'choose-number',
    };
  }

  const rejected =
    code === 'HML_SEFAZ_REJECTED' ||
    code === 'HML_SERIES_CORRECTION_REQUIRED' ||
    code === 'HML_ISSUER_IE_CORRECTION_REQUIRED' ||
    Boolean(cStat && !['100', '101', '102', '103', '104', '105', '204', '217'].includes(cStat));
  if (rejected) {
    const reason = getSefazReason(result, cStat);
    return {
      tone: 'error',
      title: 'Não foi possível autorizar a nota',
      description: reason
        ? `A SEFAZ encontrou um problema nos dados da nota. ${reason}`
        : 'A SEFAZ encontrou um problema nos dados da nota. Revise as informações fiscais indicadas.',
      nextStep: 'Corrija os dados fiscais antes de iniciar outra tentativa.',
      action: 'correct-fiscal-data',
    };
  }

  if (result.status === 'abandoned') {
    return {
      tone: 'info',
      title: 'Tentativa encerrada',
      description: 'Esta tentativa não foi concluída e foi encerrada com segurança.',
      nextStep: 'Consulte o histórico do pedido para acompanhar uma eventual nova tentativa.',
      action: 'none',
    };
  }

  const message = safeFiscalIssueMessage(
    result.error,
    'O sistema não conseguiu concluir esta emissão.'
  );
  const canConsult = Boolean(result.documentId || result.emissionRequestId);
  return {
    tone: 'error',
    title: 'Não conseguimos concluir esta operação',
    description: message,
    nextStep: canConsult
      ? 'Consulte a situação desta tentativa antes de solicitar outro envio.'
      : 'Confira os dados fiscais e tente novamente.',
    action: canConsult ? 'consult' : 'retry-safely',
  };
}
