import { generateNfeAccessKey } from '../../../erp/src/pages/utils/nfe/nfeAccessKey';
import { isSameFiscalModelDecision } from '../../../shared-utils/fiscalDocumentModel';
import { parseHmlCsosnConfiguration } from '../csosnPolicy';
import { deriveNfeRandomCode, type ApprovedFiscalRuleSet } from '../fiscalCore';
import { assertXmlFiscalSelections } from '../fiscalSelectionIntegrity';
import {
  resolveFiscalDocument,
  type FiscalEmissionCommand,
  type FiscalSnapshot,
  type FiscalSnapshotCandidate,
  type FiscalSnapshotReservation,
} from '../fiscalSnapshot';
import { serializeFiscalDocument } from '../fiscalXmlSerializer';
import { createHmlNormalSaleRuleSet } from '../hmlNormalSaleRuleSet';
import { createHmlTechnicalRuleSet } from '../hmlTechnicalRuleSet';
import { signNfeXml, type extractCertificateAndKey } from '../nfeSigner';
import { validateParanaIssuerIe } from '../paranaIssuerIe';
import { appendResponsibleTechnician } from '../responsibleTechnician';
import { validateNfeAgainstOfficialSchema, validateUnsignedNfeStructure } from '../schemaValidator';
import { failure, saoPauloTimestamp } from './constants';
import type { Database, Result } from './types';

export async function loadPersistedSnapshotAndSignXml(params: {
  db: Database;
  command: FiscalEmissionCommand;
  reservation: FiscalSnapshotReservation;
  preflightModel: '55' | '65';
  sequence: { series: string; minimumNumber: number };
  technicalFixture: boolean;
  decisionData: unknown;
  tech: any;
  cert: ReturnType<typeof extractCertificateAndKey>;
}): Promise<
  | { ok: true; accessKey: string; signedXml: string; resolvedDocument: any }
  | { ok: false; result: Result }
> {
  const {
    db,
    command,
    reservation,
    preflightModel,
    sequence,
    technicalFixture,
    decisionData,
    tech,
    cert,
  } = params;

  const { data: saved, error: snapshotError } = await db
    .from('nfe_fiscal_snapshots')
    .select(
      'snapshot_data,snapshot_sha256,order_id,environment,requested_model,reserved_number,series'
    )
    .eq('id', reservation.snapshotId)
    .maybeSingle();
  if (
    snapshotError ||
    !saved ||
    saved.snapshot_sha256 !== reservation.snapshotHash ||
    saved.order_id !== command.orderId ||
    saved.environment !== 2 ||
    saved.requested_model !== preflightModel ||
    saved.reserved_number !== reservation.number ||
    saved.series !== sequence.series
  ) {
    return {
      ok: false,
      result: failure(503, 'HML_SNAPSHOT_READ_FAILED', 'Snapshot reservado não pôde ser validado.', {
        numberReserved: true,
        documentId: reservation.snapshotId,
      }),
    };
  }

  const persisted = saved.snapshot_data as FiscalSnapshot;
  const facts: FiscalSnapshotCandidate = {
    schemaVersion: persisted.schemaVersion,
    capturedAt: persisted.capturedAt,
    order: persisted.order,
    issuerProfile: persisted.issuerProfile,
    fiscalConfiguration: persisted.fiscalConfiguration,
    fiscalInputs: persisted.fiscalInputs,
    emissionRequest: {
      id: command.emissionRequestId,
      environment: 2,
      itemCsosnOverrides: persisted.emissionRequest.itemCsosnOverrides,
      itemFiscalSelections: persisted.emissionRequest.itemFiscalSelections,
      recipientTaxId: persisted.emissionRequest.recipientTaxId,
      finalConsumer: persisted.emissionRequest.finalConsumer,
      deliveryByIssuer: persisted.emissionRequest.deliveryByIssuer,
      cardNotIntegrated: persisted.emissionRequest.cardNotIntegrated,
      modelDecision: persisted.emissionRequest.modelDecision,
    },
    persistedHash: reservation.snapshotHash,
  };

  let rules: ApprovedFiscalRuleSet;
  try {
    const configuration = parseHmlCsosnConfiguration(persisted.fiscalConfiguration);
    rules = technicalFixture
      ? createHmlTechnicalRuleSet(facts, decisionData, configuration)
      : await createHmlNormalSaleRuleSet(facts, configuration);
  } catch {
    return {
      ok: false,
      result: failure(
        422,
        'HML_PERSISTED_CONFIGURATION_INVALID',
        'Configuração fiscal do snapshot não pôde ser validada.',
        { numberReserved: true }
      ),
    };
  }

  const resolved = resolveFiscalDocument(facts, rules);
  if (
    resolved.status !== 'ready' ||
    resolved.document.model !== saved.requested_model ||
    (!technicalFixture &&
      !isSameFiscalModelDecision(
        resolved.document.modelDecision,
        persisted.emissionRequest.modelDecision
      ))
  ) {
    return {
      ok: false,
      result: failure(
        422,
        'HML_PERSISTED_SNAPSHOT_INVALID',
        'O snapshot persistido não passou pela determinação fiscal.',
        { blockers: resolved.status === 'blocked' ? resolved.blockers : [], numberReserved: true }
      ),
    };
  }

  try {
    validateParanaIssuerIe(resolved.document.issuer.ie);
  } catch (error) {
    return {
      ok: false,
      result: failure(
        422,
        'HML_PERSISTED_ISSUER_IE_INVALID',
        error instanceof Error ? error.message : 'Inscrição estadual do snapshot inválida.',
        { numberReserved: true, sefazContacted: false }
      ),
    };
  }

  const issuedAt = saoPauloTimestamp(reservation.issuedAt);
  const randomCode = deriveNfeRandomCode(command.emissionRequestId);
  const accessKey = generateNfeAccessKey({
    ufCode: '41',
    yearMonth: issuedAt.slice(2, 4) + issuedAt.slice(5, 7),
    cnpj: resolved.document.issuer.cnpj,
    model: resolved.document.model,
    series: sequence.series,
    number: reservation.number,
    emissionType: '1',
    randomCode,
  }).accessKey;

  try {
    let xml = serializeFiscalDocument(facts, resolved.document, rules, {
      accessKey,
      series: Number(sequence.series),
      number: reservation.number,
      issuedAt,
    });
    xml = appendResponsibleTechnician(xml, accessKey, tech);
    await validateUnsignedNfeStructure(xml);
    const signedXml = signNfeXml(xml, cert.privateKeyPem, cert.certDerBase64);
    await validateNfeAgainstOfficialSchema(signedXml);
    await assertXmlFiscalSelections(facts, signedXml);
    return { ok: true, accessKey, signedXml, resolvedDocument: resolved.document };
  } catch (error) {
    return {
      ok: false,
      result: failure(422, 'HML_XML_INVALID', error instanceof Error ? error.message : 'XML HML inválido.', {
        numberReserved: true,
        sefazContacted: false,
      }),
    };
  }
}
