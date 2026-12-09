export interface GraphApiErrorPayload {
  error?: {
    code?: unknown;
    message?: unknown;
  };
  messages?: Array<{ id?: unknown }>;
}

export type DispatchGraphMessageResult =
  | { ok: true; apiMessageId: string; outboundRequestedAt: string }
  | {
      ok: false;
      httpStatus: number;
      error: string;
      quotaStatus: 'failed' | 'uncertain';
      outcomeUncertain?: true;
      revertSuggestion: boolean;
    };

export function metaErrorMessage(data: GraphApiErrorPayload): string {
  const code = Number(data.error?.code);
  if (code === 131047) {
    return 'A Meta recusou a mensagem: fora da janela de 24 horas, o WhatsApp exige um modelo aprovado.';
  }
  if (code === 131030) return 'O WhatsApp não reconheceu este telefone como destinatário autorizado.';
  if (code === 131026) return 'O WhatsApp não conseguiu entregar a mensagem a este contato.';
  return 'O WhatsApp recusou o envio. Confira o arquivo e a conexão do canal.';
}

export async function dispatchWhatsAppGraphMessage(params: {
  fetchMeta: typeof fetch;
  graphVersion: string;
  phoneNumberId: string;
  accessToken: string;
  graphPayload: Record<string, unknown>;
  hasNativeProducts: boolean;
}): Promise<DispatchGraphMessageResult> {
  const { fetchMeta, graphVersion, phoneNumberId, accessToken, graphPayload, hasNativeProducts } =
    params;
  const sendController = new AbortController();
  const sendTimeout = setTimeout(() => sendController.abort(), 25_000);
  const outboundRequestedAt = new Date().toISOString();

  let graphResponse: Response;
  try {
    graphResponse = await fetchMeta(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(graphPayload),
      signal: sendController.signal,
    });
  } catch (err: unknown) {
    console.warn('[WhatsApp Central] Erro de transporte ao chamar Meta Graph API:', err);
    return {
      ok: false,
      httpStatus: sendController.signal.aborted ? 504 : 502,
      error: 'Resultado do envio incerto. Atualize a conversa antes de tentar novamente.',
      quotaStatus: 'uncertain',
      outcomeUncertain: true,
      revertSuggestion: false,
    };
  } finally {
    clearTimeout(sendTimeout);
  }

  let graphData: GraphApiErrorPayload = {};
  try {
    graphData = (await graphResponse.json()) as GraphApiErrorPayload;
  } catch (err: unknown) {
    console.warn('[WhatsApp Central] Resposta da Meta sem JSON válido:', err);
  }

  if (!graphResponse.ok) {
    const isUncertain = graphResponse.status >= 500;
    const metaErrorCode = Number(graphData.error?.code);
    return {
      ok: false,
      httpStatus: metaErrorCode === 131047 ? 422 : 502,
      error:
        metaErrorCode === 131047
          ? metaErrorMessage(graphData)
          : hasNativeProducts
            ? 'A Meta recusou o card nativo. Confira a conexão do canal, o catálogo vinculado e se os produtos estão sincronizados e publicados.'
            : metaErrorMessage(graphData),
      quotaStatus: isUncertain ? 'uncertain' : 'failed',
      ...(isUncertain ? { outcomeUncertain: true as const } : {}),
      revertSuggestion: !isUncertain,
    };
  }

  const apiMessageId = typeof graphData.messages?.[0]?.id === 'string' ? graphData.messages[0].id : '';
  if (!apiMessageId) {
    return {
      ok: false,
      httpStatus: 502,
      error: 'A Meta não confirmou o identificador da mensagem. Atualize a conversa antes de tentar novamente.',
      quotaStatus: 'uncertain',
      outcomeUncertain: true,
      revertSuggestion: false,
    };
  }

  return { ok: true, apiMessageId, outboundRequestedAt };
}
