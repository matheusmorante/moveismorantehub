import { supabase } from '../../../services/supabaseClient';
import { OrderRepository } from '../../../repositories/OrderRepository';
import { connectivityService } from '../../../services/offline/connectivityService';
import { hasSeparateFulfillments } from '../../../../../shared-utils/fulfillmentScheduleGuard';
import { getFulfillmentLabels } from '../domain/orderStatusPresentation';
import { safeRecordOfflineEvent } from './delivery-flow/deliveryFlowPersistence';
import { attachDeliveryOperationStates } from './deliveryOperationState';
import { saveDeliveryOperation } from './deliveryOperationService';
import { syncLocalOrderCaches } from './deliveryOrderCacheSync';

const ORDER_FULFILL_COLUMNS =
  'id,status,order_type,version,updated_at,order_data,order_delivery_operations(appointment_id,revision,state),order_payments(payment_index,payment_method,amount,fee,fee_type,status,installments,paid_at)';

export interface MarkOrderFulfilledResult {
  successMessage: string;
  pendingSync: boolean;
}

/**
 * Conclui um pedido/operação agendada a partir do rótulo de status na Agenda ou no Card da venda.
 * Quando há múltiplos agendamentos separados, conclui apenas a operação identificada via
 * saveDeliveryOperation, evitando sobrescrever o pedido inteiro.
 */
export async function markOrderFulfilled(targetOrder: Record<string, any>): Promise<MarkOrderFulfilledResult> {
  const orderId = String(targetOrder?.id || '').trim();
  if (!orderId) {
    throw new Error('Pedido inválido para alteração de status.');
  }

  let latestRow: Record<string, any> | null = null;
  if (!connectivityService.explicitlyOffline) {
    const { data, error } = await supabase
      .from('orders')
      .select(ORDER_FULFILL_COLUMNS)
      .eq('id', orderId)
      .maybeSingle();
    if (!error && data) {
      latestRow = attachDeliveryOperationStates(data);
    }
  }

  const localRecord = latestRow ? null : await OrderRepository.getById(orderId);
  const currentData = (
    latestRow?.order_data ||
    localRecord?.orderData ||
    targetOrder._sourceOrderData ||
    targetOrder.order_data ||
    {}
  ) as Record<string, any>;

  const orderType = String(
    latestRow?.order_type ||
      targetOrder.order_type ||
      targetOrder.orderType ||
      currentData.orderType ||
      'sale'
  ).toLowerCase();

  if (orderType === 'return') {
    throw new Error('Conclua a coleta desta devolução pelo módulo Devoluções.');
  }

  const currentStatus = String(
    latestRow?.status || currentData.status || targetOrder.status || ''
  ).toLowerCase();
  if (currentStatus === 'cancelled') {
    throw new Error('Pedido cancelado não pode ser marcado como atendido.');
  }
  if (currentStatus === 'draft') {
    throw new Error('Pedidos em rascunho precisam ser finalizados antes de serem atendidos.');
  }

  const labels = getFulfillmentLabels(targetOrder, 'Atendido');
  const now = new Date().toISOString();
  const appointmentId = targetOrder.scheduleAppointment?.appointmentId
    ? String(targetOrder.scheduleAppointment.appointmentId)
    : null;
  const requiresOperationScope =
    orderType === 'sale' &&
    (hasSeparateFulfillments(currentData.shipping?.scheduling, currentData.items) ||
      Boolean(appointmentId && currentData.deliveryOperations?.[appointmentId]));

  if (requiresOperationScope) {
    if (!appointmentId) {
      throw new Error(
        'Este pedido possui agendamentos separados por itens. Conclua cada operação individualmente.'
      );
    }
    const opState = currentData.deliveryOperations?.[appointmentId];
    if (opState?.deliveryStatus === 'completed' || opState?.deliveryFinishedAt) {
      return { successMessage: labels.successMessage, pendingSync: false };
    }
    const result = await saveDeliveryOperation({
      orderId,
      operationId: appointmentId,
      currentData,
      type: 'DELIVERY_FINISH',
      patch: {
        deliveryStatus: 'completed',
        deliveryFinishedAt: now,
      },
    });
    return {
      successMessage: labels.successMessage,
      pendingSync: result.pendingSync,
    };
  }

  if (currentStatus === 'fulfilled') {
    return { successMessage: labels.successMessage, pendingSync: false };
  }

  const payload = {
    status: 'fulfilled',
    deliveryStatus: 'completed',
    deliveryFinishedAt: now,
  };
  const updatedData = {
    ...currentData,
    ...payload,
  };

  let pendingSync = connectivityService.explicitlyOffline;
  if (!connectivityService.explicitlyOffline) {
    const { error } = await supabase
      .from('orders')
      .update({
        status: 'fulfilled',
        delivery_status: 'completed',
        delivery_finished_at: now,
        order_data: updatedData,
        updated_at: now,
      })
      .eq('id', orderId);
    if (error) {
      throw new Error('Não foi possível atualizar o status do pedido.');
    }
  }

  await syncLocalOrderCaches(orderId, updatedData, 'fulfilled');
  if (connectivityService.explicitlyOffline) {
    await safeRecordOfflineEvent('DELIVERY_FINISH', 'order', orderId, payload);
  }

  return {
    successMessage: labels.successMessage,
    pendingSync,
  };
}
