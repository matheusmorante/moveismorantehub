import { ACCESS_KEY_PATTERN } from '../../shared-utils/fiscalIdentifiers.js';
import { getSupabaseSecretKey } from '../supabaseSecretKey';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { extractCertificateAndKey, signNfeXml } from './nfeSigner';
import { validateOrdinaryOutboundEnvelope } from '../../erp/src/pages/utils/nfe/fiscalEnvelope';
import { dispatchNormalEmission } from './normal-sale/normalEmissionDispatcher';
import { authorizeFiscalOperator } from './fiscalAuthorization';
import type { FiscalDatabase } from './fiscalDatabaseTypes';
import { validateNfeAgainstOfficialSchema } from './schemaValidator';
import {
  type RetryDocument,
  type RetryResponseMetadata,
  reactivateRetryDocument,
  resolveRetryDocumentRequest,
} from './emit/emitRetryFlow';
import {
  reserveNewEmissionDocument,
  validateLegacyNewEmissionPrerequisites,
} from './emit/emitNewEmissionPreparation';
import { dispatchEmitToSefaz } from './emit/emitSefazDispatch';

const supabaseUrl =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://hkoxhourxwlddgsfdgws.supabase.co';
const supabaseServiceKey = getSupabaseSecretKey() || '';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let supabase: ReturnType<typeof createClient<FiscalDatabase>> | undefined;
  let reservedDocumentId: string | undefined;
  let retryResponseMetadata: RetryResponseMetadata | undefined;
  let retryCertificate: ReturnType<typeof extractCertificateAndKey> | undefined;
  let transmissionStarted = false;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const {
      xml: submittedXml,
      environment: submittedEnvironment,
      orderId: submittedOrderId,
      nfeNumber,
      series,
      model: submittedModel,
      accessKey,
      productionConfirmed,
      emissionRequestId,
      fiscalSnapshotId,
      fiscalSnapshotHash,
    } = req.body;
    let xml = typeof submittedXml === 'string' ? submittedXml : '';
    let orderId = String(submittedOrderId || '');
    let model = String(submittedModel || '');
    let selectedEnvironment = Number(submittedEnvironment);
    let retryDoc: RetryDocument | null = null;

    if (!req.body.retryDocumentId) {
      if (!supabaseServiceKey)
        return res.status(503).json({
          success: false,
          error: 'Serviço fiscal sem credencial segura do banco.',
        });
      supabase = createClient<FiscalDatabase>(
        supabaseUrl,
        supabaseServiceKey,
        { db: { retry: false } } as Parameters<typeof createClient<FiscalDatabase>>[2]
      );
      return await dispatchNormalEmission(req.body, req.headers.authorization, supabase, res);
    }

    if (!xml && !req.body.retryDocumentId) {
      return res.status(400).json({ error: 'XML da NF-e não fornecido no payload.' });
    }

    if (!req.body.retryDocumentId) {
      const xmlEnvironment = String(xml).match(/<tpAmb>(\d+)<\/tpAmb>/)?.[1];
      const xmlModel = String(xml).match(/<mod>(\d+)<\/mod>/)?.[1];
      if (
        ![1, 2].includes(selectedEnvironment) ||
        !['55', '65'].includes(String(model)) ||
        xmlEnvironment !== String(selectedEnvironment) ||
        xmlModel !== String(model) ||
        !orderId ||
        !nfeNumber ||
        !ACCESS_KEY_PATTERN.test(String(accessKey)) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          String(fiscalSnapshotId || '')
        ) ||
        !/^[0-9a-f]{64}$/.test(String(fiscalSnapshotHash || '')) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          String(emissionRequestId || '')
        )
      ) {
        return res
          .status(400)
          .json({ success: false, error: 'Dados da emissão incompletos ou ambiente inválido.' });
      }
      const envelopeError = validateOrdinaryOutboundEnvelope({
        xml: String(xml),
        accessKey: String(accessKey),
        model: String(model) as '55' | '65',
        environment: selectedEnvironment as 1 | 2,
        nfeNumber: Number(nfeNumber),
        series: String(series || '1'),
      });
      if (envelopeError) return res.status(400).json({ success: false, error: envelopeError });
      // Compatibility guard for the retired browser-built XML flow. New
      // requests return through the Fiscal Core gate above before reaching it.
      await validateNfeAgainstOfficialSchema(String(xml));
    }

    // 1. Obter configurações fiscais e certificado do banco
    if (!supabaseServiceKey)
      return res
        .status(503)
        .json({ success: false, error: 'Serviço fiscal sem credencial segura do banco.' });
    supabase = createClient<FiscalDatabase>(
      supabaseUrl,
      supabaseServiceKey,
      { db: { retry: false } } as Parameters<typeof createClient<FiscalDatabase>>[2]
    );
    const fiscalAuthorization = await authorizeFiscalOperator(supabase, req.headers.authorization);
    if (!fiscalAuthorization.ok)
      return res.status(fiscalAuthorization.status).json({
        success: false,
        error: fiscalAuthorization.message,
      });

    if (req.body.retryDocumentId) {
      const retryResolution = await resolveRetryDocumentRequest({
        supabase,
        retryDocumentId: String(req.body.retryDocumentId),
        productionConfirmed: req.body.productionConfirmed === true,
      });
      if (retryResolution.retryResponseMetadata) {
        retryResponseMetadata = retryResolution.retryResponseMetadata;
      }
      if (retryResolution.kind === 'response') {
        return res.status(retryResolution.status).json(retryResolution.body);
      }
      retryDoc = retryResolution.retryDoc;
      orderId = retryResolution.orderId;
      model = retryResolution.model;
      selectedEnvironment = retryResolution.selectedEnvironment;
    }

    if (selectedEnvironment === 1 && productionConfirmed !== true)
      return res.status(400).json({
        success: false,
        ...retryResponseMetadata,
        error: 'Confirmação explícita de Produção ausente.',
      });
    const { data: orderRow, error: orderError } = await supabase
      .from('orders')
      .select('id,order_type,status')
      .eq('id', String(orderId))
      .maybeSingle();
    if (orderError || !orderRow)
      return res.status(404).json({
        success: false,
        ...retryResponseMetadata,
        error: 'Pedido não encontrado para emissão fiscal.',
      });
    if (
      !['sale', 'showroom'].includes(String(orderRow.order_type)) ||
      ['cancelled', 'cancelado'].includes(String(orderRow.status).toLowerCase())
    ) {
      return res.status(409).json({
        success: false,
        ...retryResponseMetadata,
        error:
          'A emissão de saída só pode ser solicitada para pedido comercial válido. Devoluções e estornos usam o fluxo fiscal próprio.',
      });
    }

    if (!req.body.retryDocumentId) {
      const prereqs = await validateLegacyNewEmissionPrerequisites({
        supabase,
        xml,
        orderId,
        model,
        selectedEnvironment,
        nfeNumber,
        series,
        accessKey,
        emissionRequestId,
        fiscalSnapshotId,
        fiscalSnapshotHash,
      });
      if (!prereqs.ok) return res.status(prereqs.status).json(prereqs.body);
      xml = prereqs.xml;
    }

    let documentId: string;
    let signedXml = String(xml);

    if (req.body.retryDocumentId) {
      if (!retryDoc)
        return res
          .status(404)
          .json({ success: false, error: 'Documento original não encontrado para retransmissão.' });
      const reactivated = await reactivateRetryDocument({
        supabase,
        retryDoc,
        retryResponseMetadata,
      });
      if (reactivated.kind === 'response') {
        return res.status(reactivated.status).json(reactivated.body);
      }
      documentId = reactivated.documentId;
      signedXml = reactivated.signedXml;
      retryCertificate = reactivated.retryCertificate;
      reservedDocumentId = documentId;
    } else {
      const reserved = await reserveNewEmissionDocument({
        supabase,
        orderId,
        model,
        selectedEnvironment,
        emissionRequestId,
        accessKey,
        xml,
        nfeNumber,
        series,
      });
      if (!reserved.ok) return res.status(reserved.status).json(reserved.body);
      documentId = reserved.documentId;
      reservedDocumentId = documentId;
    }

    // 2. A1 fica apenas no servidor; o perfil fiscal já foi carregado para validar cMunFG.
    const pfxBase64 = process.env.NFE_CERTIFICATE_BASE64;
    const pfxPassword = process.env.NFE_CERTIFICATE_PASSWORD;

    if (!pfxBase64) {
      if (!req.body.retryDocumentId)
        await supabase
          .from('nfe_documents')
          .update({
            status: 'erro',
            motivo_status: 'Certificado digital não configurado',
            updated_at: new Date().toISOString(),
          })
          .eq('id', documentId);
      return res.status(400).json({
        success: false,
        ...retryResponseMetadata,
        error: 'Certificado digital A1 não configurado no servidor fiscal.',
      });
    }

    // 2. Extrair chaves criptográficas do Certificado A1
    const { privateKeyPem, certPem, certDerBase64 } =
      retryCertificate || extractCertificateAndKey(pfxBase64, pfxPassword || '');

    // Uma retransmissão 217 usa exatamente o XML assinado e persistido da tentativa original.
    // Uma nova emissão recebe a assinatura depois de gerar sua chave e numeração próprias.
    if (!req.body.retryDocumentId) {
      signedXml = signNfeXml(String(xml), privateKeyPem, certDerBase64);
    }
    // New notes are checked after signing; an immutable retry was checked
    // before the status compare-and-set above.
    if (!req.body.retryDocumentId) await validateNfeAgainstOfficialSchema(signedXml);

    return await dispatchEmitToSefaz({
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
      onTransmissionStart: () => {
        transmissionStarted = true;
      },
    });
  } catch (err: any) {
    console.error('[NF-e Emit] Erro inesperado:', err);
    if (supabase && reservedDocumentId && !transmissionStarted) {
      await supabase
        .from('nfe_documents')
        .update({
          status: 'erro',
          motivo_status:
            err instanceof Error &&
            err.message.startsWith('XML da NF-e não passou pelo schema oficial')
              ? `Falha de validação XSD antes da transmissão; nenhuma autorização foi confirmada. ${err.message}`
              : 'Falha antes da transmissão à SEFAZ; nenhuma autorização foi confirmada.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', reservedDocumentId);
    }
    const schemaFailure =
      err instanceof Error && err.message.startsWith('XML da NF-e não passou pelo schema oficial');
    return res.status(schemaFailure ? 422 : 500).json({
      success: false,
      ...retryResponseMetadata,
      ...(schemaFailure && !req.body?.retryDocumentId
        ? { numberReserved: true, reservedNumber: Number(req.body?.nfeNumber) }
        : {}),
      error:
        schemaFailure && !req.body?.retryDocumentId
          ? `${err.message} O número ${req.body?.nfeNumber} já foi consumido pela sequência; nenhuma transmissão foi feita.`
          : err.message || 'Erro interno ao processar NF-e.',
    });
  }
}
