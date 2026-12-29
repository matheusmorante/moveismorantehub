import { AiGateway } from '@/services/aiGateway/AiGateway';

/**
 * Cache em memória para embeddings já calculados nesta sessão
 */
const embeddingMemoryCache = new Map<string, number[]>();

export function normalizeEmbeddingText(text: string): string {
  return (text || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}

export function clearInboundEmbeddingCache(): void {
  embeddingMemoryCache.clear();
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA.length || !vecB.length || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function getOrComputeEmbedding(text: string): Promise<number[] | null> {
  const clean = normalizeEmbeddingText(text);
  if (!clean || clean.length < 3) return null;

  if (embeddingMemoryCache.has(clean)) {
    return embeddingMemoryCache.get(clean)!;
  }

  try {
    const res = await AiGateway.requestEmbedding(clean, 'inbound_invoices');
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      embeddingMemoryCache.set(clean, res.data);
      return res.data;
    }
  } catch (err) {
    console.warn(
      '[inboundEmbeddingService] Falha ao gerar embedding, usando fallback textual:',
      err
    );
  }

  return null;
}

/**
 * Resolve embeddings para múltiplos textos em lote único via AiGateway,
 * eliminando loops N+1 de chamadas pagas à API de embeddings.
 */
export async function getOrComputeEmbeddingsBatch(
  texts: string[]
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const missingUnique: string[] = [];
  const seenMissing = new Set<string>();

  for (const text of texts) {
    const clean = normalizeEmbeddingText(text);
    if (!clean || clean.length < 3) continue;
    const cached = embeddingMemoryCache.get(clean);
    if (cached) {
      result.set(clean, cached);
      continue;
    }
    if (!seenMissing.has(clean)) {
      seenMissing.add(clean);
      missingUnique.push(clean);
    }
  }

  if (missingUnique.length === 0) {
    return result;
  }

  try {
    const res = await AiGateway.requestEmbeddingsBatch(missingUnique, 'inbound_invoices');
    if (res.success && Array.isArray(res.data)) {
      res.data.forEach((vec, idx) => {
        const key = missingUnique[idx];
        if (key && Array.isArray(vec) && vec.length > 0) {
          embeddingMemoryCache.set(key, vec);
          result.set(key, vec);
        }
      });
    }
  } catch (err) {
    console.warn(
      '[inboundEmbeddingService] Falha ao gerar lote de embeddings, usando fallback textual:',
      err
    );
  }

  return result;
}
