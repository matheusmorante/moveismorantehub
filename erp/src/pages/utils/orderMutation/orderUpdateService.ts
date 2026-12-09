import Order from '../../types/order.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { buildOrderPersistencePayload } from '../orderSnapshotResolution';
import { validateOrderStatusTransition } from '../orderStatusTransitionRules';
import type { OrderCirculationState } from '../nfe/cancellationEligibility';
import { ensureCustomerInCrm, syncCustomerToCrmBackground } from './orderCrmSyncService';
import { dispatchOrderUpdateNotifications } from './orderNotificationDispatcher';
import { isIdentifiedTestArtifact } from '../../../../../shared-utils/testing/testArtifactPolicy';
import { queryClient } from '@/lib/queryClient';
import { retryRolledBackOrderWrite } from './orderStatementTimeout';
import { getPersistedOrderDataSnapshot } from '../orderMapper';
import type { OrderUpdateOptions } from './orderMutationTypes';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';
import {
  returnCancellationFormSchema,
  getReturnCancellationFormValues,
  returnCancellationReceiptSchema,
  returnFulfillmentFormSchema,
  getReturnFulfillmentFormValues,
  returnFulfillmentReceiptSchema,
  type ReturnCancellationReceipt,
  type ReturnCancellationValues,
  type ReturnFulfillmentReceipt,
  type ReturnFulfillmentValues,
} from '../../../../../shared-utils/returnFormSchemas';
import {
  applyTestArtifactUpdateRules,
  assertNoSeparateFulfillments,
  assertValidMutationScheduling,
  assertValidOrderQuotedStatus,
  buildUpdateOrderRpcCall,
  sanitizeOrderUpdateFields,
} from './orderUpdateSchema';
import {
  createReturnConfirmationBoundary,
  type OrderSnapshotRecord,
} from './orderUpdateReturnBoundary';
import {
  applyMetadataOnlySnapshotGuard,
  buildMergedOrderDraft,
  enrichMergedOrderForUpdate,
  extractInlineOrderDataSnapshot,
  loadInitialOrderStateForUpdate,
  resolveStatusOnlyOrderDataSnapshot,
  type OrderDraft,
  type OrderUpdatesMap,
} from './orderUpdateSnapshotHelpers';

interface OrderRpcResponse {
  data: { order_data?: OrderSnapshotRecord; [key: string]: unknown } | null;
  error: { code?: string; message?: string } | null;
  status?: number;
}

const invokeOrderUpdateRpc = async (
  rpcName: string,
  rpcArguments: Record<string, unknown>
): Promise<OrderRpcResponse> => {
  const response = await supabase.rpc(rpcName, rpcArguments);
  return response as unknown as OrderRpcResponse;
};

/** Atualização completa ou parcial de pedidos com conciliação de estoque, transição de status e CRM. */
export const executeUpdateOrder = async (
  id: string,
  orderToUpdate: Partial<Order>,
  currentOrder?: Order,
  expectedUpdatedAt?: string,
  options: OrderUpdateOptions = {}
): Promise<void | ReturnFulfillmentReceipt | ReturnCancellationReceipt> => {
  const boundary = createReturnConfirmationBoundary(
    options,
    id,
    currentOrder,
    expectedUpdatedAt,
    orderToUpdate
  );

  try {
    boundary.assertCurrent();
    boundary.validateInitialContext();

    const sanitized = sanitizeOrderUpdateFields(orderToUpdate);
    const cleanUpdates: OrderUpdatesMap = sanitized.cleanUpdates;
    const isStatusOnlyUpdate = sanitized.isStatusOnlyUpdate;
    const compositionValidatedWithLookup =
      !currentOrder &&
      !options.metadataOnly &&
      Array.isArray(cleanUpdates.items) &&
      (cleanUpdates.orderType === 'sale' || cleanUpdates.orderType === 'budget');

    let merged: OrderDraft;
    let currentUpdatedAt = currentOrder?.updatedAt;
    let previousOrderData: OrderSnapshotRecord | null =
      (currentOrder as unknown as OrderSnapshotRecord) || null;
    let currentCirculationState: OrderCirculationState | undefined = currentOrder;
    let persistedOrderDataSnapshot = currentOrder
      ? getPersistedOrderDataSnapshot(currentOrder) || extractInlineOrderDataSnapshot(currentOrder)
      : undefined;

    if (currentOrder) {
      merged = buildMergedOrderDraft(
        currentOrder as unknown as OrderSnapshotRecord,
        cleanUpdates
      );
    } else {
      const initial = await loadInitialOrderStateForUpdate(
        id,
        cleanUpdates,
        compositionValidatedWithLookup
      );
      previousOrderData = initial.previousOrderData;
      currentUpdatedAt = initial.currentUpdatedAt;
      currentCirculationState = initial.currentCirculationState;
      persistedOrderDataSnapshot = initial.persistedOrderDataSnapshot;
      merged = initial.merged;
    }

    merged = applyTestArtifactUpdateRules(merged, previousOrderData, cleanUpdates) as OrderDraft;
    merged = await enrichMergedOrderForUpdate(
      merged,
      cleanUpdates,
      previousOrderData,
      currentOrder,
      options,
      isStatusOnlyUpdate,
      compositionValidatedWithLookup,
      orderToUpdate.status
    );

    return await persistAndFinalizeOrderUpdate(
      id,
      orderToUpdate,
      cleanUpdates,
      isStatusOnlyUpdate,
      merged,
      previousOrderData,
      currentOrder,
      currentUpdatedAt,
      currentCirculationState,
      persistedOrderDataSnapshot,
      expectedUpdatedAt,
      options,
      boundary
    );
  } catch (error) {
    if (!boundary.isActive) console.error('Erro ao atualizar o pedido: ', error);
    throw error;
  }
};

const persistAndFinalizeOrderUpdate = async (
  id: string,
  orderToUpdate: Partial<Order>,
  cleanUpdates: OrderUpdatesMap,
  isStatusOnlyUpdate: boolean,
  initialMerged: OrderDraft,
  previousOrderData: OrderSnapshotRecord | null,
  currentOrder: Order | undefined,
  currentUpdatedAt: string | undefined,
  currentCirculationState: OrderCirculationState | undefined,
  persistedOrderDataSnapshot: OrderSnapshotRecord | undefined,
  expectedUpdatedAt: string | undefined,
  options: OrderUpdateOptions,
  boundary: ReturnType<typeof createReturnConfirmationBoundary>
): Promise<void | ReturnFulfillmentReceipt | ReturnCancellationReceipt> => {
  let merged = initialMerged;
  const previousStatus =
    typeof previousOrderData?.status === 'string' ? previousOrderData.status : undefined;
  const resultingStatus = orderToUpdate.status || merged.status || previousStatus;
  const isUndoFulfillment =
    isStatusOnlyUpdate && previousStatus === 'fulfilled' && resultingStatus === 'scheduled';

  assertValidOrderQuotedStatus(resultingStatus, merged.orderType);

  if (!options.metadataOnly && orderToUpdate.status === 'fulfilled' && previousStatus !== 'fulfilled') {
    assertNoSeparateFulfillments(merged, 'fulfilled');
  }

  if (
    !options.metadataOnly &&
    ((!isStatusOnlyUpdate && Object.hasOwn(cleanUpdates, 'shipping')) ||
      ((Object.hasOwn(cleanUpdates, 'items') || (isStatusOnlyUpdate && !isUndoFulfillment)) &&
        Array.isArray(merged.items) &&
        Boolean(merged.shipping?.scheduling?.appointments?.length)))
  ) {
    assertValidMutationScheduling(merged, resultingStatus);
  }

  const validation = validateOrderStatusTransition(
    previousStatus,
    orderToUpdate.status,
    currentCirculationState
  );
  if (!validation.allowed && validation.reason) {
    throw new Error(validation.reason);
  }

  const customerId =
    options.metadataOnly || merged.is_test || isStatusOnlyUpdate
      ? merged.customerData?.id
      : await ensureCustomerInCrm(merged.customerData, merged.marketingOrigin, false);
  if (merged.is_test && !customerId) {
    throw new Error('Pedido de teste exige um cliente identificado da própria execução.');
  }
  if (customerId && merged.customerData) {
    merged.customerData.id = customerId;
  }

  const updatePayload: OrderSnapshotRecord = buildOrderPersistencePayload(merged);
  if (options.metadataOnly) {
    await applyMetadataOnlySnapshotGuard(
      id,
      persistedOrderDataSnapshot,
      cleanUpdates,
      merged,
      updatePayload
    );
  }
  if (isStatusOnlyUpdate) {
    const statusSnapshot = await resolveStatusOnlyOrderDataSnapshot(
      id,
      currentOrder,
      merged,
      persistedOrderDataSnapshot,
      cleanUpdates,
      boundary.isCurrent,
      boundary.validateStatusSnapshot
    );
    if (!options.metadataOnly && orderToUpdate.status === 'fulfilled' && previousStatus !== 'fulfilled') {
      assertNoSeparateFulfillments({ ...merged, ...statusSnapshot } as Partial<Order>, 'fulfilled');
    }
    updatePayload.order_data = statusSnapshot;
    if (Array.isArray(statusSnapshot.items)) {
      merged.items = statusSnapshot.items as Order['items'];
      updatePayload.items = statusSnapshot.items;
    }
    if (Array.isArray(statusSnapshot.payments)) {
      merged.payments = statusSnapshot.payments as Order['payments'];
    }
  }

  const { rpcName, rpcArguments } = buildUpdateOrderRpcCall(
    id,
    merged,
    updatePayload,
    expectedUpdatedAt
  );

  boundary.assertCurrent();
  let response: OrderRpcResponse;
  if (boundary.isActive) {
    try {
      response = (await withTimeout(
        invokeOrderUpdateRpc(rpcName, rpcArguments),
        30000,
        null,
        boundary.isCancellation
          ? 'devolucao:confirmar-cancelamento-comercial'
          : 'devolucao:confirmar-recebimento-comercial'
      )) as OrderRpcResponse;
    } catch {
      throw boundary.createUnconfirmedError();
    }
    if (!response || response.status === 0) throw boundary.createUnconfirmedError();
  } else {
    const write = () => invokeOrderUpdateRpc(rpcName, rpcArguments);
    if (
      rpcName === 'create_order_with_inventory_transaction' &&
      merged.orderType === 'sale' &&
      resultingStatus !== 'draft' &&
      currentUpdatedAt
    ) {
      const retryCall = buildUpdateOrderRpcCall(id, merged, updatePayload, currentUpdatedAt);
      response = await retryRolledBackOrderWrite(write, () =>
        invokeOrderUpdateRpc(retryCall.rpcName, retryCall.rpcArguments)
      );
    } else {
      response = await write();
    }
  }

  const { data: transaction, error: rpcError } = response;
  if (
    boundary.isActive &&
    rpcError &&
    (!rpcError.code || rpcError.code.startsWith('08') || ['40003', 'PGRST116'].includes(rpcError.code))
  ) {
    throw boundary.createUnconfirmedError();
  }
  if (rpcError?.message?.includes('ORDER_VERSION_CONFLICT')) {
    throw new Error(
      boundary.isActive
        ? 'A devolução comercial mudou. Atualize o histórico antes de confirmar a operação.'
        : expectedUpdatedAt
          ? 'O pedido mudou durante a conferência fiscal. Reabra a edição para revisar os dados atuais.'
          : 'O pedido mudou durante o salvamento. Reabra a edição para revisar os dados atuais.'
    );
  }
  if (rpcError) throw rpcError;

  let confirmedReturn: ReturnFulfillmentReceipt | ReturnCancellationReceipt | undefined;
  if (boundary.isActive) {
    confirmedReturn = boundary.parseReceipt(transaction);
    boundary.assertCurrent(true);
  }

  merged = { ...merged, ...(transaction?.order_data || {}) };

  const newStatus = orderToUpdate.status || merged.status || previousStatus;
  if (
    !options.metadataOnly &&
    !isIdentifiedTestArtifact(previousOrderData) &&
    !isIdentifiedTestArtifact(merged)
  ) {
    try {
      dispatchOrderUpdateNotifications(id, previousOrderData, merged, previousStatus, newStatus);
    } catch (error) {
      if (!boundary.isActive) throw error;
      console.error(
        '[OrderUpdate] A operação comercial foi confirmada, mas houve falha na notificação.',
        error
      );
    }
  }

  if (!options.metadataOnly && !isStatusOnlyUpdate && !merged.is_test) {
    syncCustomerToCrmBackground(
      merged.customerData?.id,
      merged.customerData?.phone,
      merged.marketingOrigin
    );
  }
  if (!options.metadataOnly) {
    void queryClient
      .invalidateQueries({ queryKey: ['orders'] })
      .catch((error) =>
        console.error('[OrderUpdate] Falha ao atualizar a lista de pedidos:', error)
      );
  }
  return confirmedReturn;
};

/** Confirma recebimento físico de devolução comercial usando validação Zod estrita e controle de versão. */
export const confirmReturnOrderFulfillment = async (
  input: ReturnFulfillmentValues,
  order: Order,
  isCurrent: () => boolean
): Promise<ReturnFulfillmentReceipt> => {
  const values = returnFulfillmentFormSchema.parse(input);
  const source = returnFulfillmentFormSchema.parse(
    getReturnFulfillmentFormValues(order, values.physicalConfirmed)
  );
  if (
    values.orderId !== source.orderId ||
    values.returnMethod !== source.returnMethod ||
    values.expectedUpdatedAt !== source.expectedUpdatedAt
  ) {
    throw new Error('A devolução comercial mudou. Reabra a confirmação.');
  }
  return returnFulfillmentReceiptSchema.parse(
    await executeUpdateOrder(values.orderId, { status: 'fulfilled' }, order, values.expectedUpdatedAt, {
      returnFulfillment: { isCurrent },
    })
  );
};

/** Confirma cancelamento de devolução comercial agendada usando validação Zod estrita e controle de versão. */
export const confirmReturnOrderCancellation = async (
  input: ReturnCancellationValues,
  order: Order,
  isCurrent: () => boolean
): Promise<ReturnCancellationReceipt> => {
  const values = returnCancellationFormSchema.parse(input);
  const source = returnCancellationFormSchema.parse(
    getReturnCancellationFormValues(order, values.cancellationConfirmed)
  );
  if (
    values.orderId !== source.orderId ||
    values.returnMethod !== source.returnMethod ||
    values.expectedUpdatedAt !== source.expectedUpdatedAt
  ) {
    throw new Error('A devolução comercial mudou. Reabra a confirmação.');
  }
  return returnCancellationReceiptSchema.parse(
    await executeUpdateOrder(
      values.orderId,
      { status: 'cancelled' },
      order,
      values.expectedUpdatedAt,
      { returnCancellation: { isCurrent } }
    )
  );
};
