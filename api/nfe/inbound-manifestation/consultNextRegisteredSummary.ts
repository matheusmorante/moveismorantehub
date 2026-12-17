import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeFiscalIdentifier } from '../../../shared-utils/fiscalIdentifiers.js';
import { hasInboundItemCommercialData } from '../../../shared-utils/stock/inboundInvoiceCompleteness.js';
import { INBOUND_XML_CONSULT_RETRY_INTERVAL_MS } from '../inboundXmlConsultQueue';

const DIRECT_CONSULT_INTERVAL_MS = 5 * 60 * 1000;

async function getNextDirectConsultAt(db: SupabaseClient<any>, configuredCnpj: string) {
  const { data } = await db
    .from('sefaz_direct_consult_control')
    .select('next_allowed_at')
    .eq('cnpj', configuredCnpj)
    .maybeSingle();
  return typeof data?.next_allowed_at === 'string'
    ? data.next_allowed_at
    : new Date(Date.now() + DIRECT_CONSULT_INTERVAL_MS).toISOString();
}

export async function consultNextRegisteredSummary(
  db: SupabaseClient<any>,
  configuredCnpj: string,
  invoice: any,
  remainingCount: number,
  authorizationHeader?: string | null,
) {
  const accessKey = normalizeFiscalIdentifier(invoice.chave_acesso);
  const environment = Number(invoice.ambiente) as 1 | 2;
  const environmentName = environment === 1 ? 'production' : 'homologation';
  const normalizedAuthorization = typeof authorizationHeader === 'string' && authorizationHeader.trim()
    ? authorizationHeader.trim()
    : undefined;
  const { data, error } = await db.functions.invoke('sefaz-inbound-sync', {
    body: { accessKey, environment: environmentName },
    ...(normalizedAuthorization ? { headers: { Authorization: normalizedAuthorization } } : {}),
  });

  if (error || !data) {
    const retryAfter = await getNextDirectConsultAt(db, configuredCnpj);
    return {
      status: 202,
      body: {
        success: false,
        pending: true,
        retryable: true,
        hasMore: true,
        retryAfter,
        xmlLookupPending: true,
        error: 'Não foi possível confirmar a consulta automática do XML. A fila tentará novamente após o intervalo da SEFAZ.',
      },
    };
  }

  if (data.code === 'SEFAZ_DIRECT_COOLDOWN') {
    return {
      status: 200,
      body: {
        success: true,
        skipped: true,
        hasMore: true,
        retryAfter: data.retryAfter || await getNextDirectConsultAt(db, configuredCnpj),
        xmlLookupPending: true,
        message: 'A consulta automática do XML aguarda o intervalo de cinco minutos por CNPJ.',
      },
    };
  }

  if (data.success !== true) {
    const retryAfter = typeof data.retryAfter === 'string'
      ? data.retryAfter
      : await getNextDirectConsultAt(db, configuredCnpj);
    return {
      status: 202,
      body: {
        success: false,
        pending: true,
        retryable: true,
        hasMore: true,
        retryAfter,
        sefazBlocked: data.code === 'SEFAZ_RATE_LIMIT' || data.cStat === '656',
        xmlLookupPending: true,
        cStat: typeof data.cStat === 'string' ? data.cStat : null,
        error: typeof data.message === 'string'
          ? data.message
          : 'A SEFAZ ainda não confirmou a consulta automática do XML.',
      },
    };
  }

  const documentKind = data.document?.kind;
  const documentHasCommercialData = data.document?.hasCommercialData !== false;
  let persistedFullXml = false;
  let persistedItemsCount = 0;
  if (documentKind === 'full') {
    const { data: savedInvoice, error: savedInvoiceError } = await db
      .from('inbound_invoices')
      .select('xml_conteudo,itens')
      .eq('id', invoice.id)
      .maybeSingle();
    const hasFullXml = !savedInvoiceError &&
      /<(?:[\w.-]+:)?(?:nfeProc|infNFe)\b/i.test(String(savedInvoice?.xml_conteudo || ''));
    const hasCommercialData = !savedInvoiceError && hasInboundItemCommercialData(savedInvoice?.itens);
    persistedFullXml = hasFullXml && hasCommercialData;
    persistedItemsCount = Array.isArray(savedInvoice?.itens) ? savedInvoice.itens.length : 0;
  }

  const fullWithoutCommercialData = documentKind === 'full' && !documentHasCommercialData;
  const retryNeeded = !persistedFullXml && !fullWithoutCommercialData;
  const attemptResult = persistedFullXml
    ? 'full_received'
    : fullWithoutCommercialData
      ? 'full_without_commercial_data'
      : documentKind === 'summary' || documentKind === 'full'
        ? 'summary'
        : 'no_document';

  const { error: attemptError } = await db
    .from('sefaz_inbound_xml_consult_attempts')
    .upsert({
      access_key: accessKey,
      environment,
      result: attemptResult,
      consulted_at: new Date().toISOString(),
    }, { onConflict: 'access_key,environment' });
  if (attemptError) {
    return {
      status: 503,
      body: {
        success: false,
        retryable: true,
        hasMore: true,
        retryAfter: await getNextDirectConsultAt(db, configuredCnpj),
        xmlLookupPending: true,
        error: 'A consulta terminou, mas não foi possível salvar o horário da próxima tentativa.',
      },
    };
  }

  const retryAfter = remainingCount > 0
    ? await getNextDirectConsultAt(db, configuredCnpj)
    : retryNeeded
      ? new Date(Date.now() + INBOUND_XML_CONSULT_RETRY_INTERVAL_MS).toISOString()
      : null;

  return {
    status: 200,
    body: {
      success: true,
      processed: persistedFullXml,
      xmlCompleted: persistedFullXml,
      xmlItemsCount: persistedItemsCount,
      xmlLookupPending: remainingCount > 0 || retryNeeded,
      hasMore: remainingCount > 0 || retryNeeded,
      retryAfter,
      cStat: typeof data.cStat === 'string' ? data.cStat : null,
      xMotivo: typeof data.xMotivo === 'string' ? data.xMotivo : null,
      message: persistedFullXml
        ? `XML completo e ${persistedItemsCount} itens importados automaticamente da SEFAZ.`
        : fullWithoutCommercialData
          ? 'A SEFAZ retornou o XML com itens sem quantidades ou valores comerciais; a nota permanece marcada como incompleta para conferência.'
          : 'A SEFAZ ainda não disponibilizou o XML completo desta nota; uma nova consulta automática será feita em 15 minutos.',
    },
  };
}
