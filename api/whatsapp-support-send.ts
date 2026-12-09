import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateErpRequest, hasErpPermission } from '../erp/api/_lib/authenticatedErpRequest.js';
import type { CustomerSupportWhatsAppSendQuota } from '../shared-utils/customerSupportWhatsAppSendQuota.js';
import { getSupabaseSecretKey } from './supabaseSecretKey.js';
import { RequestBodyError } from './whatsappSupportRequestError.js';
import {
  classifyWhatsAppSupportFile,
  type WhatsAppSupportContentType,
} from './whatsappSupportFileClassifier.js';
import type { SendPayload } from './whatsappSupportSendRequest.js';
import { uploadWhatsAppSupportMedia } from './whatsappSupportMediaUploader.js';
import { buildWhatsAppSupportGraphPayload } from './whatsappSupportPayloadBuilder.js';
import {
  claimAiSuggestion,
  revertAiSuggestionClaim,
  persistWhatsAppSupportOutboundMessage,
} from './whatsappSupportMessagePersistence.js';
import { markLatestCustomerMessageAsRead } from '../erp/src/pages/utils/customerSupport/messageContent/whatsappReadReceipt.js';
import {
  handleGetSendQuota,
  quotaWaitLabel,
  responseJson,
  withTimeout,
} from './_lib/whatsappSupportQuotaHandler.js';
import {
  MAX_WHATSAPP_UPLOAD_BYTES,
  parseWhatsAppSupportSendRequest,
} from './_lib/whatsappSupportJsonRequest.js';
import { validateSupportConversationAndTargets } from './_lib/whatsappSupportPreflight.js';
import { dispatchWhatsAppGraphMessage } from './_lib/whatsappSupportMetaTransport.js';

export { classifyWhatsAppSupportFile };

const GRAPH_VERSION = 'v26.0';

export function createWhatsAppSupportSendHandler(dependencies: { fetchMeta?: typeof fetch } = {}) {
  const fetchMeta = dependencies.fetchMeta || ((input, init) => globalThis.fetch(input, init));

  return async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method === 'GET') return handleGetSendQuota(req, res, fetchMeta);
    if (req.method !== 'POST') return responseJson(res, 405, { error: 'Método não permitido.' });

    let payload: SendPayload;
    try {
      payload = await parseWhatsAppSupportSendRequest(req);
    } catch (error) {
      if (error instanceof RequestBodyError) {
        return responseJson(res, error.statusCode, { error: error.message });
      }
      console.warn('[WhatsApp Central] Falha inesperada ao interpretar solicitação de envio:', error);
      return responseJson(res, 400, { error: 'Solicitação inválida.' });
    }

    const initialMessage = payload.message.trim();
    if ((!initialMessage && !payload.file && !payload.contact && !payload.catalogSelection) || initialMessage.length > 4096) {
      return responseJson(res, 400, {
        error: 'Escreva uma mensagem ou adicione um anexo. O texto pode ter até 4096 caracteres.',
      });
    }
    if (payload.file && payload.file.bytes.byteLength > MAX_WHATSAPP_UPLOAD_BYTES) {
      return responseJson(res, 413, { error: 'Cada arquivo deve ter no máximo 4 MB nesta central.' });
    }
    if (payload.file && initialMessage.length > 1024) {
      return responseJson(res, 400, { error: 'A legenda do anexo pode ter até 1024 caracteres.' });
    }

    let context: Awaited<ReturnType<typeof authenticateErpRequest>>;
    try {
      context = await authenticateErpRequest(req, res);
    } catch (error) {
      console.warn('[WhatsApp Central] Falha inesperada na autenticação da central:', error);
      context = null;
    }
    if (!context) return;
    if (!hasErpPermission(context, 'viewCustomerSupport')) {
      return responseJson(res, 403, { error: 'Você não tem acesso à Central de Atendimento.' });
    }

    let finishQuotaReservation: ((status: 'sent' | 'failed' | 'uncertain' | 'released') => Promise<void>) | null = null;
    try {
      const preflight = await validateSupportConversationAndTargets({
        userDb: context.userDb,
        payload,
        initialMessage,
      });
      if (!preflight.ok) {
        return responseJson(res, preflight.status, { error: preflight.error });
      }

      const {
        message,
        phoneNumberId,
        catalogId,
        accessToken,
        recipient,
        aiSuggestionRawPayload,
        replyToMessageId,
        nativeProducts,
      } = preflight;

      const supabaseUrl = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || '';
      const supabaseSecret = getSupabaseSecretKey();
      if (!supabaseUrl || !supabaseSecret) {
        return responseJson(res, 503, { error: 'Persistência do histórico indisponível.' });
      }
      const adminDb = createClient(supabaseUrl, supabaseSecret, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      let mediaId: string | null = null;
      let mediaMimeType: string | null = null;
      let mediaFilename: string | null = null;
      let mediaType: WhatsAppSupportContentType | undefined;

      if (payload.file) {
        const uploadResult = await uploadWhatsAppSupportMedia({
          fetchMeta,
          phoneNumberId,
          accessToken,
          file: payload.file,
          graphVersion: GRAPH_VERSION,
        });
        if (uploadResult.errorStatus && uploadResult.errorMessage) {
          return responseJson(res, uploadResult.errorStatus, { error: uploadResult.errorMessage });
        }
        mediaId = uploadResult.mediaId;
        mediaType = uploadResult.messageType;
        mediaMimeType = uploadResult.mediaMimeType;
        mediaFilename = uploadResult.mediaFilename;
      }

      const payloadResult = buildWhatsAppSupportGraphPayload({
        recipient,
        message,
        contact: payload.contact,
        file: payload.file,
        mediaId,
        mediaType,
        mediaMimeType,
        mediaFilename,
        nativeProducts,
        catalogId,
        replyToWamid: payload.replyToWamid,
      });

      if (payloadResult.catalogError) {
        return responseJson(res, payloadResult.catalogError.status, {
          error: payloadResult.catalogError.message,
        });
      }

      const { graphPayload, messageType, storedText } = payloadResult;

      let quotaResult: { data: unknown; error: unknown } | null = null;
      try {
        quotaResult = await withTimeout(
          adminDb.rpc('customer_support_outside_window_quota', {
            p_business_phone_number_id: phoneNumberId,
            p_conversation_id: payload.conversationId,
            p_source: 'central',
            p_reserve: true,
          }),
          12_000,
        );
      } catch (error) {
        console.warn('[WhatsApp Central] Timeout/falha ao consultar cota de envio:', error);
      }
      if (quotaResult?.error || !quotaResult?.data || typeof quotaResult.data !== 'object') {
        return responseJson(res, 503, { error: 'Não foi possível validar a cota de envio. Tente novamente.' });
      }
      const quota = quotaResult.data as CustomerSupportWhatsAppSendQuota & { exempt?: boolean };
      if (typeof quota.allowed !== 'boolean') {
        return responseJson(res, 503, { error: 'Não foi possível validar a cota de envio.' });
      }
      if (!quota.allowed) {
        const retryLabel =
          quota.retry_after_seconds > 0
            ? ` Tente novamente em ${quotaWaitLabel(quota.retry_after_seconds)}.`
            : '';
        return responseJson(res, 429, {
          error: `Cota de envio atingida: ${quota.minute_remaining}/${quota.minute_limit} por minuto e ${quota.hour_remaining}/${quota.hour_limit} por hora.${retryLabel}`,
          quota,
        });
      }
      const quotaReservationId = typeof quota.reservation_id === 'string' ? quota.reservation_id : '';
      if (!quotaReservationId && quota.exempt !== true) {
        return responseJson(res, 503, { error: 'Não foi possível reservar uma vaga de envio.' });
      }

      const finishQuota = async (status: 'sent' | 'failed' | 'uncertain' | 'released') => {
        if (!quotaReservationId) return;
        try {
          await withTimeout(
            adminDb.rpc('customer_support_finish_whatsapp_send_quota', {
              p_reservation_id: quotaReservationId,
              p_status: status,
            }),
            8_000,
          );
        } catch (error) {
          console.warn('[WhatsApp Central] Falha ao concluir reserva de cota:', error);
        }
      };
      finishQuotaReservation = finishQuota;

      if (payload.aiSuggestionMessageId) {
        try {
          const claimResult = await claimAiSuggestion({
            adminDb,
            conversationId: payload.conversationId,
            aiSuggestionMessageId: payload.aiSuggestionMessageId,
            withTimeout,
          });
          if (claimResult.errorStatus && claimResult.errorMessage) {
            await finishQuota('released');
            return responseJson(res, claimResult.errorStatus, { error: claimResult.errorMessage });
          }
        } catch (error) {
          console.warn('[WhatsApp Central] Erro ao reservar sugestão da IA:', error);
          await finishQuota('released');
          return responseJson(res, 503, { error: 'Não foi possível reservar a sugestão da IA para envio.' });
        }
      }

      const dispatchResult = await dispatchWhatsAppGraphMessage({
        fetchMeta,
        graphVersion: GRAPH_VERSION,
        phoneNumberId,
        accessToken,
        graphPayload: graphPayload as Record<string, unknown>,
        hasNativeProducts: Boolean(nativeProducts),
      });

      if (!dispatchResult.ok) {
        await finishQuota(dispatchResult.quotaStatus);
        if (payload.aiSuggestionMessageId && dispatchResult.revertSuggestion) {
          await revertAiSuggestionClaim(
            adminDb,
            payload.conversationId,
            payload.aiSuggestionMessageId,
            withTimeout,
          );
        }
        return responseJson(res, dispatchResult.httpStatus, {
          error: dispatchResult.error,
          ...(dispatchResult.outcomeUncertain ? { outcomeUncertain: true } : {}),
        });
      }

      const { apiMessageId, outboundRequestedAt } = dispatchResult;
      await finishQuota('sent');

      const sendAt = new Date().toISOString();
      let authorName = 'Atendente';
      try {
        const profileResult = await withTimeout(
          context.userDb.from('profiles').select('full_name').eq('id', context.userId).maybeSingle(),
          8_000,
        );
        authorName = String(profileResult?.data?.full_name || 'Atendente').slice(0, 100);
      } catch (error) {
        console.warn('[WhatsApp Central] Falha ao ler nome do atendente:', error);
      }

      const readReceiptPromise = markLatestCustomerMessageAsRead(adminDb, {
        conversationId: payload.conversationId,
        businessPhoneNumberId: phoneNumberId,
        accessToken,
        beforeTimestamp: outboundRequestedAt,
        fetchMeta,
      });

      const [persistenceOutcome, readReceiptOutcome] = await Promise.allSettled([
        persistWhatsAppSupportOutboundMessage({
          adminDb,
          payload,
          apiMessageId,
          messageType,
          storedText,
          mediaId,
          mediaMimeType,
          mediaFilename,
          message,
          replyToMessageId,
          sendAt,
          userId: context.userId,
          authorName,
          aiSuggestionRawPayload,
          nativeProducts,
          withTimeout,
        }),
        readReceiptPromise,
      ]);

      if (readReceiptOutcome.status === 'fulfilled' && readReceiptOutcome.value === 'failed') {
        console.warn('[WhatsApp Central] A mensagem foi enviada, mas a confirmação de leitura não foi aceita pela Meta.');
      }
      const persistenceResult =
        persistenceOutcome.status === 'fulfilled'
          ? persistenceOutcome.value
          : { success: false, warning: 'Não foi possível persistir a mensagem enviada.' };

      if (!persistenceResult.success) {
        return responseJson(res, 200, {
          accepted: true,
          persisted: false,
          apiMessageId,
          warning: persistenceResult.warning,
        });
      }

      return responseJson(res, 200, { accepted: true, persisted: true, apiMessageId });
    } catch (error) {
      await finishQuotaReservation?.('released');
      if (error instanceof RequestBodyError) {
        return responseJson(res, error.statusCode, { error: error.message });
      }
      return responseJson(res, 503, { error: 'Não foi possível validar e preparar o envio. Tente novamente.' });
    }
  };
}

export default createWhatsAppSupportSendHandler();
