import { useState, useMemo, useCallback } from 'react';
import { Alert } from 'react-native';
import { formatOrderCode } from '../../../../utils/orderUtils';
import {
  broadcastInitialDeliveryStatus,
  stopDeliveringBroadcast,
} from '../../../../services/logistics/teamLocationService';
import { buildDeliveryChecklist } from '../../utils/deliveryChecklist';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import {
  deliveryRouteFormSchema,
  deliveryFinishFormSchema,
} from '../../../../../../shared-utils/operationsFormSchemas';
import { deliveryFlowService } from '../../services/deliveryFlowService';
import type {
  UseDeliveryFlowActionsOptions,
  UseDeliveryFlowActionsReturn,
} from './deliveryPreparation.types';
import { useDeliveryModals } from './useDeliveryModals';
import {
  resolveDeliveryStep,
  isDeliveryChecklistComplete as checkChecklistComplete,
  areDeliveryPaymentsPaid,
} from './deliveryFlowStepRules';
import { useDeliveryOperationSync } from './flow-actions/useDeliveryOperationSync';
import { useDeliveryStepTransitions } from './flow-actions/useDeliveryStepTransitions';

/**
 * Hook orquestrador do fluxo de entrega (SRP & Clean Architecture).
 * Gerencia o estado de interface, formulários Zod, validações de saída
 * e delega persistência para o `deliveryFlowService`.
 */
export function useDeliveryFlowActions({
  order,
  userProfile,
  responsibles,
  onBack,
  fulfillmentSuccessMessage,
}: UseDeliveryFlowActionsOptions): UseDeliveryFlowActionsReturn {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [routeStartError, setRouteStartError] = useState<string | null>(null);

  const {
    showUnattendedModal,
    setShowUnattendedModal,
    showCancelModal,
    setShowCancelModal,
    showStartConfirmModal,
    setShowStartConfirmModal,
  } = useDeliveryModals();

  const {
    deliveryData,
    payments,
    setPayments,
    operationId,
    operationPendingSyncRef,
    syncOrderSnapshot,
    saveOperation,
    canStopLocation,
  } = useDeliveryOperationSync(order, userProfile?.id);

  const checklist = useMemo(() => buildDeliveryChecklist(order), [order]);
  const isChecklistComplete = useMemo(
    () => checkChecklistComplete(checklist, checked),
    [checklist, checked]
  );

  const routeForm = useZodForm(deliveryRouteFormSchema, {
    orderId: String(order.id || ''),
    checklist: checklist.map((item) => ({ ...item, checked: Boolean(checked[item.id]) })),
    responsibles,
  });

  const finishForm = useZodForm(deliveryFinishFormSchema, {
    orderId: String(order.id || ''),
    payments,
  });

  const data = deliveryData;
  const { currentStep, headerTitle, isInArrival, isInService, isInTransit, isInProgress } = useMemo(
    () => resolveDeliveryStep(data),
    [data]
  );
  const paymentsConfirmed = useMemo(() => areDeliveryPaymentsPaid(payments), [payments]);

  const handleStartRoute = useCallback(async (): Promise<boolean> => {
    if (saving) return false;
    setRouteStartError(null);
    if (!isChecklistComplete) {
      setRouteStartError('Confira todos os itens do checklist antes de iniciar o deslocamento.');
      return false;
    }
    try {
      const started = await routeForm.validateAndRun(
        {
          orderId: String(order.id || ''),
          checklist: checklist.map((item) => ({ ...item, checked: Boolean(checked[item.id]) })),
          responsibles,
        },
        async (values) => {
          setSaving(true);
          try {
            const responsibleName = responsibles.map((person) => person.name).join(', ');
            const updatedData = operationId
              ? await saveOperation('DELIVERY_START_ROUTE', {
                  deliveryStatus: 'in_progress',
                  deliveryStartedAt: new Date().toISOString(),
                  deliveryPreparationStartedAt: null,
                  deliveryChecklist: values.checklist,
                  deliveryResponsibles: responsibles,
                  deliveryResponsibleName: responsibleName,
                  deliveryResponsibleId: responsibles[0]?.id || userProfile?.id || null,
                })
              : syncOrderSnapshot(
                  (
                    await deliveryFlowService.startRoute({
                      orderId: values.orderId,
                      currentData: data,
                      checklist: values.checklist,
                      responsibles,
                      userProfileId: userProfile?.id,
                    })
                  ).updatedData
                );

            if (userProfile?.id && updatedData.deliveryResponsibleId === userProfile.id) {
              void broadcastInitialDeliveryStatus(userProfile, {
                id: order.id,
                code: formatOrderCode(order),
              });
            }

            return true;
          } catch (error: any) {
            setRouteStartError(error?.message || 'Não foi possível iniciar o deslocamento.');
            return false;
          } finally {
            setSaving(false);
          }
        },
        (errors) => {
          setRouteStartError(
            Object.values(flattenFormErrors(errors))[0] || 'Revise os dados da entrega.'
          );
        }
      );
      return started === true;
    } catch (error: any) {
      setRouteStartError(error?.message || 'Não foi possível iniciar o deslocamento.');
      return false;
    }
  }, [
    saving,
    isChecklistComplete,
    routeForm,
    order,
    checklist,
    checked,
    responsibles,
    data,
    userProfile,
    syncOrderSnapshot,
    operationId,
    saveOperation,
  ]);

  const handleConfirmStartRoute = useCallback(async () => {
    const started = await handleStartRoute();
    if (started) setShowStartConfirmModal(false);
  }, [handleStartRoute, setShowStartConfirmModal]);

  const clearRouteStartError = useCallback(() => setRouteStartError(null), []);
  const handleFinishDelivery = useCallback(async () => {
    if (saving) return;
    if (!paymentsConfirmed) {
      Alert.alert(
        'Pagamento pendente',
        'Confirme todos os pagamentos como pagos antes de finalizar a entrega.'
      );
      return;
    }
    await finishForm.validateAndRun(
      { orderId: String(order.id || ''), payments },
      async (values) => {
        setSaving(true);
        try {
          if (operationId) {
            await saveOperation(
              'DELIVERY_FINISH',
              { deliveryStatus: 'completed', deliveryFinishedAt: new Date().toISOString() },
              values.payments
            );
          } else {
            syncOrderSnapshot(
              (
                await deliveryFlowService.finishDelivery({
                  orderId: values.orderId,
                  currentData: data,
                  payments: values.payments,
                })
              ).updatedData,
              'fulfilled'
            );
          }
          if (userProfile?.id && canStopLocation()) {
            await stopDeliveringBroadcast(userProfile.id);
          }
          Alert.alert(
            '🎉 Entrega Finalizada!',
            operationId
              ? operationPendingSyncRef.current
                ? 'Operação registrada no aparelho e aguardando sincronização.'
                : 'Operação de entrega concluída.'
              : fulfillmentSuccessMessage,
            [{ text: 'OK', onPress: () => onBack(true) }]
          );
        } catch (error: any) {
          Alert.alert('Erro ao finalizar', error?.message || 'Falha ao concluir entrega.');
        } finally {
          setSaving(false);
        }
      },
      (errors) => Alert.alert('Revise a entrega', Object.values(flattenFormErrors(errors))[0])
    );
  }, [
    saving, paymentsConfirmed, finishForm, order.id, payments, data, userProfile,
    fulfillmentSuccessMessage, onBack, syncOrderSnapshot, operationId,
    operationPendingSyncRef, saveOperation, canStopLocation,
  ]);

  const transitions = useDeliveryStepTransitions({
    orderId: order.id,
    data,
    userProfileId: userProfile?.id,
    operationId,
    saving,
    setSaving,
    setCancelling,
    setShowUnattendedModal,
    setShowCancelModal,
    onBack,
    syncOrderSnapshot,
    saveOperation,
    canStopLocation,
  });

  const handleToggleChecklist = useCallback((id: string) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return {
    deliveryData,
    checklist,
    checked,
    handleToggleChecklist,
    payments,
    setPayments,
    saving,
    cancelling,
    showUnattendedModal,
    setShowUnattendedModal,
    showCancelModal,
    setShowCancelModal,
    showStartConfirmModal,
    setShowStartConfirmModal,
    routeStartError,
    clearRouteStartError,
    isInArrival,
    isInService,
    isInTransit,
    isInProgress,
    currentStep,
    headerTitle,
    paymentsConfirmed,
    isChecklistComplete,
    handleStartRoute,
    handleConfirmStartRoute,
    handleFinishDelivery,
    ...transitions,
  };
}
