import Order from '../../types/order.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { getNextOrderIndex, getOrderIndex } from '../orderCode';
import {
  resolveOrderCustomerSnapshot,
  buildOrderPersistencePayload,
} from '../orderSnapshotResolution';
import { ensureCustomerInCrm, syncCustomerToCrmBackground } from './orderCrmSyncService';
import { dispatchOrderCreationNotifications } from './orderNotificationDispatcher';
import { removeNonStockItemLinks } from '../sales/saleInventoryRules';
import { isIdentifiedTestArtifact } from '../../../../../shared-utils/testing/testArtifactPolicy';
import { queryClient } from '@/lib/queryClient';
import { ensureOrderItemsHaveFiscalSnapshots } from '../orderFiscalSnapshotService';
import { assertOrderHasNoCompositionLines } from './orderCompositionRules';
import { retryRolledBackOrderWrite } from './orderStatementTimeout';
import {
  UUID_PATTERN,
  applyTestArtifactCreateRules,
  assertNoSeparateFulfillments,
  assertValidMutationScheduling,
  assertValidOrderQuotedStatus,
  buildCreateOrderRpcCall,
} from './orderUpdateSchema';

const isIdempotencyContentConflict = (error: unknown): boolean => {
  const message = (error as { message?: unknown } | null)?.message;
  return (
    typeof message === 'string' &&
    message.includes('Identificador do pedido já utilizado com conteúdo diferente')
  );
};

const recoverIdempotencyKeyConflict = async (
  requestOrderId: string,
  orderToSave: Order,
  updateOrderFn: (id: string, partial: Partial<Order>, current?: Order) => Promise<void>
): Promise<string | null> => {
  const { data: existingOrder, error: lookupError } = await supabase
    .from('orders')
    .select('id, status, order_type, order_index')
    .eq('id', requestOrderId)
    .maybeSingle();

  if (lookupError || !existingOrder) return null;

  if (
    existingOrder.status === 'draft' &&
    existingOrder.order_type === (orderToSave.orderType || 'sale')
  ) {
    await updateOrderFn(requestOrderId, { ...orderToSave, id: requestOrderId });
    return String(requestOrderId);
  }

  const codeLabel = existingOrder.order_index ? `#${existingOrder.order_index}` : requestOrderId;
  throw new Error(
    `O pedido ${codeLabel} já foi salvo anteriormente (${existingOrder.status || 'finalizado'}). Atualize a página ou confira no histórico antes de tentar novamente.`
  );
};

/**
 * Criação atômica e persistência de pedidos com resolução de cliente, regras de estoque e notificações.
 */
export const executeSaveOrder = async (
  order: Order,
  updateOrderFn: (id: string, partial: Partial<Order>, current?: Order) => Promise<void>,
  options: { idempotencyKey?: string } = {}
): Promise<string> => {
  assertValidOrderQuotedStatus(order.status, order.orderType);
  if (!order.id) assertNoSeparateFulfillments(order, order.status);
  assertValidMutationScheduling(order, order.status);

  if (order.id) {
    await updateOrderFn(order.id, order);
    return order.id;
  }

  try {
    const sanitizedOrder = removeNonStockItemLinks(order);
    const [, orderWithCustomerSnapshot, itemsWithFiscalSnapshots] = await Promise.all([
      assertOrderHasNoCompositionLines(order),
      resolveOrderCustomerSnapshot(sanitizedOrder),
      ensureOrderItemsHaveFiscalSnapshots(
        sanitizedOrder.items || [],
        sanitizedOrder.nfeData
      ),
    ]);
    let orderToSave = {
      ...orderWithCustomerSnapshot,
      items: itemsWithFiscalSnapshots,
    };
    orderToSave = applyTestArtifactCreateRules(orderToSave);
    delete orderToSave.id;
    orderToSave.deleted = false;
    orderToSave.deletedAt = null;

    if (!orderToSave.is_test && !orderToSave.orderIndex) {
      const nextIndex = await getNextOrderIndex();
      orderToSave.orderIndex = nextIndex;
      orderToSave.orderNumber = nextIndex;
    }
    if (!orderToSave.is_test && !getOrderIndex(orderToSave)) {
      throw new Error('Não foi possível gerar um código válido. O pedido não foi salvo.');
    }

    const customerId = orderToSave.is_test
      ? orderToSave.customerData?.id
      : await ensureCustomerInCrm(
          orderToSave.customerData,
          orderToSave.marketingOrigin,
          true
        );
    if (orderToSave.is_test && !customerId) {
      throw new Error('Pedido de teste exige um cliente identificado da própria execução.');
    }
    if (customerId && orderToSave.customerData) {
      orderToSave.customerData.id = customerId;
    }

    const insertPayload = buildOrderPersistencePayload(orderToSave);
    const { requestOrderId, rpcName, rpcArgs } = buildCreateOrderRpcCall(orderToSave, insertPayload, options);

    const write = () => supabase.rpc(rpcName, rpcArgs);
    const { data: rpcData, error: rpcError } = orderToSave.orderType === 'sale' && orderToSave.status !== 'draft'
      ? await retryRolledBackOrderWrite(write)
      : await write();
    if (rpcError) {
      if (
        options.idempotencyKey &&
        rpcName === 'create_order_with_inventory_transaction' &&
        isIdempotencyContentConflict(rpcError)
      ) {
        const recoveredId = await recoverIdempotencyKeyConflict(
          requestOrderId,
          orderToSave,
          updateOrderFn
        );
        if (recoveredId) return recoveredId;
      }
      throw rpcError;
    }

    const rowId = (rpcData as any)?.id;
    const persistedIndex = getOrderIndex(rpcData as any) ?? undefined;

    if (
      !rowId ||
      (orderToSave.is_test
        ? !UUID_PATTERN.test(String(rowId)) || persistedIndex !== undefined
        : persistedIndex !== orderToSave.orderIndex && !(rpcData as any)?.idempotent_replay)
    ) {
      throw new Error(
        orderToSave.is_test
          ? 'O banco não confirmou o UUID do artefato de teste sem código comercial.'
          : 'O banco não confirmou o código do pedido. O cadastro foi interrompido.'
      );
    }

    orderToSave = { ...orderToSave, ...((rpcData as any)?.order_data || {}) };

    if (!orderToSave.is_test) {
      syncCustomerToCrmBackground(
        orderToSave.customerData?.id,
        orderToSave.customerData?.phone,
        orderToSave.marketingOrigin
      );
    }

    if (!isIdentifiedTestArtifact(orderToSave) && !(rpcData as any)?.idempotent_replay) {
      dispatchOrderCreationNotifications(rowId, orderToSave);
    }

    void queryClient
      .invalidateQueries({ queryKey: ['orders'] })
      .catch((error) =>
        console.error('[OrderCreation] Falha ao atualizar a lista de pedidos:', error)
      );
    return String(rowId);
  } catch (error) {
    console.error('Erro ao salvar o pedido: ', error);
    throw error;
  }
};
