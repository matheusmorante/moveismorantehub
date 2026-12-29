import type { AiCategory } from '../types/aiGatewayTypes';
import type { OpenAiRequestKind } from './openAiPayloadBuilder';

const USD_TO_BRL_RATE = 5.6;
const PRICE_PER_MILLION_USD = {
  lunaInput: 0.1,
  lunaOutput: 0.5,
  embeddingInput: 0.02,
} as const;

export function calculateOpenAiCost(
  category: AiCategory,
  kind: OpenAiRequestKind,
  payload: unknown,
  usage?: Record<string, any>,
  isServerCacheHit = false
) {
  if (isServerCacheHit) {
    return {
      units: 0,
      costEstimated: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
  }

  const promptTokens = Number(usage?.input_tokens ?? usage?.prompt_tokens ?? 0);
  const completionTokens = Number(usage?.output_tokens ?? usage?.completion_tokens ?? 0);
  const cachedTokens = Math.min(
    promptTokens,
    Number(
      usage?.input_tokens_details?.cached_tokens ??
        usage?.prompt_tokens_details?.cached_tokens ??
        usage?.cached_tokens ??
        0
    )
  );
  const uncachedPromptTokens = Math.max(0, promptTokens - cachedTokens);
  const totalTokens = Number(usage?.total_tokens ?? 0) || promptTokens + completionTokens;
  const fallbackChars =
    typeof payload === 'string'
      ? payload.length
      : Array.isArray(payload)
        ? payload.reduce((sum, item) => sum + (typeof item === 'string' ? item.length : 40), 0)
        : 100;
  const units = Math.max(1, totalTokens || Math.ceil(fallbackChars / 4));

  let costEstimated = 0;
  if (category === 'IMAGE') {
    // Reserva conservadora compatível com o teto mensal histórico de R$ 30,00 para imagens.
    costEstimated = 0.2;
  } else if (kind === 'embeddings') {
    costEstimated = (promptTokens * PRICE_PER_MILLION_USD.embeddingInput * USD_TO_BRL_RATE) / 1_000_000;
  } else {
    const effectiveInputUsd =
      uncachedPromptTokens * PRICE_PER_MILLION_USD.lunaInput +
      cachedTokens * (PRICE_PER_MILLION_USD.lunaInput * 0.5);
    costEstimated =
      ((effectiveInputUsd + completionTokens * PRICE_PER_MILLION_USD.lunaOutput) *
        USD_TO_BRL_RATE) /
      1_000_000;
  }

  return {
    units,
    costEstimated: Number(costEstimated.toFixed(6)),
    promptTokens,
    completionTokens,
    totalTokens,
  };
}
