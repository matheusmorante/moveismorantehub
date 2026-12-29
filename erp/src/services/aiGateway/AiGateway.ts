import { AiCategory, AiRequestOptions, AiResponse } from './types/aiGatewayTypes';
import { AI_LIMITS, AI_MODELS, CHARACTERISTICS_AI_LIMITS } from './config/aiLimitsConfig';
import { AiDeduplicator } from './core/AiDeduplicator';
import { AiConcurrencyLimiter } from './core/AiConcurrencyLimiter';
import { AiCircuitBreaker } from './core/AiCircuitBreaker';
import { AiQuotaManager } from './core/AiQuotaManager';
import { supabase } from '../../pages/utils/supabaseConfig';
import { parseOpenAiResponse } from './core/parseOpenAiResponse';
import { AiLatencyTracker } from './core/AiLatencyTracker';
import { inferModuleFromOperation } from '../apiMonitoring/apiModuleMapper';
import { clearModelAiQuotaAlert } from './aiQuotaNotifier';
import { withTimeout } from '../../../../shared-utils/core/withTimeout';
import { buildOpenAiPayload } from './core/openAiPayloadBuilder';
import { calculateOpenAiCost } from './core/openAiCostCalculator';
import { AiGatewayUsageLogger } from './core/aiGatewayUsageLogger';

const EMBEDDING_CACHE_STORAGE_KEY = 'morante_openai_embeddings_cache_v1';
const EMBEDDING_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MEMORY_EMBEDDINGS = 500;
const MAX_PERSISTED_EMBEDDINGS = 40;
const EMBEDDING_BATCH_CHUNK_SIZE = 64;
const MAX_RESPONSE_CACHE_ENTRIES = 100;

/**
 * Operações determinísticas ou de extração estruturada elegíveis a cache curto em memória.
 * Operações criativas (descrições livres), fiscais e geração de imagens ficam fora deste cache.
 */
const CACHEABLE_TEXT_OPERATIONS_TTL_MS: Record<string, number> = {
  catalog_extract_color: 30 * 60 * 1000,
  catalog_combo_name: 30 * 60 * 1000,
  catalog_marketplace_title: 15 * 60 * 1000,
  catalog_suggest_prices: 15 * 60 * 1000,
  catalog_extract_technical_specs: 15 * 60 * 1000,
  inbound_single_suggestion: 30 * 60 * 1000,
  inbound_batch_suggestions: 30 * 60 * 1000,
  parse_receipt_ai: 15 * 60 * 1000,
};

interface CachedEmbeddingEntry {
  embedding: number[];
  timestamp: number;
}

interface CachedResponseEntry {
  data: unknown;
  modelUsed: string;
  expiresAt: number;
}

const normalizeEmbeddingKey = (text: string): string =>
  (text || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

const loadPersistedEmbeddingCache = (): Map<string, CachedEmbeddingEntry> => {
  const map = new Map<string, CachedEmbeddingEntry>();
  if (typeof window === 'undefined' || !window.localStorage) return map;
  try {
    const raw = window.localStorage.getItem(EMBEDDING_CACHE_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      parsed.forEach(([key, entry]: [unknown, any]) => {
        if (
          typeof key === 'string' &&
          Array.isArray(entry?.embedding) &&
          entry.embedding.length > 0 &&
          typeof entry?.timestamp === 'number' &&
          now - entry.timestamp < EMBEDDING_CACHE_TTL_MS
        ) {
          map.set(key, { embedding: entry.embedding, timestamp: entry.timestamp });
        }
      });
    }
  } catch {
    /* ignore corrupted cache */
  }
  return map;
};

const embeddingCache = loadPersistedEmbeddingCache();
const deterministicResponseCache = new Map<string, CachedResponseEntry>();
let persistEmbeddingTimer: ReturnType<typeof setTimeout> | null = null;

const schedulePersistEmbeddingCache = (): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (persistEmbeddingTimer) clearTimeout(persistEmbeddingTimer);
  persistEmbeddingTimer = setTimeout(() => {
    try {
      const now = Date.now();
      const entries = Array.from(embeddingCache.entries())
        .filter(([, entry]) => now - entry.timestamp < EMBEDDING_CACHE_TTL_MS)
        .slice(-MAX_PERSISTED_EMBEDDINGS);
      window.localStorage.setItem(EMBEDDING_CACHE_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      /* ignore quota errors */
    }
  }, 1000);
};

const getCachedEmbedding = (key: string): number[] | null => {
  const entry = embeddingCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= EMBEDDING_CACHE_TTL_MS) {
    embeddingCache.delete(key);
    return null;
  }
  return entry.embedding;
};

const setCachedEmbedding = (key: string, embedding: number[]): void => {
  if (!embeddingCache.has(key) && embeddingCache.size >= MAX_MEMORY_EMBEDDINGS) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, { embedding, timestamp: Date.now() });
  schedulePersistEmbeddingCache();
};

const setCachedResponse = (hash: string, data: unknown, modelUsed: string, ttlMs: number): void => {
  if (!deterministicResponseCache.has(hash) && deterministicResponseCache.size >= MAX_RESPONSE_CACHE_ENTRIES) {
    const oldestKey = deterministicResponseCache.keys().next().value;
    if (oldestKey) deterministicResponseCache.delete(oldestKey);
  }
  deterministicResponseCache.set(hash, {
    data,
    modelUsed,
    expiresAt: Date.now() + ttlMs,
  });
};

export class AiGateway {
  public static clearCaches(): void {
    embeddingCache.clear();
    deterministicResponseCache.clear();
    if (persistEmbeddingTimer) {
      clearTimeout(persistEmbeddingTimer);
      persistEmbeddingTimer = null;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(EMBEDDING_CACHE_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
  }

  /**
   * Ponto de entrada para geração de texto com GPT-6 Luna.
   * Usado para descrições, categorias, títulos, atributos e extrações leves.
   */
  public static async requestText(
    options: Omit<AiRequestOptions, 'category'>
  ): Promise<AiResponse<string>> {
    return this.execute<string>({ ...options, category: 'TEXT', tier: options.tier || 'lite' });
  }

  /**
   * Ponto de entrada para tarefas de raciocínio estruturado e fiscais com GPT-6 Luna.
   * Usado para sugestão de NCM, regras tributárias e casos difíceis com thinking low/medium.
   */
  public static async requestReasoning(
    options: Omit<AiRequestOptions, 'category' | 'tier'>
  ): Promise<AiResponse<string>> {
    return this.execute<string>({
      ...options,
      category: 'TEXT',
      tier: 'reasoning',
      model: AI_MODELS.REASONING,
      thinkingBudget: options.thinkingBudget || 'low',
    });
  }

  /**
   * Ponto de entrada para embeddings e busca vetorial com o modelo OpenAI especializado.
   */
  public static async requestEmbedding(
    text: string,
    moduleSource = 'general'
  ): Promise<AiResponse<number[]>> {
    const startTime = Date.now();
    const key = normalizeEmbeddingKey(text);
    if (key) {
      const cached = getCachedEmbedding(key);
      if (cached) {
        return {
          success: true,
          data: cached,
          category: 'TEXT',
          modelUsed: AI_MODELS.EMBEDDING,
          executionTimeMs: Date.now() - startTime,
        };
      }
    }

    const res = await this.execute<number[]>({
      operation: 'generate_embedding',
      payload: text,
      category: 'TEXT',
      tier: 'embedding',
      model: AI_MODELS.EMBEDDING,
      moduleSource,
    });
    if (res.success && key && Array.isArray(res.data) && res.data.length > 0) {
      setCachedEmbedding(key, res.data);
    }
    return res;
  }

  /**
   * Gera múltiplos embeddings em lote (1 chamada por chunk de até 64 textos),
   * reaproveitando cache local e deduplicando textos repetidos.
   */
  public static async requestEmbeddingsBatch(
    texts: string[],
    moduleSource = 'general'
  ): Promise<AiResponse<number[][]>> {
    const startTime = Date.now();
    if (!Array.isArray(texts) || texts.length === 0) {
      return {
        success: true,
        data: [],
        category: 'TEXT',
        modelUsed: AI_MODELS.EMBEDDING,
        executionTimeMs: 0,
      };
    }

    const resolved: Array<number[] | null> = new Array(texts.length).fill(null);
    const missingUniqueKeys: string[] = [];
    const missingUniqueTexts: string[] = [];
    const keyToIndices = new Map<string, number[]>();

    texts.forEach((rawText, index) => {
      const key = normalizeEmbeddingKey(rawText);
      if (!key) {
        resolved[index] = [];
        return;
      }
      const cached = getCachedEmbedding(key);
      if (cached) {
        resolved[index] = cached;
        return;
      }
      const existing = keyToIndices.get(key);
      if (existing) {
        existing.push(index);
      } else {
        keyToIndices.set(key, [index]);
        missingUniqueKeys.push(key);
        missingUniqueTexts.push(rawText.trim());
      }
    });

    for (let offset = 0; offset < missingUniqueTexts.length; offset += EMBEDDING_BATCH_CHUNK_SIZE) {
      const chunkTexts = missingUniqueTexts.slice(offset, offset + EMBEDDING_BATCH_CHUNK_SIZE);
      const chunkKeys = missingUniqueKeys.slice(offset, offset + EMBEDDING_BATCH_CHUNK_SIZE);
      const chunkRes = await this.execute<number[][]>({
        operation: 'generate_embeddings_batch',
        payload: chunkTexts,
        category: 'TEXT',
        tier: 'embedding',
        model: AI_MODELS.EMBEDDING,
        moduleSource,
      });

      if (!chunkRes.success || !Array.isArray(chunkRes.data) || chunkRes.data.length !== chunkTexts.length) {
        return {
          success: false,
          errorCode: chunkRes.errorCode || 'AI_SERVICE_ERROR',
          errorMessage: chunkRes.errorMessage || 'Falha ao gerar lote de embeddings.',
          userFriendlyMessage:
            chunkRes.userFriendlyMessage || 'Não foi possível gerar os embeddings em lote.',
          category: 'TEXT',
          modelUsed: chunkRes.modelUsed || AI_MODELS.EMBEDDING,
        };
      }

      chunkRes.data.forEach((embedding, idx) => {
        const key = chunkKeys[idx];
        if (!key || !Array.isArray(embedding) || embedding.length === 0) return;
        setCachedEmbedding(key, embedding);
        (keyToIndices.get(key) || []).forEach((origIndex) => {
          resolved[origIndex] = embedding;
        });
      });
    }

    return {
      success: true,
      data: resolved.map((vec) => vec || []),
      category: 'TEXT',
      modelUsed: AI_MODELS.EMBEDDING,
      executionTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Ponto de entrada obrigatório para geração de imagens com GPT Image 2.
   */
  public static async requestImage(
    options: Omit<AiRequestOptions, 'category'>
  ): Promise<AiResponse<string>> {
    return this.execute<string>({ ...options, category: 'IMAGE' });
  }

  /**
   * Orquestrador de Execução do Gateway com Proteções
   */
  private static async execute<T>(options: AiRequestOptions): Promise<AiResponse<T>> {
    const { category, operation, payload, bypassDeduplication } = options;
    const categoryConfig = AI_LIMITS.categories[category];
    const isCharacteristicsOp = operation === CHARACTERISTICS_AI_LIMITS.operation;
    const concurrencyOperationKey = isCharacteristicsOp ? operation : undefined;
    const startTime = Date.now();

    const effectiveModel =
      options.model ||
      (isCharacteristicsOp
        ? CHARACTERISTICS_AI_LIMITS.model
        : options.tier === 'reasoning'
          ? AI_MODELS.REASONING
          : options.tier === 'embedding'
            ? AI_MODELS.EMBEDDING
            : options.tier === 'lite'
              ? AI_MODELS.LITE
              : categoryConfig.model);

    // 1. Deduplicação com identidade das opções e do contexto da chamada.
    const hash = AiDeduplicator.generateHash(category, operation, {
      payload,
      model: effectiveModel,
      tier: options.tier,
      thinkingBudget: options.thinkingBudget,
      jsonMode: options.jsonMode,
      tools: options.tools,
      userOrSource: options.userOrSource,
      moduleSource: options.moduleSource,
    });
    const cacheTtlMs =
      category === 'TEXT' ? CACHEABLE_TEXT_OPERATIONS_TTL_MS[operation] : undefined;
    if (!bypassDeduplication) {
      if (cacheTtlMs) {
        const cached = deterministicResponseCache.get(hash);
        if (cached && cached.expiresAt > Date.now()) {
          return {
            success: true,
            data: cached.data as T,
            category,
            modelUsed: cached.modelUsed,
            executionTimeMs: Date.now() - startTime,
          };
        }
        if (cached) {
          deterministicResponseCache.delete(hash);
        }
      }

      const inFlight = AiDeduplicator.getInFlightRequest<AiResponse<T>>(hash);
      if (inFlight) {
        return inFlight;
      }
    }

    // 2. Checagem de Circuit Breaker
    const cbCheck = AiCircuitBreaker.check(category);
    if (cbCheck.isOpen) {
      return {
        success: false,
        errorCode: 'AI_CIRCUIT_BREAKER_OPEN',
        errorMessage: cbCheck.reason,
        userFriendlyMessage:
          'Sistema de IA temporariamente pausado por segurança. Tente novamente em 2 minutos.',
        category,
        modelUsed: categoryConfig.model,
      };
    }

    // 3. Controle de Concorrência
    const concurrency = AiConcurrencyLimiter.tryAcquire(
      category,
      concurrencyOperationKey,
      isCharacteristicsOp ? CHARACTERISTICS_AI_LIMITS.concurrent : undefined
    );
    if (!concurrency.acquired) {
      return {
        success: false,
        errorCode: 'AI_CONCURRENCY_LIMIT_REACHED',
        errorMessage: concurrency.reason,
        userFriendlyMessage:
          'Muitas solicitações de IA ativas ao mesmo tempo. Aguarde alguns segundos.',
        category,
        modelUsed: categoryConfig.model,
      };
    }

    // Criar a promessa da execução
    const executionPromise = (async (): Promise<AiResponse<T>> => {
      try {
        // 4. Reserva de cota antes da chamada externa (FAIL CLOSED)
        const quota = isCharacteristicsOp
          ? await AiQuotaManager.reserveCharacteristicsQuota()
          : await AiQuotaManager.reserveQuota(category);

        if (!quota.allowed) {
          AiCircuitBreaker.recordError(category, quota.errorMessage || 'Quota blocked');
          return {
            success: false,
            errorCode: quota.errorCode || 'AI_DAILY_LIMIT_REACHED',
            errorMessage: quota.errorMessage,
            userFriendlyMessage:
              quota.errorMessage ||
              'Limite de uso de IA atingido. Novas gerações estarão disponíveis amanhã.',
            category,
            modelUsed: isCharacteristicsOp ? CHARACTERISTICS_AI_LIMITS.model : categoryConfig.model,
          };
        }

        // 5. Chamada de produção protegida ao backend OpenAI.
        const rawResult = await this.callOpenAiProxied<T>(
          category,
          effectiveModel,
          payload,
          operation,
          options.moduleSource,
          options.thinkingBudget,
          options.jsonMode,
          options.tools,
          quota.requestId
        );

        if (cacheTtlMs && rawResult !== undefined) {
          setCachedResponse(hash, rawResult, effectiveModel, cacheTtlMs);
        }

        AiCircuitBreaker.recordSuccess(category);
        clearModelAiQuotaAlert(effectiveModel);
        return {
          success: true,
          data: rawResult,
          category,
          modelUsed: effectiveModel,
          executionTimeMs: Date.now() - startTime,
        };
      } catch (err: any) {
        AiCircuitBreaker.recordError(category, err.message || 'Error executing call');
        const isQuotaOrRateLimit = /429|resource_exhausted|quota|rate limit/i.test(
          err?.message || ''
        );
        const isEmptyResponse = err?.name === 'OpenAiEmptyResponseError';
        const modelUsed = options.model || categoryConfig.model;
        return {
          success: false,
          errorCode: isQuotaOrRateLimit ? 'AI_RATE_LIMIT_REACHED' : 'AI_SERVICE_ERROR',
          errorMessage: err.message || 'Erro na comunicação com a API OpenAI',
          userFriendlyMessage: isQuotaOrRateLimit
            ? `Cota do modelo ${modelUsed} atingida (HTTP 429).`
            : isEmptyResponse
              ? 'A OpenAI respondeu sem texto utilizável. O diagnóstico técnico foi salvo para investigação.'
              : 'Não foi possível processar a requisição de IA no momento.',
          category,
          modelUsed,
        };
      } finally {
        AiConcurrencyLimiter.release(category, concurrencyOperationKey);
      }
    })();

    if (!bypassDeduplication) {
      AiDeduplicator.registerRequest(hash, executionPromise);
    }

    return executionPromise;
  }

  private static async callOpenAiProxied<T>(
    category: AiCategory,
    model: string,
    payload: any,
    operation = 'unknown_ai_op',
    moduleSource?: string,
    thinkingBudget?: 'low' | 'medium' | 'high',
    jsonMode?: boolean,
    tools?: any[],
    preAllocRequestId?: string
  ): Promise<T> {
    const callId = AiLatencyTracker.startCall(operation, model, category);
    const resolvedModule = moduleSource || inferModuleFromOperation(operation);
    const isEmbedding = model.includes('embedding') || operation.includes('embedding');
    const serviceId = category === 'IMAGE' ? 'openai_image' : isEmbedding ? 'openai_embedding' : 'openai_gpt';

    const { kind, requestBody } = buildOpenAiPayload({
      category,
      model: category === 'IMAGE' ? AI_MODELS.LITE : model,
      imageModel: AI_MODELS.IMAGE,
      payload,
      operation,
      jsonMode,
      thinkingBudget,
      tools,
    });

    const startFetch = Date.now();
    let responseHttpStatus: number | null = null;
    const controller = new AbortController();
    const expired = Symbol('expired');

    try {
      const request = async () => {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (controller.signal.aborted) throw new Error('Consulta OpenAI encerrada.');
        const accessToken = sessionData.session?.access_token;
        if (sessionError || !accessToken) throw new Error('Sessão inválida. Entre novamente.');
        const res = await fetch('/api/openai-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ action: kind, request: requestBody, moduleSource: resolvedModule }),
          signal: controller.signal,
        });
        responseHttpStatus = res.status;
        if (!res.ok) throw new Error(`Erro na API OpenAI (HTTP ${res.status}).`);
        return await res.json().catch(() => {
          throw new Error('A API OpenAI retornou uma resposta inválida.');
        });
      };

      // Margem sobre os 45 s do proxy, incluindo sessão e leitura do corpo.
      const json = await withTimeout(
        request(),
        60_000,
        expired,
        'gateway:transporte OpenAI'
      );
      if (json === expired) throw new Error('A consulta OpenAI excedeu o tempo de espera.');
      const durationMs = Date.now() - startFetch;
      const expectEmbeddingBatch = kind === 'embeddings' && Array.isArray(payload);
      const parsed = parseOpenAiResponse(json, category, kind, expectEmbeddingBatch) as T;
      const respSize =
        typeof parsed === 'string' ? parsed.length : JSON.stringify(parsed || {}).length;
      AiLatencyTracker.endCall(callId, true, respSize);

      const isServerCacheHit = Boolean(json?.cached);
      const { units, costEstimated } = calculateOpenAiCost(
        category,
        kind,
        payload,
        json?.usage,
        isServerCacheHit
      );

      AiGatewayUsageLogger.logSuccess({
        serviceId,
        operation,
        model,
        units,
        costEstimated,
        responseHttpStatus,
        moduleSource: resolvedModule,
        durationMs,
        preAllocRequestId,
        cacheHit: isServerCacheHit,
      });

      return parsed;
    } catch (fetchErr: any) {
      const durationMs = Date.now() - startFetch;
      const safeMessage = responseHttpStatus === null
        ? 'Consulta OpenAI interrompida ou indisponível.'
        : `Falha na consulta OpenAI (HTTP ${responseHttpStatus}).`;
      AiLatencyTracker.endCall(callId, false, 0, safeMessage);

      AiGatewayUsageLogger.logFailure({
        serviceId,
        operation,
        responseHttpStatus,
        moduleSource: resolvedModule,
        durationMs,
        safeMessage,
        preAllocRequestId,
      });

      throw fetchErr;
    } finally {
      controller.abort();
    }
  }
}
