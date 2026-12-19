import { randomUUID } from 'node:crypto';
import { resolveNfeSequenceSettings } from '../../erp/src/pages/utils/nfe/nfeSequenceSettings';
import {
  resolveFiscalDocument,
  type FiscalEmissionCommand,
  type FiscalSnapshotCandidate,
} from './fiscalSnapshot';
import { HML_TECHNICAL_RULESET_VERSION } from './hmlTechnicalRuleSet';
import {
  getResponsibleTechnicianConfig,
  getResponsibleTechnicianConfigurationIssues,
} from './responsibleTechnician';
import { extractCertificateAndKey } from './nfeSigner';
import { loadHmlNormalSaleInputs } from './hmlNormalSaleRuleSet';
import { validateParanaIssuerIe } from './paranaIssuerIe';
import { isValidRecipientTaxId, normalizeRecipientTaxId } from '../../shared-utils/recipientTaxId';
import type { Database, Result } from './hml-technical/types';
import { failure } from './hml-technical/constants';
import { activeAttemptMetadata } from './hml-technical/snapshotClassification';
import {
  reserveHmlSnapshotOrFailure,
  resolveHmlRuleSetOrFailure,
} from './hml-technical/snapshotPreparation';
import { loadPersistedSnapshotAndSignXml } from './hml-technical/persistedSnapshotXml';
import { transmitAndPersist, releaseAttempt } from './hml-technical/transmission';
import { recoverHmlTechnical } from './hml-technical/retryAndRecovery';

export {
  isHmlRuleSet,
  consultAuthorizedHmlTechnical,
  retryHmlTechnical,
  recoverHmlTechnical,
} from './hml-technical';

/** A1, CSRT, numbering, tax decision and transport remain on the server. */
export async function emitHmlTechnical(
  db: Database,
  command: FiscalEmissionCommand,
  candidate: FiscalSnapshotCandidate,
  appSettings: Record<string, unknown>
): Promise<Result> {
  if (command.environment !== 2)
    return failure(
      503,
      'PRODUCTION_FISCAL_RULESET_REQUIRED',
      'Produção exige uma matriz fiscal aprovada própria.'
    );
  if (command.recipientTaxId && !isValidRecipientTaxId(command.recipientTaxId))
    return failure(
      422,
      'NFE_RECIPIENT_TAX_ID_INVALID',
      'CPF/CNPJ do destinatário inválido para emitir NF-e modelo 55.',
      { field: 'recipientTaxId', numberReserved: false, sefazContacted: false }
    );
  const recovered = await recoverHmlTechnical(db, command);
  if (recovered) return recovered;
  const technicalFixture = candidate.order.data.fiscalScenario === HML_TECHNICAL_RULESET_VERSION;
  if (!technicalFixture) {
    try {
      await loadHmlNormalSaleInputs(db, candidate, appSettings);
    } catch (error) {
      return failure(
        422,
        'FISCAL_DETERMINATION_REQUIRED',
        error instanceof Error ? error.message : 'Fatos do pedido real indisponíveis.',
        { numberReserved: false, sefazContacted: false }
      );
    }
    if (command.recipientTaxId !== undefined) {
      const customer = candidate.fiscalInputs?.customer;
      if (customer && typeof customer === 'object' && !Array.isArray(customer))
        customer.cpfCnpj = normalizeRecipientTaxId(command.recipientTaxId);
    }
  }
  const recipient = candidate.fiscalInputs?.customer;
  const effectiveRecipientTaxId =
    command.recipientTaxId !== undefined
      ? command.recipientTaxId
      : !technicalFixture && recipient && typeof recipient === 'object' && !Array.isArray(recipient)
        ? String(recipient.cpfCnpj || '')
        : '';
  if (
    !technicalFixture &&
    effectiveRecipientTaxId &&
    !isValidRecipientTaxId(effectiveRecipientTaxId)
  )
    return failure(
      422,
      'NFE_RECIPIENT_TAX_ID_INVALID',
      'CPF/CNPJ do destinatário inválido para emitir NF-e modelo 55.',
      { field: 'recipientTaxId', numberReserved: false, sefazContacted: false }
    );
  if (!technicalFixture)
    candidate.emissionRequest.recipientTaxId = normalizeRecipientTaxId(effectiveRecipientTaxId);
  const { data: decisionRow, error: decisionError } = await db
    .from('settings')
    .select('data')
    .eq('id', 'fiscal_decision_simples_nfe55_normal_sale_v1')
    .maybeSingle();
  if (decisionError || !decisionRow?.data)
    return failure(
      503,
      'HML_FISCAL_DECISION_UNAVAILABLE',
      'Decisão persistida de PIS/COFINS indisponível.'
    );

  const initialRuleSet = await resolveHmlRuleSetOrFailure({
    db,
    candidate,
    technicalFixture,
    decisionData: decisionRow.data,
  });
  if (!initialRuleSet.ok) return initialRuleSet.result;

  const preflight = resolveFiscalDocument(candidate, initialRuleSet.rules);
  if (preflight.status !== 'ready')
    return failure(
      422,
      'HML_FISCAL_DOCUMENT_INCOMPLETE',
      'O pedido não passou pela determinação fiscal.',
      { blockers: preflight.blockers, numberReserved: false, sefazContacted: false }
    );
  try {
    validateParanaIssuerIe(preflight.document.issuer.ie);
  } catch (error) {
    return failure(
      422,
      'HML_ISSUER_IE_INVALID',
      error instanceof Error ? error.message : 'Inscrição estadual do emitente inválida.',
      { numberReserved: false, sefazContacted: false }
    );
  }
  const tech = getResponsibleTechnicianConfig();
  const pfx = process.env.NFE_CERTIFICATE_BASE64;
  if (!tech || !pfx)
    return failure(
      503,
      'HML_CERTIFICATE_OR_CSRT_UNAVAILABLE',
      'Certificado A1 ou responsável técnico/CSRT não configurado no servidor.',
      {
        numberReserved: false,
        sefazContacted: false,
        configurationIssues: [
          ...getResponsibleTechnicianConfigurationIssues(),
          ...(!pfx ? ['certificate.base64'] : []),
        ],
      }
    );
  let cert: ReturnType<typeof extractCertificateAndKey>;
  try {
    cert = extractCertificateAndKey(pfx, process.env.NFE_CERTIFICATE_PASSWORD || '');
  } catch {
    return failure(503, 'HML_CERTIFICATE_INVALID', 'Certificado A1 inválido.', {
      numberReserved: false,
      sefazContacted: false,
    });
  }

  let sequence: ReturnType<typeof resolveNfeSequenceSettings>;
  try {
    sequence = resolveNfeSequenceSettings(appSettings, preflight.document.model, 2);
  } catch (error) {
    return failure(
      422,
      'HML_SEQUENCE_INVALID',
      error instanceof Error ? error.message : 'Série HML inválida.',
      { numberReserved: false, sefazContacted: false }
    );
  }
  if (
    !/^\d{1,3}$/.test(sequence.series) ||
    !Number.isInteger(sequence.minimumNumber) ||
    sequence.minimumNumber < 1 ||
    sequence.minimumNumber > 999999999
  )
    return failure(422, 'HML_SEQUENCE_INVALID', 'Série ou número inicial HML inválido.', {
      numberReserved: false,
      sefazContacted: false,
    });
  if (command.requestedNumber !== undefined && command.requestedNumber < sequence.minimumNumber)
    return failure(
      422,
      'HML_NUMBER_BELOW_SEQUENCE_START',
      `A numeração manual precisa ser igual ou superior ao início configurado (${sequence.minimumNumber}).`,
      { numberReserved: false, sefazContacted: false }
    );

  const reserved = await reserveHmlSnapshotOrFailure({
    db,
    command,
    preflightDocument: preflight.document,
    technicalFixture,
    sequence,
    effectiveRecipientTaxId,
  });
  if (!reserved.ok) return reserved.result;
  const { reservation } = reserved;

  const built = await loadPersistedSnapshotAndSignXml({
    db,
    command,
    reservation,
    preflightModel: preflight.document.model,
    sequence,
    technicalFixture,
    decisionData: decisionRow.data,
    tech,
    cert,
  });
  if (!built.ok) return built.result;
  const { accessKey, signedXml, resolvedDocument } = built;

  const attemptToken = randomUUID();
  const { data: documentId, error: insertError } = await db.rpc(
    'reserve_hml_nfe_outbound_with_replacement',
    {
      p_attempt_token: attemptToken,
      p_order_id: command.orderId,
      p_emission_request_id: command.emissionRequestId,
      p_access_key: accessKey,
      p_signed_xml: signedXml,
      p_number: reservation.number,
      p_series: sequence.series,
      p_decision_trace: resolvedDocument.decisions as unknown as Record<string, unknown>[],
      p_supersedes_document_id: command.supersedesDocumentId || null,
    }
  );
  if (insertError || !documentId) {
    const activeAttempt = await activeAttemptMetadata(
      db,
      command.orderId,
      preflight.document.model
    );
    return failure(
      409,
      'HML_ACTIVE_ATTEMPT_OR_PERSISTENCE_FAILED',
      'Tentativa fiscal já ativa ou XML não pôde ser persistido. Consulte a emissão antes de repetir.',
      {
        pending: true,
        numberReserved: true,
        ...activeAttempt,
        ...('documentId' in activeAttempt
          ? { databaseReason: 'ALREADY_ACTIVE_FISCAL_ATTEMPT' }
          : {}),
      }
    );
  }
  const metadata = {
    emissionRequestId: command.emissionRequestId,
    documentId,
    orderId: command.orderId,
    fiscalSnapshotId: reservation.snapshotId,
    accessKey,
    nfeNumber: reservation.number,
    series: sequence.series,
    model: resolvedDocument.model,
    environment: 2,
  };

  try {
    return await transmitAndPersist(
      db,
      documentId,
      signedXml,
      accessKey,
      reservation.number,
      metadata,
      cert,
      attemptToken
    );
  } finally {
    await releaseAttempt(db, documentId, attemptToken);
  }
}
