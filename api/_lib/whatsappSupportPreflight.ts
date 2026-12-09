import type { SupabaseClient } from '@supabase/supabase-js';
import {
  resolveWhatsAppSupportCatalogMessage,
  type ResolvedCatalogMessage,
} from '../whatsappSupportCatalogMessage.js';
import type { SendPayload } from '../whatsappSupportSendRequest.js';
import { normalizePhone } from './whatsappSupportJsonRequest.js';
import { withTimeout } from './whatsappSupportQuotaHandler.js';

interface RpcBooleanResponse {
  data: boolean | null;
  error: unknown;
}

interface ConversationRow {
  id: string;
  channel?: string | null;
  business_phone_number_id?: string | null;
  contact_phone?: string | null;
  is_archived?: boolean | null;
}

interface AiSuggestionRow {
  id: string;
  status?: string | null;
  direction?: string | null;
  message_type?: string | null;
  text_content?: string | null;
  raw_payload?: (Record<string, unknown> & { is_suggestion?: unknown }) | null;
  reply_to_wamid?: string | null;
}

interface ReplyTargetRow {
  id: string;
  message_type?: string | null;
  text_content?: string | null;
  provider_message_type?: string | null;
}

interface SettingsRow {
  whatsappConfig?: { phoneNumberId?: unknown; catalogId?: unknown } | null;
}

export type SupportPreflightResult =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      message: string;
      phoneNumberId: string;
      catalogId: string;
      accessToken: string;
      recipient: string;
      aiSuggestionRawPayload: Record<string, unknown> | null;
      replyToMessageId: string | null;
      nativeProducts: ResolvedCatalogMessage['nativeProducts'];
    };

export async function validateSupportConversationAndTargets(params: {
  userDb: SupabaseClient;
  payload: SendPayload;
  initialMessage: string;
}): Promise<SupportPreflightResult> {
  const { userDb, payload } = params;
  let message = params.initialMessage;

  const permission = (await withTimeout(
    userDb.rpc('customer_support_can_view'),
    12_000,
  )) as RpcBooleanResponse;
  if (permission.error) {
    return { ok: false, status: 503, error: 'Não foi possível validar o acesso à Central.' };
  }
  if (permission.data !== true) {
    return { ok: false, status: 403, error: 'Sem permissão para usar a Central de Atendimento.' };
  }

  const conversationResult = await withTimeout(
    userDb
      .from('whatsapp_conversations')
      .select('id,channel,business_phone_number_id,contact_phone,is_archived')
      .eq('id', payload.conversationId)
      .maybeSingle<ConversationRow>(),
    12_000,
  );
  if (conversationResult.error) {
    return { ok: false, status: 503, error: 'Não foi possível validar a conversa.' };
  }
  const conversation = conversationResult.data;
  if (!conversation) {
    return { ok: false, status: 404, error: 'Conversa não encontrada.' };
  }
  if (conversation.channel && conversation.channel !== 'whatsapp') {
    return {
      ok: false,
      status: 409,
      error: 'O envio por Instagram e Messenger ainda não está configurado.',
    };
  }
  if (conversation.is_archived) {
    return { ok: false, status: 409, error: 'Reabra o atendimento antes de enviar uma mensagem.' };
  }

  let aiSuggestionRawPayload: Record<string, unknown> | null = null;
  if (payload.aiSuggestionMessageId) {
    if (payload.file || payload.contact || payload.catalogSelection || payload.forwarded) {
      return {
        ok: false,
        status: 400,
        error: 'Uma sugestão da IA só pode ser aprovada como mensagem de texto.',
      };
    }
    const suggestionResult = await withTimeout(
      userDb
        .from('whatsapp_messages')
        .select('id,status,direction,message_type,text_content,raw_payload,reply_to_wamid')
        .eq('id', payload.aiSuggestionMessageId)
        .eq('conversation_id', payload.conversationId)
        .maybeSingle<AiSuggestionRow>(),
      12_000,
    );
    if (suggestionResult.error) {
      return { ok: false, status: 503, error: 'Não foi possível validar a sugestão da IA.' };
    }
    const suggestion = suggestionResult.data;
    if (
      !suggestion ||
      suggestion.status !== 'suggested' ||
      suggestion.direction !== 'outbound' ||
      suggestion.message_type !== 'text' ||
      suggestion.raw_payload?.is_suggestion !== true ||
      String(suggestion.text_content || '').trim() !== message
    ) {
      return {
        ok: false,
        status: 409,
        error: 'Esta sugestão já foi aprovada ou não está mais disponível.',
      };
    }
    if (payload.replyToWamid && payload.replyToWamid !== suggestion.reply_to_wamid) {
      return {
        ok: false,
        status: 400,
        error: 'A referência da sugestão não corresponde à conversa.',
      };
    }
    if (suggestion.reply_to_wamid) payload.replyToWamid = String(suggestion.reply_to_wamid);
    aiSuggestionRawPayload = suggestion.raw_payload ?? null;
  }

  let replyToMessageId: string | null = null;
  if (payload.replyToWamid) {
    const replyTargetResult = await withTimeout(
      userDb
        .from('whatsapp_messages')
        .select('id,message_type,text_content,provider_message_type:raw_payload->>provider_message_type')
        .eq('conversation_id', payload.conversationId)
        .eq('api_message_id', payload.replyToWamid)
        .maybeSingle<ReplyTargetRow>(),
      12_000,
    );
    if (replyTargetResult.error) {
      return { ok: false, status: 503, error: 'Não foi possível validar a mensagem citada.' };
    }
    const replyTarget = replyTargetResult.data;
    const isLegacyRevocation =
      typeof replyTarget?.text_content === 'string' &&
      /a central ainda não consegue exibir este tipo de mensagem\s*\(\s*revoke\s*\)\./i.test(
        replyTarget.text_content,
      );
    const providerMessageType = replyTarget?.provider_message_type ?? '';
    const isNonReplyableProviderEvent = ['reaction', 'system', 'request_welcome'].includes(
      providerMessageType,
    );
    if (
      !replyTarget ||
      ['internal_note', 'system_event', 'deleted'].includes(replyTarget.message_type ?? '') ||
      isLegacyRevocation ||
      isNonReplyableProviderEvent
    ) {
      return {
        ok: false,
        status: 400,
        error: 'A mensagem selecionada não pode ser respondida nesta conversa.',
      };
    }
    replyToMessageId = String(replyTarget.id);
  }

  const testArtifactResult = await withTimeout(
    userDb
      .from('whatsapp_messages')
      .select('id')
      .eq('conversation_id', payload.conversationId)
      .contains('raw_payload', { testArtifact: { is_test: true } })
      .limit(1),
    12_000,
  );
  if (testArtifactResult.error) {
    return { ok: false, status: 503, error: 'Não foi possível validar a origem da conversa.' };
  }
  if ((testArtifactResult.data || []).length > 0) {
    return { ok: false, status: 403, error: 'Conversas de teste não podem enviar mensagens a clientes.' };
  }

  let nativeProducts: ResolvedCatalogMessage['nativeProducts'];
  if (payload.catalogSelection) {
    const resolvedCatalog = await resolveWhatsAppSupportCatalogMessage(
      userDb,
      payload.catalogSelection,
      message,
      withTimeout,
    );
    message = resolvedCatalog.text;
    nativeProducts = resolvedCatalog.nativeProducts;
  }

  const settingsResult = await withTimeout(
    userDb
      .from('settings')
      .select('whatsappConfig:data->whatsappConfig')
      .eq('id', 'app')
      .maybeSingle<SettingsRow>(),
    12_000,
  );
  if (settingsResult.error) {
    return { ok: false, status: 503, error: 'Não foi possível carregar a configuração do WhatsApp.' };
  }

  const whatsappConfig = settingsResult.data?.whatsappConfig;
  const phoneNumberId =
    typeof whatsappConfig?.phoneNumberId === 'string' ? whatsappConfig.phoneNumberId.trim() : '';
  const catalogId =
    typeof whatsappConfig?.catalogId === 'string' ? whatsappConfig.catalogId.trim() : '';
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  if (!/^\d{1,32}$/.test(phoneNumberId) || phoneNumberId !== conversation.business_phone_number_id || !accessToken) {
    return { ok: false, status: 503, error: 'O canal WhatsApp desta conversa não está conectado.' };
  }

  const recipient = normalizePhone(String(conversation.contact_phone || ''));
  if (!/^\d{10,15}$/.test(recipient)) {
    return { ok: false, status: 400, error: 'Telefone da conversa inválido.' };
  }

  return {
    ok: true,
    message,
    phoneNumberId,
    catalogId,
    accessToken,
    recipient,
    aiSuggestionRawPayload,
    replyToMessageId,
    nativeProducts,
  };
}
