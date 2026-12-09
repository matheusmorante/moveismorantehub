import { supabase } from '@/pages/utils/supabaseConfig';
import type Purchase from '../../types/purchase.type';
import type { PurchaseItem } from '../../types/purchase.type';
import { assignPurchaseNumbers, type RawPurchaseRow } from './purchaseMapper';

const TABLE_NAME = 'purchases';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isValidPurchaseUuid = (val?: string): boolean => Boolean(val && UUID_PATTERN.test(val));

export const syncPurchaseItems = async (
  purchaseId: string,
  items: PurchaseItem[],
): Promise<void> => {
  if (!isValidPurchaseUuid(purchaseId)) return;
  try {
    const { error: deleteError } = await supabase
      .from('purchase_items')
      .delete()
      .eq('purchase_id', purchaseId);
    if (deleteError) throw deleteError;

    if (items && items.length > 0) {
      const rows = items.map((item, index) => ({
        purchase_id: purchaseId,
        item_index: index + 1,
        product_id: item.productId || null,
        variation_id: item.variationId || null,
        description: item.description || 'Item de Compra',
        quantity: Number(item.quantity || 1),
        base_cost: Number(item.baseCost || 0),
        unit_cost: Number(item.unitCost || 0),
        total_cost: Number(
          item.totalCost || Number(item.quantity || 1) * Number(item.unitCost || 0),
        ),
        item_snapshot: item,
      }));
      const { error: insertError } = await supabase.from('purchase_items').insert(rows);
      if (insertError) throw insertError;
    }
  } catch (err) {
    console.error('[Purchase] Falha ao sincronizar purchase_items:', err);
    throw err;
  }
};

export interface PurchaseStoreState {
  getAll: () => Purchase[];
  setAll: (purchases: Purchase[]) => void;
  notify: (localMutation?: boolean) => void;
  subscribe: (callback: (purchases: Purchase[]) => void) => () => void;
  subscribeMutations: (callback: () => void) => () => void;
}

export function createPurchaseStore(): PurchaseStoreState {
  let currentPurchases: Purchase[] = [];
  let listeners: Array<(purchases: Purchase[]) => void> = [];
  const mutationListeners = new Set<() => void>();

  const notify = (localMutation = true) => {
    listeners.forEach((listener) => {
      try {
        listener([...currentPurchases]);
      } catch (e) {
        console.error('Erro ao notificar listener de compras:', e);
      }
    });
    if (localMutation) {
      mutationListeners.forEach((listener) => {
        try {
          listener();
        } catch (error) {
          console.error('Erro ao atualizar página de compras:', error);
        }
      });
    }
  };

  const subscribe = (callback: (purchases: Purchase[]) => void) => {
    listeners.push(callback);

    const fetchAll = () => {
      supabase
        .from(TABLE_NAME)
        .select('*, purchase_items(*)')
        .order('created_at', { ascending: false })
        .limit(100)
        .then((response: { data: RawPurchaseRow[] | null; error: unknown }) => {
          const { data, error } = response;
          if (data && !error) {
            currentPurchases = assignPurchaseNumbers([...data].reverse());
            notify(false);
          } else if (error) {
            console.error('Erro ao buscar compras iniciais:', error);
            callback([]);
          }
        });
    };

    if (currentPurchases.length > 0) {
      callback([...currentPurchases]);
    }
    fetchAll();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const requestFetchAll = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchAll();
      }, 3000);
    };

    const channel = supabase
      .channel(`purchases_changes_${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE_NAME }, requestFetchAll)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'purchase_items' },
        requestFetchAll,
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      listeners = listeners.filter((l) => l !== callback);
      supabase.removeChannel(channel);
    };
  };

  return {
    getAll: () => currentPurchases,
    setAll: (purchases: Purchase[]) => {
      currentPurchases = purchases;
    },
    notify,
    subscribe,
    subscribeMutations: (callback: () => void) => {
      mutationListeners.add(callback);
      return () => {
        mutationListeners.delete(callback);
      };
    },
  };
}
