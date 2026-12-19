import { randomUUID } from 'node:crypto';
import { fiscalNumberConflict } from '../../../shared-utils/fiscalNumbering';
import { loadHmlCsosnConfiguration } from '../csosnPolicy';
import type { ApprovedFiscalRuleSet } from '../fiscalCore';
import {
  parseFiscalSnapshotReservation,
  type FiscalEmissionCommand,
  type FiscalSnapshotCandidate,
} from '../fiscalSnapshot';
import { createHmlNormalSaleRuleSet } from '../hmlNormalSaleRuleSet';
import { createHmlTechnicalRuleSet } from '../hmlTechnicalRuleSet';
import { failure } from './constants';
import {
  activeAttemptMetadata,
  classifySnapshotReservationError,
  snapshotReasonOf,
} from './snapshotClassification';
import { buildHmlSnapshotReservationRequest } from './snapshotReservationRequest';
import type { Database, Result } from './types';

export async function resolveHmlRuleSetOrFailure(params: {
  db: Database;
  candidate: FiscalSnapshotCandidate;
  technicalFixture: boolean;
  decisionData: unknown;
}): Promise<{ ok: true; rules: ApprovedFiscalRuleSet } | { ok: false; result: Result }> {
  const { db, candidate, technicalFixture, decisionData } = params;
  try {
    const configuration = await loadHmlCsosnConfiguration(db, true);
    const rules = technicalFixture
      ? createHmlTechnicalRuleSet(candidate, decisionData, configuration)
      : await createHmlNormalSaleRuleSet(candidate, configuration);
    return { ok: true, rules };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Cenário HML inválido.';
    if (message.includes('do destinatário é obrigatório'))
      return {
        ok: false,
        result: failure(422, 'NFE_RECIPIENT_TAX_ID_REQUIRED', message, {
          field: 'recipientTaxId',
          numberReserved: false,
          sefazContacted: false,
        }),
      };
    if (message.includes('CPF/CNPJ do destinatário inválido'))
      return {
        ok: false,
        result: failure(422, 'NFE_RECIPIENT_TAX_ID_INVALID', message, {
          field: 'recipientTaxId',
          numberReserved: false,
          sefazContacted: false,
        }),
      };
    const interstateMatrixUnavailable = message.includes(
      'não está coberta pela matriz HML_NORMAL_SALE_V2'
    );
    const interstateMatrixExecutionNotReady = message.includes(
      'HML_INTERSTATE_MATRIX_EXECUTION_NOT_READY'
    );
    return {
      ok: false,
      result: failure(
        422,
        interstateMatrixExecutionNotReady
          ? 'HML_INTERSTATE_MATRIX_EXECUTION_NOT_READY'
          : interstateMatrixUnavailable
            ? 'HML_INTERSTATE_MATRIX_NOT_APPROVED'
            : 'HML_RULESET_NOT_APPLICABLE',
        message,
        {
          ...(interstateMatrixUnavailable || interstateMatrixExecutionNotReady
            ? { requiredScope: 'approved_interstate_matrix' }
            : {}),
          numberReserved: false,
          sefazContacted: false,
        }
      ),
    };
  }
}

export async function reserveHmlSnapshotOrFailure(params: {
  db: Database;
  command: FiscalEmissionCommand;
  preflightDocument: any;
  technicalFixture: boolean;
  sequence: { series: string; minimumNumber: number };
  effectiveRecipientTaxId: string;
}): Promise<
  | { ok: true; reservation: NonNullable<ReturnType<typeof parseFiscalSnapshotReservation>> }
  | { ok: false; result: Result }
> {
  const { db, command, preflightDocument, technicalFixture, sequence, effectiveRecipientTaxId } =
    params;
  const { snapshotRpcName, snapshotArgs } = buildHmlSnapshotReservationRequest(
    command,
    preflightDocument,
    technicalFixture,
    sequence,
    effectiveRecipientTaxId
  );
  const { data: reservationValue, error: reservationError } = await db.rpc(
    snapshotRpcName,
    snapshotArgs
  );
  const reservation = parseFiscalSnapshotReservation(reservationValue);
  if (reservationError?.message?.includes('NFE_NUMBER_ALREADY_USED') && command.requestedNumber) {
    const conflict = fiscalNumberConflict(command.requestedNumber);
    return {
      ok: false,
      result: failure(
        409,
        'NFE_NUMBER_ALREADY_USED',
        `A numeração ${command.requestedNumber} já está sendo usada.${
          conflict.nextNumber
            ? ` Número sugerido: ${command.requestedNumber} → ${conflict.nextNumber}.`
            : ' O limite de numeração foi atingido; informe outro número.'
        }`,
        {
          nfeNumber: command.requestedNumber,
          numberConflict: conflict,
          numberReserved: false,
          sefazContacted: false,
        }
      ),
    };
  }
  if (reservationError || !reservation) {
    const diagnosticId = randomUUID();
    const diagnostic = classifySnapshotReservationError(reservationError);
    const databaseReason = snapshotReasonOf(reservationError);
    const activeConflict = databaseReason === 'ALREADY_ACTIVE_FISCAL_ATTEMPT';
    const activeAttempt = activeConflict
      ? await activeAttemptMetadata(db, command.orderId, preflightDocument.model)
      : {};
    console.error('[NF-e HML] Falha na reserva atômica do snapshot', {
      diagnosticId,
      stage: 'snapshot-reservation',
      rpc: snapshotRpcName,
      databaseCode: diagnostic.databaseCode,
      databaseReason,
      category: diagnostic.category,
      environment: 2,
      model: preflightDocument.model,
    });
    return {
      ok: false,
      result: failure(
        activeConflict ? 409 : 503,
        'HML_SNAPSHOT_RESERVATION_FAILED',
        diagnostic.databaseReason
          ? `Emissão bloqueada pelo banco: ${diagnostic.hint}`
          : 'Não foi possível reservar snapshot e número fiscal HML de forma atômica.',
        {
          diagnosticId,
          diagnosticStage: 'snapshot-reservation',
          databaseCode: diagnostic.databaseCode,
          databaseReason,
          diagnosticCategory: diagnostic.category,
          diagnosticHint: diagnostic.hint,
          numberReserved: false,
          sefazContacted: false,
          ...(activeConflict
            ? { ...activeAttempt, pending: true, orderId: command.orderId, environment: 2 }
            : {}),
        }
      ),
    };
  }
  return { ok: true, reservation };
}
