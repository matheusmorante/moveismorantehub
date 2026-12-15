import {
  HML_INTERSTATE_MATRIX_NOT_APPROVED,
  INTERSTATE_CSOSN_NOT_RESOLVED,
  INTERSTATE_EXEMPT_IE_NOT_ALLOWED,
  INTERSTATE_RULE_INVALID_COMBINATION,
  INTERSTATE_ST_RULE_NOT_CONFIGURED,
  INTERSTATE_TAX_PROFILE_INCOMPLETE,
} from './fiscalIssueMessageCatalog';
import type { FiscalIssueResult } from './fiscalIssueResultDetails';
import {
  getFiscalCStat,
  getFiscalIssueCode,
  getFiscalTransportCode,
} from './fiscalIssueSignals';
import { resolvePreparationOrMatrixFiscalIssue } from './fiscal-issue/fiscalPreparationIssuePresentation';
import { resolveTransmissionOrFallbackFiscalIssue } from './fiscal-issue/fiscalTransmissionIssuePresentation';

export { getFiscalIssueTechnicalDetails } from './fiscalIssueResultDetails';
export type {
  FiscalIssueResult,
  FiscalIssueTechnicalDetails,
} from './fiscalIssueResultDetails';

export {
  containsTechnicalFiscalIdentifier,
  isHmlInterstateMatrixBlock,
  safeFiscalIssueMessage,
} from './fiscalIssueMessageSafety';

export {
  HML_INTERSTATE_MATRIX_NOT_APPROVED,
  INTERSTATE_CSOSN_NOT_RESOLVED,
  INTERSTATE_EXEMPT_IE_NOT_ALLOWED,
  INTERSTATE_RULE_INVALID_COMBINATION,
  INTERSTATE_ST_RULE_NOT_CONFIGURED,
  INTERSTATE_TAX_PROFILE_INCOMPLETE,
};

export type FiscalIssueTone = 'attention' | 'error' | 'info';

export type FiscalIssueAction =
  | 'consult'
  | 'resume-same-attempt'
  | 'configure-certificate'
  | 'start-fresh-hml'
  | 'retransmit-same-document'
  | 'correct-fiscal-data'
  | 'choose-number'
  | 'retry-safely'
  | 'none';

export interface FiscalIssuePresentation {
  tone: FiscalIssueTone;
  title: string;
  description: string;
  nextStep: string;
  action: FiscalIssueAction;
}

/** Traduz códigos e retornos técnicos de preparação/SEFAZ para orientação amigável no ERP. */
export function getFiscalIssuePresentation(result: FiscalIssueResult): FiscalIssuePresentation {
  const code = getFiscalIssueCode(result);
  const transportCode = getFiscalTransportCode(result);
  const cStat = getFiscalCStat(result);

  const earlyMatch = resolvePreparationOrMatrixFiscalIssue(result, code);
  if (earlyMatch) return earlyMatch;

  return resolveTransmissionOrFallbackFiscalIssue(result, code, transportCode, cStat);
}

/** Mapeia o status persistido do documento fiscal para rótulo legível em português. */
export function getFiscalDocumentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    autorizada: 'Autorizada',
    homologada: 'Recebida em homologação',
    cancelada: 'Cancelada',
    rejeitada: 'Rejeitada',
    pendente: 'Aguardando confirmação',
    erro: 'Erro na emissão',
    abandoned: 'Tentativa encerrada',
  };
  return labels[status] || status;
}
