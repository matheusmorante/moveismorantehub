import type { SupabaseClient } from '@supabase/supabase-js';
import { extractCertificateAndKey } from '../nfeSigner';
import { reconcileNormalSale } from '../normal-sale/outboundAttempt';
import { NORMAL_SALE_RULESET_VERSION } from '../normal-sale/constants';
import { retryHmlTechnical, isHmlRuleSet } from '../emitHmlTechnical';
import { validateStoredRetryDocumentXml } from '../normal-sale/retryXmlValidation';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';

export type RetryResponseMetadata = {
  documentId: string;
  orderId: string;
  accessKey: string;
  nfeNumber: number;
  series: string;
  model: '55' | '65';
  environment: 1 | 2;
};

export type RetryDocument = {
  id: string;
  order_id: string;
  status: string;
  xml_nfe: string | null;
  chave_acesso: string;
  numero_nfe: number;
  serie: string;
  modelo: string;
  ambiente: number;
  motivo_status: string | null;
  fiscal_ruleset_version?: string | null;
};

type ResolveRetryResult =
  | {
      kind: 'continue';
      retryDoc: RetryDocument;
      retryResponseMetadata: RetryResponseMetadata;
      orderId: string;
      model: string;
      selectedEnvironment: number;
    }
  | {
      kind: 'response';
      status: number;
      body: Record<string, unknown>;
      retryResponseMetadata?: RetryResponseMetadata;
    };

export async function resolveRetryDocumentRequest(params: {
  supabase: SupabaseClient<FiscalDatabase>;
  retryDocumentId: string;
  productionConfirmed: boolean;
}): Promise<ResolveRetryResult> {
  const { supabase, retryDocumentId, productionConfirmed } = params;

  const { data, error } = await supabase
    .from('nfe_documents')
    .select('*')
    .eq('id', retryDocumentId)
    .maybeSingle();

  if (error || !data) {
    return {
      kind: 'response',
      status: 404,
      body: {
        success: false,
        error: 'Documento original não encontrado para retransmissão.',
      },
    };
  }

  const retryDoc = data as RetryDocument;
  const orderId = String(retryDoc.order_id || '');
  const model = String(retryDoc.modelo || '');
  const selectedEnvironment = Number(retryDoc.ambiente);

  if (selectedEnvironment === 1) {
    const { data: orderForRetry, error: orderLookupError } = await supabase
      .from('orders')
      .select('order_data')
      .eq('id', orderId)
      .maybeSingle();
    if (orderLookupError || !orderForRetry) {
      return {
        kind: 'response',
        status: 503,
        body: {
          success: false,
          code: 'PRODUCTION_ORDER_GUARD_UNAVAILABLE',
          error: 'Não foi possível confirmar a elegibilidade do pedido antes da retransmissão.',
        },
      };
    }
    if ((orderForRetry.order_data as Record<string, unknown> | null)?.is_test === true) {
      return {
        kind: 'response',
        status: 403,
        body: {
          success: false,
          code: 'TEST_ORDER_PRODUCTION_BLOCKED',
          error: 'Pedidos marcados como teste não podem ser retransmitidos em Produção.',
        },
      };
    }
  }

  if (retryDoc.fiscal_ruleset_version === NORMAL_SALE_RULESET_VERSION) {
    const result = await reconcileNormalSale(supabase, retryDoc.id, true, productionConfirmed);
    return {
      kind: 'response',
      status: result.status,
      body: result.body as Record<string, unknown>,
    };
  }

  if (selectedEnvironment === 1) {
    return {
      kind: 'response',
      status: 503,
      body: {
        success: false,
        code: 'PRODUCTION_FISCAL_RULESET_REQUIRED',
        error:
          'A retransmissão produtiva ainda depende da política fiscal de Produção; nenhum XML HML será convertido ou reutilizado.',
      },
    };
  }

  if (!orderId || ![1, 2].includes(selectedEnvironment) || !['55', '65'].includes(model)) {
    return {
      kind: 'response',
      status: 409,
      body: {
        success: false,
        error: 'Documento original sem pedido, modelo ou ambiente fiscal válido.',
      },
    };
  }

  const retryResponseMetadata: RetryResponseMetadata = {
    documentId: retryDoc.id,
    orderId,
    accessKey: String(retryDoc.chave_acesso || ''),
    nfeNumber: Number(retryDoc.numero_nfe),
    series: String(retryDoc.serie || ''),
    model: model as '55' | '65',
    environment: selectedEnvironment as 1 | 2,
  };

  if (isHmlRuleSet(retryDoc.fiscal_ruleset_version)) {
    const result = await retryHmlTechnical(supabase, retryDoc.id);
    return {
      kind: 'response',
      status: result.status,
      body: result.body as Record<string, unknown>,
      retryResponseMetadata,
    };
  }

  if (retryDoc.status !== 'erro') {
    return {
      kind: 'response',
      status: 409,
      body: {
        success: false,
        ...retryResponseMetadata,
        error: 'Apenas notas em situação de Erro (217) podem ser retransmitidas.',
      },
      retryResponseMetadata,
    };
  }

  if (
    String(retryDoc.motivo_status || '').indexOf('217') === -1 &&
    String(retryDoc.motivo_status || '')
      .toLowerCase()
      .indexOf('não consta') === -1
  ) {
    return {
      kind: 'response',
      status: 400,
      body: {
        success: false,
        ...retryResponseMetadata,
        error:
          'Apenas notas não encontradas na SEFAZ (217) podem ser retransmitidas sem nova numeração.',
      },
      retryResponseMetadata,
    };
  }

  return {
    kind: 'continue',
    retryDoc,
    retryResponseMetadata,
    orderId,
    model,
    selectedEnvironment,
  };
}

type ReactivateRetryResult =
  | {
      kind: 'ready';
      documentId: string;
      signedXml: string;
      retryCertificate: ReturnType<typeof extractCertificateAndKey>;
    }
  | {
      kind: 'response';
      status: number;
      body: Record<string, unknown>;
    };

export async function reactivateRetryDocument(params: {
  supabase: SupabaseClient<FiscalDatabase>;
  retryDoc: RetryDocument;
  retryResponseMetadata?: RetryResponseMetadata;
}): Promise<ReactivateRetryResult> {
  const { supabase, retryDoc, retryResponseMetadata } = params;
  const retryXml = typeof retryDoc.xml_nfe === 'string' ? retryDoc.xml_nfe : '';
  const retryXmlError = await validateStoredRetryDocumentXml({
    xml: retryXml,
    accessKey: String(retryDoc.chave_acesso || ''),
    model: String(retryDoc.modelo),
    environment: Number(retryDoc.ambiente),
    nfeNumber: Number(retryDoc.numero_nfe),
    series: String(retryDoc.serie || ''),
  });
  if (retryXmlError) {
    return {
      kind: 'response',
      status: 409,
      body: {
        success: false,
        ...retryResponseMetadata,
        error: retryXmlError,
      },
    };
  }

  const pfxBase64 = process.env.NFE_CERTIFICATE_BASE64;
  if (!pfxBase64) {
    return {
      kind: 'response',
      status: 503,
      body: {
        success: false,
        ...retryResponseMetadata,
        error: 'Certificado digital A1 não configurado no servidor fiscal.',
      },
    };
  }
  const retryCertificate = extractCertificateAndKey(
    pfxBase64,
    process.env.NFE_CERTIFICATE_PASSWORD || ''
  );

  // Reativa o documento para bloquear concorrência durante a transmissão
  const { data: reactivated, error: reactivateErr } = await supabase
    .from('nfe_documents')
    .update({ status: 'processando', updated_at: new Date().toISOString() })
    .eq('id', retryDoc.id)
    .eq('status', 'erro')
    .select('id')
    .maybeSingle();
  if (reactivateErr || !reactivated) {
    return {
      kind: 'response',
      status: 409,
      body: {
        success: false,
        ...retryResponseMetadata,
        error: 'A nota não pôde ser reativada. Pode já estar em processamento.',
      },
    };
  }

  return {
    kind: 'ready',
    documentId: retryDoc.id,
    signedXml: retryXml, // preserva a assinatura, chave e número da tentativa original
    retryCertificate,
  };
}
