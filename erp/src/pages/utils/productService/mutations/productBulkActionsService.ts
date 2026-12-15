import { supabase } from '@/pages/utils/supabaseConfig';
import { getLocalProducts, notifySubscribers, saveLocalProducts } from '../drafts/productLocalCache';
import {
  checkProductLinkedToSales,
  moveProductToTrash,
  restoreProductFromTrash,
} from '../queries/productDependencyCheck';
import { invalidateProductQueries } from './productMutationGuards';
import type { ProductMutationOptions } from './productMutationService';

/** Move uma lista de produtos para a lixeira de forma agregada. */
export const bulkMoveToTrash = async (
  ids: string[],
  options: ProductMutationOptions = {}
): Promise<{
  successCount: number;
  errorCount: number;
  errors: string[];
  deactivatedIds: string[];
}> => {
  try {
    const errors: string[] = [];
    const deactivatedIds: string[] = [];

    for (const id of ids) {
      try {
        const res = await moveProductToTrash(id, { deferQueryInvalidation: true });
        if (res.success) deactivatedIds.push(id);
        else errors.push(`Produto ID ${id}: ${res.message}`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Falha ao mover para a lixeira';
        errors.push(`Produto ID ${id}: ${message}`);
      }
    }

    if (deactivatedIds.length > 0 && !options.deferQueryInvalidation) {
      invalidateProductQueries();
    }

    return {
      successCount: deactivatedIds.length,
      errorCount: errors.length,
      errors,
      deactivatedIds,
    };
  } catch (error) {
    console.error('Erro no bulkMoveToTrash:', error);
    throw error;
  }
};

/** Restaura produtos da lixeira em lote e invalida o catálogo uma única vez. */
export const bulkRestoreProducts = async (ids: string[]): Promise<void> => {
  try {
    for (const id of ids) {
      await restoreProductFromTrash(id, { deferQueryInvalidation: true });
    }
    invalidateProductQueries();
  } catch (error) {
    console.error('Erro no bulkRestoreProducts:', error);
    throw error;
  }
};

/** Remove definitivamente produtos elegíveis do cache local após validar vínculos. */
export const bulkPermanentDeleteProducts = async (
  ids: string[]
): Promise<{ successCount: number; errorCount: number; errors: string[] }> => {
  try {
    const { data: moves } = await supabase
      .from('inventory_moves')
      .select('product_id')
      .in('product_id', ids);

    const idsWithMoves = new Set(moves?.map((m: any) => String(m.product_id)));
    const idsToProcess = ids.filter((id) => !idsWithMoves.has(id));
    const idsWithOrders = new Set<string>();

    for (const id of idsToProcess) {
      const linkedOrderId = await checkProductLinkedToSales(id);
      if (linkedOrderId) idsWithOrders.add(id);
    }

    const idsToDelete = idsToProcess.filter((id) => !idsWithOrders.has(id));
    const errors: string[] = [];
    if (idsWithMoves.size > 0) {
      errors.push(`${idsWithMoves.size} produto(s) possuem movimentações de estoque (entradas/saídas).`);
    }
    if (idsWithOrders.size > 0) {
      errors.push(`${idsWithOrders.size} produto(s) possuem pedidos de venda ou assistência vinculados.`);
    }

    if (idsToDelete.length > 0) {
      const remainingProducts = getLocalProducts().filter(
        (p) => !idsToDelete.includes(String(p.id))
      );
      saveLocalProducts(remainingProducts);
      notifySubscribers(remainingProducts);
    }

    return {
      successCount: idsToDelete.length,
      errorCount: ids.length - idsToDelete.length,
      errors,
    };
  } catch (error) {
    console.error('Erro no bulkPermanentDeleteProducts:', error);
    throw error;
  }
};
