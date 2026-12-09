import { supabase } from '@/pages/utils/supabaseConfig';
import type Purchase from '../../types/purchase.type';
import { cancelInventoryMovesByRelatedEntity } from '@/pages/utils/inventoryService';
import { formatPurchaseNumber } from '../../../../../shared-utils/stock/purchaseNumber';
import {
  buildPurchaseDbUpdates,
  mapPurchaseFromDB,
  mapPurchaseToDB,
  type RawPurchaseRow,
} from './purchaseMapper';
import { createPurchaseStore, syncPurchaseItems } from './purchaseItemsAndRealtime';

const TABLE_NAME = 'purchases';
const purchaseStore = createPurchaseStore();

type PurchaseWithLegacySupplier = Purchase & {
  supplier?: { name?: string; tradeName?: string };
};

export const subscribeToPurchaseMutations = purchaseStore.subscribeMutations;
export const subscribeToPurchases = purchaseStore.subscribe;
export { mapPurchaseFromDB };

export const reverseInventoryMoves = async (
  purchaseOrId: Purchase | string,
  customReason?: string,
) => {
  const purchaseId = typeof purchaseOrId === 'string' ? purchaseOrId : purchaseOrId.id!;
  const purchase = (
    typeof purchaseOrId === 'object'
      ? purchaseOrId
      : purchaseStore.getAll().find((p) => p.id === purchaseId)
  ) as PurchaseWithLegacySupplier | undefined;
  const supplierName =
    purchase?.supplierName || purchase?.supplier?.name || purchase?.supplier?.tradeName || '';
  const purchaseNum = formatPurchaseNumber(purchase?.purchaseNumber) || purchaseId?.slice(-4) || '—';
  const reason =
    customReason ||
    (supplierName
      ? `Cancelamento do pedido de compra #${purchaseNum} - ${supplierName}`
      : `Cancelamento do pedido de compra #${purchaseNum}`);

  await cancelInventoryMovesByRelatedEntity(purchaseId, 'purchase_order', reason);

  await supabase.from(TABLE_NAME).update({ stockProcessed: false }).eq('id', purchaseId);

  purchaseStore.setAll(
    purchaseStore.getAll().map((p) => (p.id === purchaseId ? { ...p, stockProcessed: false } : p)),
  );
  purchaseStore.notify();
};

export const cancelPurchase = async (purchase: Purchase): Promise<void> => {
  if (!purchase.id) return;

  if (purchase.status === 'cancelled') {
    throw new Error('Este pedido de compra já está cancelado.');
  }

  if (purchase.stockProcessed) {
    await reverseInventoryMoves(purchase);
  }

  const { error } = await supabase
    .from(TABLE_NAME)
    .update({ status: 'cancelled', stockProcessed: false })
    .eq('id', purchase.id);

  if (error) {
    console.error('Erro ao cancelar compra:', error);
    throw error;
  }

  purchaseStore.setAll(
    purchaseStore
      .getAll()
      .map((p) => (p.id === purchase.id ? { ...p, status: 'cancelled', stockProcessed: false } : p)),
  );
  purchaseStore.notify();
};

export const deleteCancelledPurchase = async (purchase: Purchase): Promise<void> => {
  if (!purchase.id || purchase.status !== 'cancelled') {
    throw new Error('Somente pedidos de compra cancelados podem ser excluídos.');
  }

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .delete()
    .eq('id', purchase.id)
    .eq('status', 'cancelled')
    .select('id')
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error(
      'O pedido não está mais cancelado ou não foi encontrado. Atualize a lista e tente novamente.',
    );
  }

  purchaseStore.setAll(purchaseStore.getAll().filter((item) => item.id !== purchase.id));
  purchaseStore.notify();
};

export const discardPurchaseDraft = async (purchase: Purchase): Promise<void> => {
  if (!purchase.id || purchase.status !== 'draft') {
    throw new Error('Somente pedidos em rascunho podem ser descartados.');
  }

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .delete()
    .eq('id', purchase.id)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error('Este pedido não está mais como rascunho. Atualize a lista e tente novamente.');
  }

  purchaseStore.setAll(purchaseStore.getAll().filter((item) => item.id !== purchase.id));
  purchaseStore.notify();
};

export const savePurchase = async (purchase: Purchase): Promise<string | undefined> => {
  try {
    const dbPayload = {
      ...mapPurchaseToDB(purchase),
      ...(purchase.purchaseNumber ? { purchase_number: purchase.purchaseNumber } : {}),
    };
    delete (dbPayload as { items?: unknown }).items;

    const { data, error } = await supabase.from(TABLE_NAME).insert([dbPayload]).select();

    if (error) throw error;
    const savedRecord = data?.[0] as RawPurchaseRow | undefined;
    if (savedRecord) {
      const purchaseId = String(savedRecord.id);
      if (purchase.items && purchase.items.length > 0) {
        await syncPurchaseItems(purchaseId, purchase.items);
      }
      const existingAll = purchaseStore.getAll();
      const officialNumber =
        savedRecord.purchase_number !== undefined && savedRecord.purchase_number !== null
          ? Number(savedRecord.purchase_number)
          : existingAll.length + 1;
      const mapped = mapPurchaseFromDB(
        { ...savedRecord, items: purchase.items },
        officialNumber,
      );
      purchaseStore.setAll([mapped, ...existingAll]);
      purchaseStore.notify();
      return purchaseId;
    }
  } catch (error) {
    console.error('Erro ao salvar compra: ', error);
    throw error;
  }
};

export const updatePurchase = async (id: string, updates: Partial<Purchase>): Promise<void> => {
  try {
    const { data: existing, error: lookupError } = await supabase
      .from(TABLE_NAME)
      .select('*, purchase_items(*)')
      .eq('id', id)
      .single();
    if (lookupError) throw lookupError;
    if (!existing) throw new Error('Pedido não encontrado');
    if (
      updates.stockProcessed === true &&
      ['cancelled', 'draft', 'pending'].includes(existing.status)
    ) {
      throw new Error('Confirme o pedido como Em Ordem antes de registrar a entrada no estoque.');
    }

    const currentPurchase = mapPurchaseFromDB(existing as RawPurchaseRow);
    const merged: Purchase = { ...currentPurchase, ...updates };
    const dbUpdates = buildPurchaseDbUpdates(updates);

    if (updates.status === 'cancelled' && existing.stockProcessed) {
      await reverseInventoryMoves(id);
      dbUpdates.stockProcessed = false;
      merged.stockProcessed = false;
    }

    const update = supabase.from(TABLE_NAME).update(dbUpdates).eq('id', id);
    if (updates.stockProcessed === true) {
      const { data, error } = await update
        .or('status.neq.cancelled,status.is.null')
        .select('id, stockProcessed');
      if (error) throw error;
      if (
        !Array.isArray(data) ||
        data.length !== 1 ||
        data[0]?.id !== id ||
        data[0]?.stockProcessed !== true
      ) {
        throw new Error(
          'A conclusão da entrada não foi confirmada. Consulte o pedido antes de repetir.',
        );
      }
    } else {
      const { error } = await update;
      if (error) throw error;
    }

    if (updates.items !== undefined) {
      await syncPurchaseItems(id, updates.items);
    }

    purchaseStore.setAll(purchaseStore.getAll().map((p) => (p.id === id ? merged : p)));
    purchaseStore.notify();
  } catch (error) {
    console.error('Erro ao atualizar compra: ', error);
    throw error;
  }
};

export const updatePurchaseDraft = async (
  id: string,
  updates: Partial<Purchase>,
): Promise<void> => {
  if (!id || updates.status !== 'draft') {
    throw new Error('A atualização automática só pode salvar um pedido como rascunho.');
  }

  const dbUpdates = {
    supplier_id: updates.supplierId || null,
    supplier_name: updates.supplierName || null,
    date: updates.date ? new Date(updates.date).toISOString() : new Date().toISOString(),
    total_value: Number(updates.totalValue || 0),
    observation: updates.observation || '',
    status: 'draft',
    invoice_number: updates.invoiceNumber || null,
    invoice_date:
      updates.invoiceDate && updates.invoiceDate.trim() !== ''
        ? new Date(updates.invoiceDate).toISOString()
        : null,
    invoice_status: updates.invoiceStatus || 'pending',
    attachments: updates.attachments || [],
    discount_percent: Number(updates.discountPercent || 0),
    ipi_value: Number(updates.ipiPercent || 0),
    freight_percent: Number(updates.freightPercent || 0),
  };

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .update(dbUpdates)
    .eq('id', id)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error('Este pedido não está mais como rascunho. Reabra a lista antes de continuar.');
  }

  if (updates.items !== undefined) await syncPurchaseItems(id, updates.items);
  purchaseStore.setAll(
    purchaseStore.getAll().map((purchase) =>
      purchase.id === id
        ? { ...purchase, ...updates, items: updates.items ?? purchase.items }
        : purchase,
    ),
  );
  purchaseStore.notify();
};
