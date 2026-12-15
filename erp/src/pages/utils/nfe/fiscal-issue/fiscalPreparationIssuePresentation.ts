import type {
  FiscalIssueAction,
  FiscalIssuePresentation,
} from '../fiscalIssuePresentation';
import {
  HML_INTERSTATE_MATRIX_NOT_APPROVED,
  INTERSTATE_CSOSN_NOT_RESOLVED,
  INTERSTATE_EXEMPT_IE_NOT_ALLOWED,
  INTERSTATE_RULE_INVALID_COMBINATION,
  INTERSTATE_ST_RULE_NOT_CONFIGURED,
  INTERSTATE_TAX_PROFILE_INCOMPLETE,
  PREPARATION_ERROR_COPY,
} from '../fiscalIssueMessageCatalog';
import { safeFiscalIssueMessage } from '../fiscalIssueMessageSafety';
import type { FiscalIssueResult } from '../fiscalIssueResultDetails';

interface InterstateDescriptor {
  title: string;
  nextStep: string;
  action: FiscalIssueAction;
}

const INTERSTATE_ISSUE_DESCRIPTORS: Record<string, InterstateDescriptor> = {
  [HML_INTERSTATE_MATRIX_NOT_APPROVED]: {
    title: 'Tratamento fiscal não aprovado',
    nextStep:
      'Solicite ao responsável fiscal a revisão e aprovação da regra aplicável a este cenário.',
    action: 'none',
  },
  [INTERSTATE_RULE_INVALID_COMBINATION]: {
    title: 'Combinação fiscal inválida',
    nextStep: 'Corrija os dados fiscais do destinatário marcando consumidor final como sim.',
    action: 'correct-fiscal-data',
  },
  [INTERSTATE_EXEMPT_IE_NOT_ALLOWED]: {
    title: 'UF de destino não aceita contribuinte isento',
    nextStep:
      'Altere o indicador de IE do destinatário para não contribuinte ou informe a inscrição estadual ativa.',
    action: 'correct-fiscal-data',
  },
  [INTERSTATE_ST_RULE_NOT_CONFIGURED]: {
    title: 'Substituição Tributária não configurada',
    nextStep:
      'Solicite ao responsável fiscal a parametrização do protocolo/convênio de ST aplicável para este NCM.',
    action: 'none',
  },
  [INTERSTATE_CSOSN_NOT_RESOLVED]: {
    title: 'CSOSN não determinado',
    nextStep: 'Revise o enquadramento fiscal do emitente e destinatário.',
    action: 'correct-fiscal-data',
  },
  [INTERSTATE_TAX_PROFILE_INCOMPLETE]: {
    title: 'Dados fiscais incompletos',
    nextStep: 'Preencha todos os campos fiscais do pedido e dos itens.',
    action: 'correct-fiscal-data',
  },
};

/** Resolve apresentações de bloqueios interestaduais, preparação fiscal e consultas pendentes. */
export function resolvePreparationOrMatrixFiscalIssue(
  result: FiscalIssueResult,
  code: string
): FiscalIssuePresentation | null {
  const interstate = INTERSTATE_ISSUE_DESCRIPTORS[code];
  if (interstate) {
    return {
      tone: 'error',
      title: interstate.title,
      description: safeFiscalIssueMessage(result.error, PREPARATION_ERROR_COPY[code]),
      nextStep: interstate.nextStep,
      action: interstate.action,
    };
  }

  if (
    result.databaseReason === 'ALREADY_ACTIVE_FISCAL_ATTEMPT' &&
    ![
      'HML_TRANSMISSION_UNCERTAIN',
      'HML_RECONCILIATION_REQUIRED',
      'SEFAZ_TRANSPORT_FAILED',
    ].includes(code)
  ) {
    return {
      tone: 'attention',
      title: 'Já existe uma tentativa fiscal em andamento',
      description: 'O ERP encontrou uma tentativa anterior para este pedido.',
      nextStep: 'Consulte a situação dessa tentativa antes de continuar.',
      action: 'consult',
    };
  }

  if (code === 'FISCAL_PREPARATION_BUSY') {
    return {
      tone: 'attention',
      title: 'A preparação deste pedido já está em andamento',
      description: 'Outra preparação fiscal está usando o pedido ou a mesma tentativa.',
      nextStep:
        'Consulte a mesma tentativa pelo ERP antes de continuar. O identificador será preservado.',
      action: 'consult',
    };
  }

  if (code === 'FISCAL_PREPARATION_UNCONFIRMED' && result.sefazContacted === false) {
    if (result.databaseReason === 'PREPARED_ATTEMPT_FOUND') {
      return {
        tone: 'attention',
        title: 'Tentativa fiscal gravada; transmissão não iniciada',
        description:
          'A consulta local encontrou a reserva associada ao identificador original. Nenhum novo número foi reservado.',
        nextStep: 'Retome a mesma tentativa quando estiver pronto para continuar a emissão.',
        action: 'resume-same-attempt',
      };
    }

    return result.preparationReconciled
      ? {
          tone: 'attention',
          title: 'A preparação não foi registrada',
          description:
            'A consulta confirmou que ainda não há documento persistido para esta tentativa e que a SEFAZ não foi contatada.',
          nextStep:
            'Retome a mesma tentativa. O ERP preservará o identificador original e só continuará após confirmar a gravação.',
          action: 'resume-same-attempt',
        }
      : {
          tone: 'attention',
          title: 'A preparação da nota não foi confirmada',
          description:
            'O ERP não confirmou a gravação da tentativa. Esta resposta não confirma autorização ou rejeição, e este fluxo não iniciou contato com a SEFAZ.',
          nextStep:
            'Consulte a mesma tentativa pelo ERP antes de continuar. O identificador original será preservado.',
          action: 'consult',
        };
  }

  if (
    code === 'FISCAL_PREPARATION_UNCONFIRMED' &&
    result.databaseReason === 'ATTEMPT_STATUS_FOUND'
  ) {
    return {
      tone: 'attention',
      title: 'Tentativa fiscal gravada; situação em andamento',
      description:
        'A tentativa original está persistida e a transmissão pode ter começado. O resultado fiscal ainda precisa ser confirmado.',
      nextStep: 'Consulte a mesma nota antes de qualquer nova emissão.',
      action: 'consult',
    };
  }

  if (
    code === 'FISCAL_PREPARATION_INVALID' &&
    result.pending === false &&
    result.numberReserved === false &&
    result.sefazContacted === false
  ) {
    return {
      tone: 'error',
      title: 'Preparação fiscal interrompida',
      description: safeFiscalIssueMessage(
        result.error,
        'A emissão foi interrompida antes de reservar o número e contatar a SEFAZ.'
      ),
      nextStep:
        'Revise os dados fiscais e tente emitir novamente. Esta tentativa não reservou número nem contatou a SEFAZ.',
      action: 'retry-safely',
    };
  }

  if (
    code === 'FISCAL_DETERMINATION_REQUIRED' &&
    result.numberReserved === false &&
    result.sefazContacted === false
  ) {
    if (result.pending === true) {
      return {
        tone: 'attention',
        title: 'Situação da tentativa inconsistente',
        description: `${safeFiscalIssueMessage(
          result.error,
          'A determinação fiscal foi bloqueada.'
        )} Ao mesmo tempo, esta tentativa está marcada como pendente. A cópia não confirma o estado real da nota.`,
        nextStep: 'Consulte a mesma tentativa pelo ERP antes de qualquer novo envio.',
        action: 'consult',
      };
    }

    if (result.pending === false) {
      return {
        tone: 'error',
        title: 'Determinação fiscal interrompida',
        description: safeFiscalIssueMessage(
          result.error,
          'O pedido não passou pela determinação fiscal.'
        ),
        nextStep:
          'Corrija o bloqueio fiscal indicado. Esta resposta informa que não reservou número nem contatou a SEFAZ.',
        action: 'none',
      };
    }
  }

  if (
    code === 'FISCAL_AUTHORIZED_CONSULT_UNKNOWN' ||
    code === 'FISCAL_AUTHORIZED_CONSULT_RECONCILIATION_REQUIRED'
  ) {
    return {
      tone: 'attention',
      title: 'A consulta atual não foi confirmada',
      description:
        'A autorização já registrada no ERP foi preservada. A nova consulta à SEFAZ não confirmou a situação atual da nota.',
      nextStep: 'Consulte novamente a mesma chave para confirmar a situação fiscal atual.',
      action: 'consult',
    };
  }

  return null;
}
