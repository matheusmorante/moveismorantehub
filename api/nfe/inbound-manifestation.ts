import { randomUUID } from 'node:crypto';
import { getSupabaseSecretKey } from '../supabaseSecretKey';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { authorizeFiscalOperator } from './fiscalAuthorization';
import { extractCertificateAndKey, signNfeEventXml } from './nfeSigner';
import { sendNationalEventOnce } from './nationalEnvironmentEventClient';
import {
  buildInboundScienceEventXml,
  parseInboundManifestationResponse,
} from './inboundManifestationProtocol';
import {
  ACCESS_KEY_PATTERN,
  CNPJ_PATTERN,
  normalizeFiscalIdentifier,
} from '../../shared-utils/fiscalIdentifiers.js';
import { processAutomaticScienceBatch } from './inbound-manifestation/processAutomaticScienceBatch';
import { consultNextRegisteredSummary } from './inbound-manifestation/consultNextRegisteredSummary';
import {
  getNextInboundXmlConsultRetryAt,
  selectPendingInboundXmlConsults,
} from './inboundXmlConsultQueue';
import {
  isPreTransmissionSefazTransportFailure,
  sefazTransportDiagnostic,
} from './sefazTransportDiagnostic';
const supabaseUrl =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://hkoxhourxwlddgsfdgws.supabase.co';
const serviceKey = getSupabaseSecretKey() || '';
const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Método não permitido.' });
  if (!serviceKey)
    return res.status(503).json({ success: false, error: 'Serviço fiscal indisponível.' });

  const db = createClient(supabaseUrl, serviceKey);
  const authorization = await authorizeFiscalOperator(db, req.headers.authorization);
  if (!authorization.ok)
    return res.status(authorization.status).json({ success: false, error: authorization.message });

  const automatic = req.body?.action === 'process-auto';
  const requestId = automatic ? randomUUID() : String(req.body?.requestId || '');
  let accessKey = normalizeFiscalIdentifier(req.body?.accessKey);
  if (!automatic && !ACCESS_KEY_PATTERN.test(accessKey))
    return res.status(400).json({ success: false, error: 'Chave de acesso inválida.' });
  if (!isUuid(requestId))
    return res.status(400).json({ success: false, error: 'Identificador da solicitação inválido.' });

  const { data: settingsRow, error: settingsError } = await db
    .from('settings')
    .select('data')
    .eq('id', 'app')
    .maybeSingle();
  const configuredCnpj = normalizeFiscalIdentifier(settingsRow?.data?.companyCnpj);
  // This setting gates new 210210 events, not XML retrieval for events already registered.
  const autoScienceEnabled = settingsRow?.data?.autoInboundScienceEnabled === true;
  if (settingsError || !CNPJ_PATTERN.test(configuredCnpj))
    return res.status(409).json({ success: false, error: 'O CNPJ da empresa não está configurado corretamente.' });

  if (automatic) {
    const candidates: any[] = [];
    const xmlCandidates: any[] = [];
    let nextXmlConsultRetryAt: string | null = null;
    let xmlConsultTrackingAvailable = true;
    let foundEligible = false;
    let batchEnvironment: number | null = null;
    for (let offset = 0; candidates.length < 20; offset += 100) {
      const { data: summaries, error: summariesError } = await db
        .from('inbound_invoices')
        .select('id,chave_acesso,modelo,ambiente,destinatario_cnpj,status_sefaz,xml_conteudo,data_emissao')
        .eq('status_sefaz', 'autorizada')
        .ilike('xml_conteudo', '%resNFe%')
        .order('data_emissao', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + 99);
      if (summariesError)
        return res.status(503).json({ success: false, error: 'Não foi possível procurar notas resumo pendentes.' });
      if (!summaries?.length) break;

      const eligible = summaries.filter((invoice: any) => {
        const key = normalizeFiscalIdentifier(invoice.chave_acesso);
        const environment = Number(invoice.ambiente);
        return ACCESS_KEY_PATTERN.test(key) &&
          key.slice(20, 22) === '55' &&
          (environment === 1 || environment === 2) &&
          normalizeFiscalIdentifier(invoice.destinatario_cnpj) === configuredCnpj &&
          String(invoice.modelo || key.slice(20, 22)) === '55' &&
          /<(?:[\w.-]+:)?resNFe\b/i.test(String(invoice.xml_conteudo || ''));
      }).map((invoice: any) => ({
        ...invoice,
        chave_acesso: normalizeFiscalIdentifier(invoice.chave_acesso),
        ambiente: Number(invoice.ambiente),
      }));

      if (eligible.length) {
        foundEligible = true;
        const candidateKeys = eligible.map((invoice: any) => normalizeFiscalIdentifier(invoice.chave_acesso));
        const { data: previousEvents, error: previousEventsError } = await db
          .from('inbound_manifestation_events')
          .select('access_key,environment,status')
          .eq('event_type', '210210')
          .in('access_key', candidateKeys);
        if (previousEventsError)
          return res.status(503).json({ success: false, error: 'Não foi possível confirmar se já existe uma Ciência registrada.' });

        const attemptedKeys = new Set(
          (previousEvents || [])
            .filter((event: any) => event.status !== 'pre_transmission_failed')
            .map((event: any) => `${event.access_key}:${event.environment}`)
        );

        let previousConsults: any[] = [];
        if (xmlConsultTrackingAvailable) {
          const consultResult = await db
            .from('sefaz_inbound_xml_consult_attempts')
            .select('access_key,environment,consulted_at,result')
            .in('access_key', candidateKeys);
          if (consultResult.error) {
            const consultError = consultResult.error;
            const consultTableMissing = ['42P01', 'PGRST205'].includes(consultError.code || '') ||
              (/sefaz_inbound_xml_consult_attempts/i.test(consultError.message || '') &&
                /(does not exist|could not find|not found)/i.test(consultError.message || ''));
            if (!consultTableMissing)
              return res.status(503).json({ success: false, error: 'Não foi possível conferir as consultas automáticas de XML já realizadas.' });
            xmlConsultTrackingAvailable = false;
          } else {
            previousConsults = consultResult.data || [];
          }
        }

        const pending = autoScienceEnabled
          ? eligible.filter((invoice: any) =>
            !attemptedKeys.has(`${normalizeFiscalIdentifier(invoice.chave_acesso)}:${Number(invoice.ambiente)}`)
          )
          : [];
        const pendingXml = xmlConsultTrackingAvailable
          ? selectPendingInboundXmlConsults(eligible, previousEvents || [], previousConsults)
          : [];
        xmlCandidates.push(...pendingXml.slice(0, 20 - xmlCandidates.length));
        const nextRetryAt = xmlConsultTrackingAvailable
          ? getNextInboundXmlConsultRetryAt(eligible, previousEvents || [], previousConsults)
          : null;
        if (nextRetryAt && (!nextXmlConsultRetryAt || Date.parse(nextRetryAt) < Date.parse(nextXmlConsultRetryAt)))
          nextXmlConsultRetryAt = nextRetryAt;

        if (batchEnvironment === null && pending.length)
          batchEnvironment = Number(pending[0].ambiente);
        candidates.push(...pending
          .filter((invoice: any) => Number(invoice.ambiente) === batchEnvironment)
          .slice(0, 20 - candidates.length));
      }

      if (candidates.length >= 20 || summaries.length < 100) break;
    }

    if (!candidates.length && xmlCandidates.length) {
      const authorizationHeader = Array.isArray(req.headers.authorization)
        ? req.headers.authorization[0]
        : req.headers.authorization;
      const consultation = await consultNextRegisteredSummary(
        db,
        configuredCnpj,
        xmlCandidates[0],
        xmlCandidates.length - 1,
        authorizationHeader,
      );
      return res.status(consultation.status).json(consultation.body);
    }

    if (!candidates.length && nextXmlConsultRetryAt) {
      return res.status(200).json({
        success: true,
        skipped: true,
        hasMore: true,
        retryAfter: nextXmlConsultRetryAt,
        xmlLookupPending: true,
        message: 'A busca automática do XML completo aguarda o intervalo da SEFAZ.',
      });
    }

    if (!candidates.length && foundEligible && !xmlConsultTrackingAvailable) {
      return res.status(409).json({
        success: false,
        retryable: false,
        xmlLookupPending: true,
        error: 'Consulta automática do XML pausada: tabela sefaz_inbound_xml_consult_attempts indisponível.',
      });
    }

    if (!candidates.length)
      return res.status(200).json({
        success: true,
        skipped: true,
        message: !autoScienceEnabled
          ? 'A Ciência automática está desativada; a busca automática do XML continua apenas para notas que já têm Ciência registrada.'
          : foundEligible
            ? 'As notas resumo elegíveis já possuem tentativa de Ciência ou consulta de XML registrada.'
            : 'Nenhuma nota resumo elegível para Ciência automática.',
      });

    const pfxBase64 = process.env.NFE_CERTIFICATE_BASE64;
    if (!pfxBase64)
      return res.status(503).json({ success: false, error: 'Certificado digital não configurado no servidor.' });

    const batchResult = await processAutomaticScienceBatch(
      db,
      candidates,
      candidates.length >= 20 || xmlCandidates.length > 0,
      configuredCnpj,
      authorization.userId,
      pfxBase64,
    );
    return res.status(batchResult.status).json(batchResult.body);
  }

  const { data: invoice, error: invoiceError } = await db
    .from('inbound_invoices')
    .select('id,chave_acesso,modelo,ambiente,destinatario_cnpj,status_sefaz,xml_conteudo')
    .eq('chave_acesso', accessKey)
    .maybeSingle();
  if (invoiceError)
    return res.status(503).json({ success: false, error: 'Não foi possível validar a NF-e de entrada.' });
  if (!invoice)
    return res.status(404).json({ success: false, error: 'Importe ou consulte a nota antes de enviar Ciência.' });
  if (Number(invoice.ambiente) !== 1 && Number(invoice.ambiente) !== 2)
    return res.status(409).json({ success: false, error: 'O ambiente fiscal desta nota não está identificado. Consulte a nota novamente pela SEFAZ.' });
  const environment = Number(invoice.ambiente) as 1 | 2;
  if (environment === 1 && !automatic && req.body?.productionConfirmed !== true)
    return res.status(400).json({ success: false, error: 'Confirme explicitamente o envio da Ciência em Produção.' });
  const recipientCnpj = normalizeFiscalIdentifier(invoice.destinatario_cnpj);
  if (recipientCnpj !== configuredCnpj)
    return res.status(409).json({ success: false, error: 'O destinatário da nota não corresponde ao CNPJ configurado para esta empresa.' });

  if (String(invoice.modelo || accessKey.slice(20, 22)) !== '55')
    return res.status(409).json({ success: false, error: 'Ciência do destinatário só pode ser enviada para NF-e modelo 55.' });
  if (!/<(?:[\w.-]+:)?resNFe\b/i.test(String(invoice.xml_conteudo || '')))
    return res.status(409).json({ success: false, error: 'A Ciência está disponível apenas enquanto a SEFAZ fornece o resumo da NF-e.' });

  const pfxBase64 = process.env.NFE_CERTIFICATE_BASE64;
  if (!pfxBase64)
    return res.status(503).json({ success: false, error: 'Certificado digital não configurado no servidor.' });

  let signedXml: string;
  let certificate: ReturnType<typeof extractCertificateAndKey>;
  try {
    certificate = extractCertificateAndKey(pfxBase64, process.env.NFE_CERTIFICATE_PASSWORD || '');
    const eventXml = buildInboundScienceEventXml({
      accessKey,
      environment,
      recipientCnpj,
    });
    signedXml = signNfeEventXml(eventXml, certificate.privateKeyPem, certificate.certDerBase64);
  } catch (error) {
    return res.status(409).json({
      success: false,
      error: error instanceof Error ? error.message : 'Não foi possível preparar a Ciência da Emissão.',
    });
  }

  const { data: batchRows, error: batchError } = await db.rpc(
    'reserve_sefaz_manifestation_batch',
    { p_cnpj: configuredCnpj }
  );
  if (batchError)
    return res.status(503).json({ success: false, retryable: true, error: 'Não foi possível reservar a fila de Ciência por CNPJ.' });
  const batchLease = Array.isArray(batchRows) ? batchRows[0] : batchRows;
  if (!batchLease?.allowed)
    return res.status(429).json({
      success: false,
      skipped: true,
      retryAfter: batchLease?.next_allowed_at || null,
      error: 'Outro lote de Ciência está em processamento ou aguardando o intervalo mínimo por CNPJ.',
    });
  if (!batchLease.claim_token)
    return res.status(503).json({ success: false, retryable: true, error: 'A fila de Ciência foi reservada sem identificador de execução.' });

  const finishBatch = async (cooldownSeconds: 0 | 5 | 3600) => {
    const { data, error } = await db.rpc('finish_sefaz_manifestation_batch', {
      p_cnpj: configuredCnpj,
      p_claim_token: batchLease.claim_token,
      p_cooldown_seconds: cooldownSeconds,
    });
    const finished = Array.isArray(data) ? data[0] : data;
    return error ? null : (finished?.next_allowed_at as string | null) || null;
  };

  const { data: reservation, error: reservationError } = await db.rpc(
    'reserve_inbound_manifestation_event',
    {
      p_access_key: accessKey,
      p_environment: environment,
      p_recipient_cnpj: recipientCnpj,
      p_signed_xml: signedXml,
      p_user_id: authorization.userId,
      p_request_id: requestId,
    }
  );
  if (reservationError) {
    const message = String(reservationError.message || '');
    await finishBatch(0);
    if (message.includes('INBOUND_MANIFESTATION_PREVIOUS_EVENT_PENDING'))
      return res.status(409).json({ success: false, pending: true, error: 'Existe uma tentativa de Ciência com resultado incerto. Não reenvie o evento; reconcilie o histórico fiscal antes de tentar novamente.' });
    if (message.includes('INBOUND_INVOICE_NOT_FOUND'))
      return res.status(404).json({ success: false, error: 'NF-e de entrada não encontrada.' });
    if (message.includes('INBOUND_MANIFESTATION_REQUIRES_SUMMARY'))
      return res.status(409).json({ success: false, error: 'A nota não está mais apenas como resumo.' });
    if (message.includes('INBOUND_MANIFESTATION_ENVIRONMENT_MISMATCH'))
      return res.status(409).json({ success: false, error: 'O ambiente fiscal da nota mudou. Atualize a lista antes de continuar.' });
    if (message.includes('INBOUND_MANIFESTATION_RECIPIENT_MISMATCH'))
      return res.status(409).json({ success: false, error: 'O destinatário da NF-e não corresponde ao CNPJ do evento.' });
    return res.status(409).json({ success: false, error: 'Não foi possível reservar a transmissão da Ciência.' });
  }

  const reservationRow = Array.isArray(reservation) ? reservation[0] : reservation;
  if (!reservationRow?.event_id) {
    await finishBatch(0);
    return res.status(503).json({ success: false, pending: true, error: 'A tentativa foi reservada sem confirmação do histórico. Não reenvie.' });
  }

  if (reservationRow.created !== true) {
    const { data: previousEvent, error: previousError } = await db
      .from('inbound_manifestation_events')
      .select('status,cstat,xmotivo,protocol_number')
      .eq('id', reservationRow.event_id)
      .maybeSingle();
    await finishBatch(0);
    if (previousError || !previousEvent)
      return res.status(503).json({ success: false, pending: true, error: 'A Ciência já possui uma tentativa registrada, mas seu estado não pôde ser consultado.' });
    if (previousEvent.status === 'registered')
      return res.status(200).json({ success: true, alreadyProcessed: true, processed: automatic, cStat: previousEvent.cstat, xMotivo: previousEvent.xmotivo, protocolNumber: previousEvent.protocol_number });
    if (previousEvent.status === 'rejected')
      return res.status(422).json({ success: false, cStat: previousEvent.cstat, xMotivo: previousEvent.xmotivo, error: previousEvent.xmotivo || 'A SEFAZ rejeitou a Ciência.' });
    return res.status(202).json({ success: false, pending: true, error: 'A tentativa anterior ainda está em processamento ou precisa de reconciliação. Nenhum evento novo foi enviado.' });
  }

  let responseXml: string;
  try {
    responseXml = await sendNationalEventOnce({
      environment,
      xmlPayload: signedXml,
      certPem: certificate.certPem,
      privateKeyPem: certificate.privateKeyPem,
    });
  } catch (error) {
    const diagnostic = sefazTransportDiagnostic(error);
    console.error('[inbound-manifestation] Falha no envio de Ciência individual:', diagnostic);
    const preTransmission = isPreTransmissionSefazTransportFailure(error);
    await db
      .from('inbound_manifestation_events')
      .update({
        status: preTransmission ? 'pre_transmission_failed' : 'unknown',
        xmotivo: preTransmission
          ? `Falha local de conexão antes do envio ao Ambiente Nacional (${diagnostic.message}).`
          : 'Transmissão iniciada sem confirmação da resposta do Ambiente Nacional.',
      })
      .eq('id', reservationRow.event_id)
      .eq('status', 'transmitting');
    const nextAllowedAt = await finishBatch(5);
    if (preTransmission) {
      return res.status(503).json({
        success: false,
        pending: false,
        retryable: true,
        retryAfter: nextAllowedAt,
        error: `Não foi possível conectar com segurança ao Ambiente Nacional antes do envio (${diagnostic.code}). Tente novamente.`,
      });
    }
    return res.status(202).json({ success: false, pending: true, retryAfter: nextAllowedAt, error: 'Resultado incerto após o envio. Não reenvie a Ciência até reconciliar a situação fiscal.' });
  }

  const result = parseInboundManifestationResponse(responseXml);
  const { error: updateError } = await db
    .from('inbound_manifestation_events')
    .update({
      status: result.status,
      response_xml: responseXml,
      cstat: result.cStat,
      xmotivo: result.xMotivo,
      protocol_number: result.protocolNumber,
      protocol_date: result.protocolDate,
      confirmed_at: result.status === 'registered' ? new Date().toISOString() : null,
    })
    .eq('id', reservationRow.event_id)
    .eq('status', 'transmitting');
  const sefazBlocked = result.cStat === '656' || /<(?:[\w.-]+:)?cStat\b[^>]*>\s*656\s*<\//i.test(responseXml);
  const nextAllowedAt = await finishBatch(sefazBlocked ? 3600 : 5);
  if (updateError)
    return res.status(503).json({ success: result.status === 'registered', pending: true, retryAfter: sefazBlocked ? nextAllowedAt : undefined, cStat: result.cStat, error: 'A resposta da SEFAZ foi recebida, mas o histórico local precisa de reconciliação. Não reenvie o evento.' });

  if (result.status === 'unknown')
    return res.status(202).json({ success: false, pending: true, retryAfter: nextAllowedAt, cStat: result.cStat, xMotivo: result.xMotivo, error: result.xMotivo || 'O Ambiente Nacional não confirmou o resultado do evento. Não reenvie.' });
  if (result.status === 'rejected')
    return res.status(422).json({ success: false, retryAfter: sefazBlocked ? nextAllowedAt : undefined, sefazBlocked, cStat: result.cStat, xMotivo: result.xMotivo, error: result.xMotivo || 'A SEFAZ rejeitou a Ciência da Emissão.' });

  return res.status(200).json({
    success: true,
    nextAllowedAt,
    processed: automatic,
    cStat: result.cStat,
    xMotivo: result.xMotivo,
    protocolNumber: result.protocolNumber,
    protocolDate: result.protocolDate,
  });
}
