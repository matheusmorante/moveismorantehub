import type { AiCategory } from '../types/aiGatewayTypes';

export type OpenAiRequestKind = 'responses' | 'embeddings';

export interface BuiltOpenAiRequest {
  kind: OpenAiRequestKind;
  requestBody: Record<string, unknown>;
}

function toResponsesInput(payload: unknown): Array<Record<string, unknown>> {
  if (typeof payload === 'string') {
    return [{ role: 'user', content: [{ type: 'input_text', text: payload }] }];
  }

  const entries = Array.isArray(payload) ? payload : [payload];
  return entries.map((entry: any) => {
    const role = entry?.role === 'model' || entry?.role === 'assistant' ? 'assistant' : 'user';
    const parts = Array.isArray(entry?.parts) ? entry.parts : [];
    const content = parts.flatMap((part: any) => {
      if (typeof part?.text === 'string') return [{ type: 'input_text', text: part.text }];
      const image = part?.inlineData || part?.inline_data;
      if (image && typeof image.data === 'string') {
        const mimeType = typeof image.mimeType === 'string' ? image.mimeType : 'image/png';
        return [{ type: 'input_image', image_url: `data:${mimeType};base64,${image.data}` }];
      }
      return [];
    });
    return { role, content };
  });
}

const COMPACT_OPERATION_OUTPUT_LIMITS: Record<string, number> = {
  catalog_extract_color: 256,
  catalog_combo_name: 256,
  catalog_marketplace_title: 384,
  catalog_suggest_prices: 512,
  inbound_single_suggestion: 640,
  parse_receipt_ai: 1280,
};

function resolveMaxOutputTokens(
  operation: string,
  thinkingBudget?: 'low' | 'medium' | 'high'
): number {
  if (thinkingBudget) return 2048;
  return COMPACT_OPERATION_OUTPUT_LIMITS[operation] ?? 2048;
}

function buildPromptCacheKey(operation: string, model: string): string {
  const safeOp = (operation || 'general').replace(/[^a-z0-9_.:-]/gi, '_').slice(0, 64);
  const safeModel = (model || 'gpt-6-luna').replace(/[^a-z0-9_.:-]/gi, '_').slice(0, 40);
  return `morante:${safeOp}:${safeModel}`.slice(0, 128);
}

export function buildOpenAiPayload(options: {
  category: AiCategory;
  model: string;
  imageModel?: string;
  payload: unknown;
  operation: string;
  jsonMode?: boolean;
  thinkingBudget?: 'low' | 'medium' | 'high';
  tools?: unknown[];
}): BuiltOpenAiRequest {
  const { category, model, imageModel = 'gpt-image-2', payload, operation, jsonMode, thinkingBudget, tools = [] } = options;
  const isEmbedding = model.includes('embedding') || operation.includes('embedding');
  if (isEmbedding) {
    const input = Array.isArray(payload)
      ? payload.map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      : typeof payload === 'string'
        ? payload
        : JSON.stringify(payload);
    return {
      kind: 'embeddings',
      requestBody: {
        model: 'text-embedding-3-small',
        input,
      },
    };
  }

  const input = toResponsesInput(payload);
  const responseTools: Array<Record<string, unknown>> = [];
  if (tools.some((tool: any) => tool?.googleSearch || tool?.google_search)) {
    responseTools.push({ type: 'web_search' });
  }
  if (category === 'IMAGE') {
    responseTools.push({ type: 'image_generation', model: imageModel, quality: 'medium', size: 'auto' });
  }

  return {
    kind: 'responses',
    requestBody: {
      model,
      input,
      ...(responseTools.length ? { tools: responseTools } : {}),
      ...(category === 'IMAGE' ? { tool_choice: { type: 'image_generation' } } : {}),
      ...(jsonMode ? { text: { format: { type: 'json_object' } } } : {}),
      ...(thinkingBudget ? { reasoning: { effort: thinkingBudget } } : {}),
      max_output_tokens: resolveMaxOutputTokens(operation, thinkingBudget),
      prompt_cache_key: buildPromptCacheKey(operation, model),
    },
  };
}
