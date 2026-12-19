import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { VercelResponse } from '@vercel/node';
import { parseSefazAuthorization } from '../../../erp/src/pages/utils/nfe/sefazResponseParser';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';
import { getNfeAuthorizationEndpoint } from '../fiscalEnvironmentPolicy';
import { withNfeEmissionStage } from '../nfeEmissionPerformance';
import { syncRetryAuthorizedInvoiceItems } from '../normal-sale/retryAuthorizedInvoiceItems';
import { sendSoapToSefaz } from '../sefazClient';
import { sefazTransportDiagnostic } from '../sefazTransportDiagnostic';
import { embeddedNfeXml } from '../xmlEnvelope';
import type { RetryResponseMetadata } from './emitRetryFlow';

export async function dispatchEmitToSefaz(params: {
  res: VercelResponse;
  supabase: SupabaseClient<FiscalDatabase>;
  documentId: string;
  signedXml: string;
  model: string;
  selectedEnvironment: number;
  emissionRequestId: unknown;
  certPem: string;
  privateKeyPem: string;
  retryResponseMetadata?: RetryResponseMetadata;
  onTransmissionStart: () => void;
}) {
  const {
    res,
    supabase,
    documentId,
    signedXml,
    model,
    selectedEnvironment,
    emissionRequestId,
    certPem,
    privateKeyPem,
    retryResponseMetadata,
    onTransmissionStart,
  } = params;

  // 4. Montar o lote de envio <enviNFe>
  const idLote = String(Date.now()).slice(-15);
  const enviNfeXml = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${embeddedNfeXml(signedXml)}</enviNFe>`;

  // 5. Determinar URL da SEFAZ
  const isHomologacao = selectedEnvironment === 2;
  const sefazUrl = getNfeAuthorizationEndpoint(String(model), selectedEnvironment);

  console.log(
    `[NF-e Emit] Enviando lote ${idLote} para SEFAZ-PR (${isHomologacao ? 'Homologação' : 'Produção'})...`
  );

  // 6. Transmitir SOAP mTLS para a SEFAZ
  let sefazResponseXml: string;
  try {
    onTransmissionStart();
    sefazResponseXml = await withNfeEmissionStage(
      'sefaz_transmission',
      () =>
        sendSoapToSefaz({
          url: sefazUrl,
          action: 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4/nfeAutorizacaoLote',
          xmlPayload: enviNfeXml,
          certPem,
          privateKeyPem,
        }),
      { environment: selectedEnvironment, model }
    );
  } catch (soapErr: any) {
    const diagnosticId = randomUUID();
    const transportDiagnostic = sefazTransportDiagnostic(soapErr);
    const attemptDiagnostic = { diagnosticId, emissionRequestId, ...transportDiagnostic };
    console.error('[NF-e Emit] Falha de transporte:', { documentId, ...attemptDiagnostic });
    // Falha de rede é ambígua: manter reserva pendente evita uma retransmissão duplicada.
    await supabase
      .from('nfe_documents')
      .update({
        status: 'pendente',
        motivo_status: `Resultado da transmissão não confirmado: ${JSON.stringify(attemptDiagnostic)}`,
        xml_nfe: signedXml,
        updated_at: new Date().toISOString(),
      })
      .eq('id', documentId);
    return res.status(502).json({
      success: false,
      pending: true,
      ...retryResponseMetadata,
      documentId,
      signedXml,
      diagnosticId,
      diagnosticStage: 'sefaz-transmission',
      transportDiagnostic,
      error:
        'Transmissão sem resposta confirmada. Consulte a chave original antes de tentar novamente.',
    });
  }

  const parsed = parseSefazAuthorization(sefazResponseXml);
  const documentStatus = parsed.authorized
    ? isHomologacao
      ? 'homologada'
      : 'autorizada'
    : parsed.pending
      ? 'pendente'
      : 'erro';
  const { error: documentPersistError } = await supabase
    .from('nfe_documents')
    .update({
      status: documentStatus,
      motivo_status: parsed.xMotivo || `SEFAZ cStat ${parsed.cStat || 'desconhecido'}`,
      xml_nfe: signedXml,
      xml_protocolo: sefazResponseXml,
      numero_protocolo: parsed.protocolNumber || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', documentId);

  let fiscalSnapshotSyncError = false;
  if (parsed.authorized) {
    fiscalSnapshotSyncError = await syncRetryAuthorizedInvoiceItems({
      db: supabase,
      documentId,
      signedXml,
    });
  }

  return res.status(200).json({
    success: parsed.authorized,
    ...retryResponseMetadata,
    pending: parsed.pending,
    cStat: parsed.cStat,
    xMotivo: parsed.xMotivo,
    protocolNumber: parsed.protocolNumber,
    protocolDate: parsed.protocolDate,
    reconciliationRequired: fiscalSnapshotSyncError || Boolean(documentPersistError),
    signedXml,
    sefazResponseXml,
  });
}
