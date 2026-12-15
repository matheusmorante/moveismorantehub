import type Order from '../../types/order.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COMPOSITION_VALIDATION_TIMEOUT_MS = 20_000;
const VERIFIED_NON_COMPOSITION_TTL_MS = 60_000;

type CompositionCheckRow = {
  id?: string | null;
  name?: string | null;
  item_type?: string | null;
};

const verifiedNonCompositionAt = new Map<string, number>();
const inFlightCompositionLookups = new Map<string, Promise<CompositionCheckRow[]>>();

export const clearVerifiedCompositionProductCache = () => {
  verifiedNonCompositionAt.clear();
  inFlightCompositionLookups.clear();
};

const fetchCompositionCandidates = async (productIds: string[]): Promise<CompositionCheckRow[]> => {
  const key = [...productIds].sort().join(',');
  const existing = inFlightCompositionLookups.get(key);
  if (existing) return existing;

  const request = (async () => {
    let result: { data: CompositionCheckRow[] | null; error: unknown };
    try {
      result = await withAbortTimeout(
        supabase.from('products').select('id, name, item_type').in('id', productIds),
        'pedido:validar-produto-composto',
        COMPOSITION_VALIDATION_TIMEOUT_MS
      );
    } catch {
      throw new Error('Não foi possível validar os produtos do pedido. Atualize e tente novamente.');
    }

    if (!result || result.error) {
      throw new Error('Não foi possível validar os produtos do pedido. Atualize e tente novamente.');
    }

    const rows = Array.isArray(result.data) ? result.data : [];
    const now = Date.now();
    for (const row of rows) {
      if (row?.id && row.item_type !== 'composition') {
        verifiedNonCompositionAt.set(String(row.id), now);
      }
    }
    return rows;
  })();

  inFlightCompositionLookups.set(key, request);
  try {
    return await request;
  } finally {
    if (inFlightCompositionLookups.get(key) === request) {
      inFlightCompositionLookups.delete(key);
    }
  }
};

/** Produto composto pode servir para seleção, mas não pode ser persistido como linha do pedido. */
export const assertOrderHasNoCompositionLines = async (order: Pick<Order, 'orderType' | 'items'>) => {
  if (order.orderType !== 'sale' && order.orderType !== 'budget') return;

  const items = order.items || [];
  const inlineComposition = items.find((item) => {
    const candidate = item as { itemType?: unknown; item_type?: unknown; isComposition?: unknown };
    return (
      candidate.itemType === 'composition' ||
      candidate.item_type === 'composition' ||
      candidate.isComposition === true
    );
  });
  if (inlineComposition) {
    throw new Error(
      `"${inlineComposition.description || 'Produto composto'}" serve apenas para selecionar os componentes. Adicione os produtos que o compõem ao pedido.`
    );
  }

  const productIds = Array.from(
    new Set(
      items
        .flatMap((item) => [item.productId, item.fiscalSnapshotProductId])
        .map((id) => String(id || '').trim())
        .filter((id) => UUID_PATTERN.test(id))
    )
  );
  if (!productIds.length) return;

  const now = Date.now();
  const uncachedIds = productIds.filter((id) => {
    const verifiedAt = verifiedNonCompositionAt.get(id);
    if (!verifiedAt) return true;
    if (now - verifiedAt > VERIFIED_NON_COMPOSITION_TTL_MS) {
      verifiedNonCompositionAt.delete(id);
      return true;
    }
    return false;
  });
  if (!uncachedIds.length) return;

  const rows = await fetchCompositionCandidates(uncachedIds);
  const composition = rows.find((product) => product.item_type === 'composition');
  if (composition) {
    throw new Error(
      `"${composition.name || 'Produto composto'}" serve apenas para selecionar os componentes. Adicione os produtos que o compõem ao pedido.`
    );
  }
};
