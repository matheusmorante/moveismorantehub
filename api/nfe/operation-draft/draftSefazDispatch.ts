import type { VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseSefazAuthorization } from '../../../erp/src/pages/utils/nfe/sefazResponseParser';
import { matchesSefazTransmissionResponse } from '../authorizationResponseIdentity';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';
import { getNfeServiceEndpoint } from '../fiscalEnvironmentPolicy';
import { isUncertainAuthorization } from '../normal-sale/attemptPolicy';
import { sendSoapToSefaz } from '../sefazClient';
import { embeddedNfeXml } from '../xmlEnvelope';
import type { LoadedDraftLine } from './draftLinesLoader';
import {
  confirmDraftTransmissionStart,
  persistDraftAuthorized,
  reconcileStoredDraftAttempt,
} from './draftPersistence';
import type { DraftRecord } from './draftValidation';
import type { Environment } from './draftXmlAudit';

export async function dispatchDraftToSefaz(params: {
  res: VercelResponse;
  db: SupabaseClient<FiscalDatabase>;
  draft: DraftRecord;
  lines: LoadedDraftLine[];
  environment: Environment;
  certificate: { certPem: string; privateKeyPem: string };
  accessKey: string;
  signedXml: string;
  initialTransmissionVersion: string;
}) {
  const { res, db, draft, lines, environment, certificate, accessKey, signedXml } = params;
  let transmissionVersion = params.initialTransmissionVersion;

  const batchXml = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>${Date.now().toString().slice(-15)}</idLote><indSinc>1</indSinc>${embeddedNfeXml(signedXml)}</enviNFe>`;
  // A delayed preparation response must not send after another session changed the attempt.
  try {
    const { data: started, error: startError } = await confirmDraftTransmissionStart(db, {
      draftId: draft.id,
      accessKey,
      transmissionVersion,
    });
    if (startError || !started) throw new Error('TRANSMISSION_START_NOT_CONFIRMED');
    transmissionVersion = started.updated_at;
  } catch {
    return res.status(503).json({
      success: false,
      pending: true,
      accessKey,
      error:
        'Não foi possível confirmar o início desta transmissão. Atualize a situação fiscal antes de repetir.',
    });
  }

  let sefazXml: string;
  try {
    sefazXml = await sendSoapToSefaz({
      url: getNfeServiceEndpoint('55', environment, 'NFeAutorizacao4'),
      action: 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4/nfeAutorizacaoLote',
      xmlPayload: batchXml,
      certPem: certificate.certPem,
      privateKeyPem: certificate.privateKeyPem,
    });
  } catch (error) {
    await db
      .from('nfe_operation_drafts')
      .update({ status: 'unknown', updated_at: new Date().toISOString() })
      .eq('id', draft.id)
      .eq('updated_at', transmissionVersion)
      .eq('status', 'transmitting');
    console.error(
      '[NF-e Draft] Conexão de autorização interrompida:',
      error instanceof Error ? error.message : 'erro desconhecido'
    );
    return reconcileStoredDraftAttempt({
      res,
      db,
      draft,
      lines,
      environment,
      certificate,
      allowRetryAfterNotFound: false,
    });
  }

  const authorization = parseSefazAuthorization(sefazXml);
  if (authorization.authorized) {
    return persistDraftAuthorized({
      res,
      db,
      draft,
      lines,
      environment,
      responseXml: sefazXml,
      authorizedAccessKey: accessKey,
      authorizedSignedXml: signedXml,
    });
  }

  if (
    isUncertainAuthorization(authorization.cStat, authorization.pending) ||
    !matchesSefazTransmissionResponse(sefazXml, { accessKey, environment })
  ) {
    await db
      .from('nfe_operation_drafts')
      .update({
        status: 'unknown',
        sefaz_response_xml: sefazXml,
        updated_at: new Date().toISOString(),
      })
      .eq('id', draft.id)
      .eq('updated_at', transmissionVersion)
      .eq('status', 'transmitting');
    return reconcileStoredDraftAttempt({
      res,
      db,
      draft,
      lines,
      environment,
      certificate,
      allowRetryAfterNotFound: false,
    });
  }

  const { data: rejectedDraft, error: rejectionSyncError } = await db
    .from('nfe_operation_drafts')
    .update({
      status: 'rejected',
      sefaz_response_xml: sefazXml,
      updated_at: new Date().toISOString(),
    })
    .eq('id', draft.id)
    .eq('updated_at', transmissionVersion)
    .eq('status', 'transmitting')
    .select('id')
    .maybeSingle();
  if (rejectionSyncError || !rejectedDraft) {
    return res.status(503).json({
      success: false,
      pending: true,
      reconciliationRequired: true,
      accessKey,
      error:
        'O retorno fiscal não foi confirmado na tentativa atual. Atualize a situação antes de continuar; não retransmita.',
    });
  }
  return res.status(422).json({
    success: false,
    pending: false,
    status: 'rejected',
    cStat: authorization.cStat,
    xMotivo: authorization.xMotivo,
    error: authorization.xMotivo || 'A SEFAZ não autorizou o documento.',
  });
}
