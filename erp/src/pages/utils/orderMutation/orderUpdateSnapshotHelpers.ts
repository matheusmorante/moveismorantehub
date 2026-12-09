import Order from '../../types/order.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { getNextOrderIndex, getOrderIndex, resolveOrderIndexForUpdate } from '../orderCode';
import { resolveOrderCustomerSnapshot } from '../orderSnapshotResolution';
import { removeNonStockItemLinks } from '../sales/saleInventoryRules';
import { ensureOrderItemsHaveFiscalSnapshots } from '../orderFiscalSnapshotService';
import { assertOrderHasNoCompositionLines } from './orderCompositionRules';
import { setPersistedOrderDataSnapshot } from '../orderMapper';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';
import type { OrderCirculationState } from '../nfe/cancellationEligibility';
import type { OrderUpdateOptions } from './orderMutationTypes';
import type { OrderSnapshotRecord } from './orderUpdateReturnBoundary';

const TABLE_NAME = 'orders';

const DELIVERY_RESET_KEYS = [
  'deliveryStatus',
  'unattendedReason',
  'unattendedNotes',
  'unattendedProofUrl',
  'unattendedProofUrls',
  'unattendedAt',
  'deliveryStartedAt',
  'deliveryArrivedAt',
  'deliveryServiceStartedAt',
  'deliveryFinishedAt',
  'deliveryChecklist',
] as const;

export type OrderDraft = Order & OrderSnapshotRecord;
export type OrderUpdatesMap = Partial<Order> & OrderSnapshotRecord;

interface LoadedInitialOrderRow {
  order_data?: OrderSnapshotRecord | null;
  status?: string | null;
  order_type?: string | null;
  updated_at?: string | null;
  delivery_method?: string | null;
  delivery_status?: string | null;
  delivery_started_at?: string | null;
  delivery_arrived_at?: string | null;
  delivery_finished_at?: string | null;
}

const isRecord = (value: unknown): value is OrderSnapshotRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Extrai eventual snapshot inline acoplado em instâncias de pedido sem recorrer a `any`. */
export const extractInlineOrderDataSnapshot = (
  order?: Order
): OrderSnapshotRecord | undefined => {
  if (!order || !isRecord(order)) return undefined;
  const candidate = (order as unknown as { order_data?: unknown }).order_data;
  return isRecord(candidate) ? candidate : undefined;
};

/** Mescla base e atualizações removendo o identificador para evitar inconsistência no `order_data`. */
export const buildMergedOrderDraft = (
  base: OrderSnapshotRecord,
  cleanUpdates: OrderUpdatesMap
): OrderDraft => {
  const merged = { ...base, ...cleanUpdates } as OrderDraft;
  delete merged.id;
  return merged;
};

/** Resolve e protege o snapshot usado em atualizações exclusivas de status. */
export const resolveStatusOnlyOrderDataSnapshot = async (
  id: string,
  currentOrder: Order | undefined,
  merged: OrderDraft,
  initialSnapshot: OrderSnapshotRecord | undefined,
  cleanUpdates: OrderUpdatesMap,
  isCurrent?: () => boolean,
  validateSnapshot?: (snapshot: OrderSnapshotRecord) => void
): Promise<OrderSnapshotRecord> => {
  let persistedSnapshot = initialSnapshot;

  if (!persistedSnapshot && id && typeof supabase?.from === 'function') {
    try {
      const query = supabase.from(TABLE_NAME);
      if (query && typeof query.select === 'function') {
        const { data: currentDbOrder, error: fetchSnapshotError } = await query
          .select('order_data')
          .eq('id', id)
          .maybeSingle();

        if (!fetchSnapshotError && isRecord(currentDbOrder?.order_data)) {
          persistedSnapshot = currentDbOrder.order_data;
          if (currentOrder && (!isCurrent || isCurrent())) {
            setPersistedOrderDataSnapshot(currentOrder, persistedSnapshot);
          }
        }
      }
    } catch (error) {
      console.warn('[OrderUpdate] Falha ao consultar snapshot original de status:', error);
    }
  }

  if (isCurrent && !persistedSnapshot) {
    throw new Error(
      'Não foi possível conferir o registro original da devolução comercial. Atualize o histórico antes de confirmar o recebimento.'
    );
  }

  const statusUpdateSnapshot =
    persistedSnapshot ??
    (currentOrder && !currentOrder.updatedAt ? merged : undefined) ??
    merged;

  if (!statusUpdateSnapshot) {
    throw new Error(
      'Não foi possível preservar o snapshot original do pedido. Atualize a lista e tente novamente.'
    );
  }

  validateSnapshot?.(statusUpdateSnapshot);

  const nextSnapshot: OrderSnapshotRecord = {
    ...statusUpdateSnapshot,
    status: cleanUpdates.status,
    ...(Object.hasOwn(cleanUpdates, 'autoFulfillExempt')
      ? { autoFulfillExempt: cleanUpdates.autoFulfillExempt }
      : {}),
  };

  if (cleanUpdates.status === 'scheduled') {
    for (const key of DELIVERY_RESET_KEYS) {
      delete nextSnapshot[key];
    }
  }

  return nextSnapshot;
};

/** Carrega estado persistido do pedido quando `currentOrder` não foi informado pelo chamador. */
export const loadInitialOrderStateForUpdate = async (
  id: string,
  cleanUpdates: OrderUpdatesMap,
  compositionValidatedWithLookup: boolean
): Promise<{
  previousOrderData: OrderSnapshotRecord;
  currentUpdatedAt?: string;
  persistedOrderDataSnapshot?: OrderSnapshotRecord;
  currentCirculationState: OrderCirculationState;
  merged: OrderDraft;
}> => {
  const [{ data: current, error: fetchError }] = await Promise.all([
    supabase
      .from(TABLE_NAME)
      .select(
        'order_data,status,order_type,updated_at,delivery_method,delivery_status,delivery_started_at,delivery_arrived_at,delivery_finished_at'
      )
      .eq('id', id)
      .single(),
    compositionValidatedWithLookup
      ? assertOrderHasNoCompositionLines(cleanUpdates as Order)
      : Promise.resolve(),
  ]);

  if (fetchError || !current) {
    console.error(
      '[OrderUpdate] Erro crítico: Não foi possível obter o pedido original para atualização segura.',
      fetchError
    );
    throw new Error(
      'Não foi possível encontrar o pedido original para realizar a atualização. A operação foi cancelada para evitar perda de dados.'
    );
  }

  const row = current as LoadedInitialOrderRow;
  const orderData = isRecord(row.order_data) ? row.order_data : {};

  return {
    previousOrderData: orderData,
    currentUpdatedAt: row.updated_at ?? undefined,
    persistedOrderDataSnapshot: isRecord(row.order_data) ? row.order_data : undefined,
    currentCirculationState: row as OrderCirculationState,
    merged: buildMergedOrderDraft(orderData, cleanUpdates),
  };
};

/** Valida composição, numeração sequencial e snapshots de cliente/itens antes da persistência. */
export const enrichMergedOrderForUpdate = async (
  merged: OrderDraft,
  cleanUpdates: OrderUpdatesMap,
  previousOrderData: OrderSnapshotRecord | null,
  currentOrder: Order | undefined,
  options: OrderUpdateOptions,
  isStatusOnlyUpdate: boolean,
  compositionValidatedWithLookup: boolean,
  nextStatus?: string
): Promise<OrderDraft> => {
  let enriched = merged;

  if (
    !options.metadataOnly &&
    (Object.hasOwn(cleanUpdates, 'items') ||
      Object.hasOwn(cleanUpdates, 'orderType') ||
      nextStatus === 'scheduled' ||
      nextStatus === 'fulfilled') &&
    !compositionValidatedWithLookup
  ) {
    await assertOrderHasNoCompositionLines(enriched);
  }

  const persistedCodeSource = (
    previousOrderData && getOrderIndex(previousOrderData as Partial<Order>)
      ? previousOrderData
      : currentOrder
  ) as Partial<Order> | undefined;
  const existingCode = resolveOrderIndexForUpdate(persistedCodeSource, cleanUpdates);
  if (existingCode) {
    enriched.orderIndex = existingCode;
    enriched.orderNumber = existingCode;
  } else if (!options.metadataOnly) {
    const newIndex = await getNextOrderIndex();
    enriched.orderIndex = newIndex;
    enriched.orderNumber = newIndex;
  }

  const previousStatus = typeof previousOrderData?.status === 'string' ? previousOrderData.status : '';
  const shouldEnsureFiscalSnapshots =
    !options.metadataOnly &&
    ['draft', 'scheduled'].includes(previousStatus) &&
    ['draft', 'scheduled'].includes(String(enriched.status || '')) &&
    Object.hasOwn(cleanUpdates, 'items') &&
    Array.isArray(enriched.items);

  if (!options.metadataOnly && !isStatusOnlyUpdate) {
    const sanitizedOrder = removeNonStockItemLinks(enriched);
    if (shouldEnsureFiscalSnapshots) {
      const [orderWithCustomerSnapshot, itemsWithFiscalSnapshots] = await Promise.all([
        resolveOrderCustomerSnapshot(sanitizedOrder),
        ensureOrderItemsHaveFiscalSnapshots(sanitizedOrder.items || [], sanitizedOrder.nfeData),
      ]);
      enriched = { ...orderWithCustomerSnapshot, items: itemsWithFiscalSnapshots } as OrderDraft;
    } else {
      enriched = (await resolveOrderCustomerSnapshot(sanitizedOrder)) as OrderDraft;
    }
  }

  if (enriched.id) {
    delete enriched.id;
  }

  return enriched;
};

/** Preserva o snapshot comercial original ao persistir atualizações restritas a metadados fiscais. */
export const applyMetadataOnlySnapshotGuard = async (
  id: string,
  initialSnapshot: OrderSnapshotRecord | undefined,
  cleanUpdates: OrderUpdatesMap,
  merged: OrderDraft,
  updatePayload: OrderSnapshotRecord
): Promise<void> => {
  // Fiscal drafts must not persist normalized customer/address/item values
  // over unrelated fields of the original commercial snapshot.
  let persistedSnapshot = initialSnapshot;
  if (!persistedSnapshot) {
    const original = await withTimeout(
      supabase.from(TABLE_NAME).select('order_data').eq('id', id).maybeSingle(),
      15_000,
      null,
      'pedido:conferir-snapshot-metadados'
    );
    const candidate = (original as { error?: unknown; data?: { order_data?: unknown } } | null)
      ?.data?.order_data;
    if (original && !original.error && isRecord(candidate)) {
      persistedSnapshot = candidate;
    }
  }

  if (!persistedSnapshot) {
    throw new Error(
      'Não foi possível conferir o snapshot original do pedido. Reabra a preparação fiscal antes de salvar.'
    );
  }

  updatePayload.order_data = { ...persistedSnapshot, ...cleanUpdates };
  if (!Object.hasOwn(cleanUpdates, 'items') && Array.isArray(persistedSnapshot.items)) {
    merged.items = persistedSnapshot.items as Order['items'];
    updatePayload.items = persistedSnapshot.items;
  }
  if (!Object.hasOwn(cleanUpdates, 'payments') && Array.isArray(persistedSnapshot.payments)) {
    merged.payments = persistedSnapshot.payments as Order['payments'];
  }
};
