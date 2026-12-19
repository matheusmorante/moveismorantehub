import { supabase } from '../../../services/supabaseClient';
import { isLocalDeliveryProofUri } from './deliveryProofRules';
import { syncLocalOrderCaches } from './deliveryOrderCacheSync';
import { createDeliveryFlowRollbackActions } from './deliveryFlowRollbackActions';
import type {
  ArriveDestinationParams,
  ConfirmedRemoteOrderSnapshot,
  FinishDeliveryParams,
  StartRouteParams,
  StartServiceParams,
  UnattendedDeliveryParams,
} from './delivery-flow/deliveryFlow.types';
import {
  assertSingleFulfillmentSchedule,
  persistOfflineAwareDeliveryStep,
  safeRecordOfflineEvent,
} from './delivery-flow/deliveryFlowPersistence';
import { startDeliveryPreparation } from './delivery-flow/deliveryPreparationService';

export type {
  ArriveDestinationParams,
  ConfirmedRemoteOrderSnapshot,
  FinishDeliveryParams,
  StartRouteParams,
  StartServiceParams,
  UnattendedDeliveryParams,
} from './delivery-flow/deliveryFlow.types';

const rollbackActions = createDeliveryFlowRollbackActions(safeRecordOfflineEvent);

/**
 * Serviço de domínio responsável pela persistência e sincronização offline
 * dos eventos do fluxo de entrega (SRP & Separation of Concerns).
 */
export const deliveryFlowService = {
  /** Marca o início da etapa de preparação ao abrir o fluxo de entrega. */
  startPreparation: startDeliveryPreparation,

  /** Inicia a rota de entrega, gravando no Supabase e enfileirando o evento offline. */
  async startRoute({
    orderId,
    currentData,
    checklist,
    responsibles,
    userProfileId,
  }: StartRouteParams) {
    assertSingleFulfillmentSchedule(currentData);
    const now = new Date().toISOString();
    const primaryResponsible = responsibles[0];
    const responsibleName = responsibles.map((r) => r.name).join(', ');

    const payload = {
      deliveryStatus: 'in_progress',
      deliveryStartedAt: now,
      deliveryChecklist: checklist,
      deliveryResponsibles: responsibles,
      deliveryResponsibleName: responsibleName,
      deliveryResponsibleId: primaryResponsible?.id || userProfileId || null,
    };

    const updatedData: Record<string, any> = {
      ...currentData,
      ...payload,
    };
    delete updatedData.deliveryPreparationStartedAt;

    await persistOfflineAwareDeliveryStep({
      orderId,
      eventType: 'DELIVERY_START_ROUTE',
      payload,
      updatedData,
      dbUpdate: {
        delivery_status: 'in_progress',
        delivery_started_at: now,
        order_data: updatedData,
        updated_at: now,
      },
      warnMessage: '[deliveryFlowService] Falha na persistência direta do pedido:',
    });

    return {
      updatedData,
      responsibleName,
    };
  },

  /** Registra a chegada da equipe ao endereço do cliente (Etapa 3: Chegada). */
  async arriveAtDestination({ orderId, currentData }: ArriveDestinationParams) {
    const now = new Date().toISOString();
    const payload = {
      deliveryStatus: 'arrived',
      deliveryArrivedAt: now,
    };

    const updatedData = {
      ...currentData,
      ...payload,
    };

    await persistOfflineAwareDeliveryStep({
      orderId,
      eventType: 'DELIVERY_ARRIVE_DESTINATION',
      payload,
      updatedData,
      dbUpdate: {
        delivery_status: 'arrived',
        delivery_arrived_at: now,
        order_data: updatedData,
        updated_at: now,
      },
      warnMessage: '[deliveryFlowService] Falha na persistência de chegada:',
    });

    return { updatedData };
  },

  /** Inicia formalmente o atendimento no cliente (Etapa 4: Em Atendimento). */
  async startService({ orderId, currentData }: StartServiceParams) {
    const now = new Date().toISOString();
    const payload = {
      deliveryStatus: 'in_service',
      deliveryServiceStartedAt: now,
    };

    const updatedData = {
      ...currentData,
      ...payload,
    };

    await persistOfflineAwareDeliveryStep({
      orderId,
      eventType: 'DELIVERY_START_SERVICE',
      payload,
      updatedData,
      dbUpdate: {
        delivery_status: 'in_service',
        order_data: updatedData,
        updated_at: now,
      },
      warnMessage: '[deliveryFlowService] Falha na persistência de início de atendimento:',
    });

    return { updatedData };
  },

  /** Conclui a entrega e atualiza o resumo de pagamentos. */
  async finishDelivery({ orderId, currentData, payments }: FinishDeliveryParams) {
    assertSingleFulfillmentSchedule(currentData);
    const now = new Date().toISOString();
    const paidAmount = payments.reduce((total, payment) => {
      const amount = Number(payment.amount || 0);
      const fee = Number(payment.fee || 0);
      return total + amount + (payment.feeType === 'percentage' ? (amount * fee) / 100 : fee);
    }, 0);
    const totalValue = Number(currentData.paymentsSummary?.totalOrderValue || paidAmount);

    const payload = {
      payments,
      paymentsSummary: {
        ...currentData.paymentsSummary,
        totalOrderValue: totalValue,
        totalPaid: paidAmount,
        totalAmountPaid: paidAmount,
        amountRemaining: Math.max(0, totalValue - paidAmount),
      },
      status: 'fulfilled',
      deliveryStatus: 'completed',
      deliveryFinishedAt: now,
    };

    const updatedData = {
      ...currentData,
      ...payload,
    };

    try {
      await supabase
        .from('orders')
        .update({
          status: 'fulfilled',
          delivery_status: 'completed',
          delivery_finished_at: now,
          order_data: updatedData,
          updated_at: now,
        })
        .eq('id', orderId);
    } catch (dbErr) {
      console.warn('[deliveryFlowService] Falha na persistência de finalização:', dbErr);
    }

    await syncLocalOrderCaches(orderId, updatedData, 'fulfilled');
    await safeRecordOfflineEvent('DELIVERY_FINISH', 'order', orderId, payload);

    return { updatedData };
  },

  /** Registra insucesso na entrega (não foi possível entregar). */
  async recordUnattended({
    orderId,
    currentData,
    reason,
    notes,
    proofUrls,
    proofMetadata,
  }: UnattendedDeliveryParams) {
    const now = new Date().toISOString();
    const payload = {
      deliveryStatus: 'unattended',
      unattendedReason: reason,
      unattendedNotes: notes,
      unattendedProofUrl: proofUrls[0] || '',
      unattendedProofUrls: proofUrls,
      unattendedAt: now,
    };

    const updatedData = {
      ...currentData,
      ...payload,
    };

    const hasLocalProof = proofUrls.some(isLocalDeliveryProofUri);
    if (!hasLocalProof) {
      try {
        await supabase
          .from('orders')
          .update({
            delivery_status: 'unattended',
            order_data: updatedData,
            updated_at: now,
          })
          .eq('id', orderId);
      } catch (dbErr) {
        console.warn('[deliveryFlowService] Falha na persistência de insucesso:', dbErr);
      }
    }

    await syncLocalOrderCaches(orderId, updatedData);
    const localProofMetadata = (proofMetadata || []).filter(
      (proof) => proofUrls.includes(proof.uri) && isLocalDeliveryProofUri(proof.uri)
    );
    await safeRecordOfflineEvent('DELIVERY_UNATTENDED', 'order', orderId, {
      ...payload,
      ...(localProofMetadata.length ? { unattendedProofMetadata: localProofMetadata } : {}),
    });

    return { updatedData };
  },

  stepBackToPreparation: rollbackActions.stepBackToPreparation,
  stepBackToRoute: rollbackActions.stepBackToRoute,
  stepBackToArrival: rollbackActions.stepBackToArrival,
  cancelDelivery: rollbackActions.cancelDelivery,
};
