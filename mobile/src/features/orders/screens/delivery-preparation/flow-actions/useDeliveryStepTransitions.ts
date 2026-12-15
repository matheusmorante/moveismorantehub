import { useCallback } from 'react';
import { Alert } from 'react-native';
import { stopDeliveringBroadcast } from '../../../../../services/logistics/teamLocationService';
import { deliveryFlowService } from '../../../services/deliveryFlowService';
import { DELIVERY_OPERATION_FIELDS } from '../../../../../../../shared-utils/orderAppointmentOccurrences';
import type { SyncEventType } from '../../../../../services/offline/offlineTypes';
import type { LocalDeliveryProofMetadata } from '../../../services/deliveryProofRules';

interface UseDeliveryStepTransitionsParams {
  orderId: string;
  data: any;
  userProfileId?: string | null;
  operationId: string | null;
  saving: boolean;
  setSaving: (value: boolean) => void;
  setCancelling: (value: boolean) => void;
  setShowUnattendedModal: (open: boolean) => void;
  setShowCancelModal: (open: boolean) => void;
  onBack: (completed?: boolean) => void;
  syncOrderSnapshot: (updatedData: any, newStatus?: string) => any;
  saveOperation: (
    type: SyncEventType,
    patch: Record<string, unknown>,
    nextPayments?: Array<Record<string, unknown>>
  ) => Promise<any>;
  canStopLocation: () => boolean;
}

export function useDeliveryStepTransitions({
  orderId,
  data,
  userProfileId,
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
}: UseDeliveryStepTransitionsParams) {
  const runSimpleTransition = useCallback(
    async (
      eventType: SyncEventType,
      buildPatch: () => Record<string, unknown>,
      fallback: () => Promise<{ updatedData: any }>,
      fallbackErrorMessage: string,
      stopLocationAfter = false
    ) => {
      if (saving) return;
      setSaving(true);
      try {
        if (operationId) await saveOperation(eventType, buildPatch());
        else syncOrderSnapshot((await fallback()).updatedData);

        if (stopLocationAfter && userProfileId && canStopLocation()) {
          void stopDeliveringBroadcast(userProfileId);
        }
      } catch (error: any) {
        Alert.alert('Erro', error?.message || fallbackErrorMessage);
      } finally {
        setSaving(false);
      }
    },
    [saving, setSaving, operationId, saveOperation, syncOrderSnapshot, userProfileId, canStopLocation]
  );

  const handleArriveAtDestination = useCallback(
    () =>
      runSimpleTransition(
        'DELIVERY_ARRIVE_DESTINATION',
        () => ({ deliveryStatus: 'arrived', deliveryArrivedAt: new Date().toISOString() }),
        () => deliveryFlowService.arriveAtDestination({ orderId, currentData: data }),
        'Falha ao registrar chegada.'
      ),
    [runSimpleTransition, orderId, data]
  );

  const handleStartService = useCallback(
    () =>
      runSimpleTransition(
        'DELIVERY_START_SERVICE',
        () => ({ deliveryStatus: 'in_service', deliveryServiceStartedAt: new Date().toISOString() }),
        () => deliveryFlowService.startService({ orderId, currentData: data }),
        'Falha ao iniciar atendimento.'
      ),
    [runSimpleTransition, orderId, data]
  );

  const handleStepBackToPreparation = useCallback(
    () =>
      runSimpleTransition(
        'DELIVERY_STEP_BACK',
        () => ({
          deliveryStatus: null,
          deliveryPreparationStartedAt: new Date().toISOString(),
          deliveryStartedAt: null,
          deliveryArrivedAt: null,
          deliveryServiceStartedAt: null,
        }),
        () => deliveryFlowService.stepBackToPreparation(orderId, data),
        'Falha ao retroceder etapa.',
        true
      ),
    [runSimpleTransition, orderId, data]
  );

  const handleStepBackToRoute = useCallback(
    () =>
      runSimpleTransition(
        'DELIVERY_STEP_BACK',
        () => ({
          deliveryStatus: 'in_progress',
          deliveryPreparationStartedAt: data.deliveryPreparationStartedAt || null,
          deliveryStartedAt: data.deliveryStartedAt || null,
          deliveryArrivedAt: null,
          deliveryServiceStartedAt: null,
        }),
        () => deliveryFlowService.stepBackToRoute(orderId, data),
        'Falha ao retroceder etapa.'
      ),
    [runSimpleTransition, orderId, data]
  );

  const handleStepBackToArrival = useCallback(
    () =>
      runSimpleTransition(
        'DELIVERY_STEP_BACK',
        () => ({
          deliveryStatus: 'arrived',
          deliveryPreparationStartedAt: data.deliveryPreparationStartedAt || null,
          deliveryStartedAt: data.deliveryStartedAt || null,
          deliveryArrivedAt: data.deliveryArrivedAt || null,
          deliveryServiceStartedAt: null,
        }),
        () => deliveryFlowService.stepBackToArrival(orderId, data),
        'Falha ao retroceder etapa.'
      ),
    [runSimpleTransition, orderId, data]
  );

  const handleConfirmUnattended = useCallback(
    async (
      reason: string,
      notes: string,
      proofUrls: string[],
      proofMetadata?: LocalDeliveryProofMetadata[]
    ) => {
      try {
        if (operationId) {
          await saveOperation('DELIVERY_UNATTENDED', {
            deliveryStatus: 'unattended',
            unattendedAt: new Date().toISOString(),
            unattendedReason: reason,
            unattendedNotes: notes,
            unattendedProofUrl: proofUrls[0] || '',
            unattendedProofUrls: proofUrls,
            ...(proofMetadata?.length ? { unattendedProofMetadata: proofMetadata } : {}),
          });
        } else {
          syncOrderSnapshot(
            (
              await deliveryFlowService.recordUnattended({
                orderId,
                currentData: data,
                reason,
                notes,
                proofUrls,
                proofMetadata,
              })
            ).updatedData
          );
        }
        setShowUnattendedModal(false);

        if (userProfileId && canStopLocation()) {
          void stopDeliveringBroadcast(userProfileId);
        }

        Alert.alert('Insucesso Registrado', `O não atendimento foi registrado (${reason}).`, [
          { text: 'OK', onPress: () => onBack(true) },
        ]);
      } catch (error: any) {
        Alert.alert('Erro', error?.message || 'Falha ao registrar insucesso.');
      }
    },
    [
      operationId,
      saveOperation,
      syncOrderSnapshot,
      orderId,
      data,
      setShowUnattendedModal,
      userProfileId,
      canStopLocation,
      onBack,
    ]
  );

  const handleConfirmCancelDelivery = useCallback(async () => {
    setCancelling(true);
    try {
      if (operationId) {
        await saveOperation(
          'DELIVERY_CANCEL',
          Object.fromEntries(DELIVERY_OPERATION_FIELDS.map((key) => [key, null]))
        );
      } else {
        syncOrderSnapshot(
          (await deliveryFlowService.cancelDelivery(orderId, data)).updatedData,
          'scheduled'
        );
      }

      setShowCancelModal(false);

      if (userProfileId && canStopLocation()) {
        void stopDeliveringBroadcast(userProfileId);
      }

      onBack(true);
    } catch (err: any) {
      setShowCancelModal(false);
      Alert.alert('Erro', err?.message || 'Falha ao cancelar entrega');
    } finally {
      setCancelling(false);
    }
  }, [
    setCancelling,
    operationId,
    saveOperation,
    syncOrderSnapshot,
    orderId,
    data,
    setShowCancelModal,
    userProfileId,
    canStopLocation,
    onBack,
  ]);

  return {
    handleArriveAtDestination,
    handleStartService,
    handleStepBackToPreparation,
    handleStepBackToRoute,
    handleStepBackToArrival,
    handleConfirmUnattended,
    handleConfirmCancelDelivery,
  };
}
