import type React from 'react';
import { useCallback, useMemo } from 'react';
import type Order from '@/pages/types/order.type';
import type Item from '@/pages/types/items.type';
import type CustomerData from '@/pages/types/customerData.type';
import type Shipping from '@/pages/types/Shipping.type';
import type { Payment } from '@/pages/types/payments.type';
import { validateOrder, type ValidationErrors } from '@/pages/utils/sales/validations';
import { toast } from 'react-toastify';
import { getTestArtifactContext } from '../../../../../../../shared-utils/testing/testArtifactContext';
import { testArtifactMetadata } from '../../../../../../../shared-utils/testing/testArtifactPolicy';
import { requestConfirmation } from '@/components/shared/confirmationService';

interface UseSalesOrderFormActionsParams {
  latestState: React.MutableRefObject<any>;
  canAccessLogistics: boolean;
  setItemsWithHandlingReset: (update: React.SetStateAction<Item[]>) => void;
  setShipping: React.Dispatch<React.SetStateAction<Shipping>>;
  setDeliveryMethod: (method: 'delivery' | 'pickup') => void;
  setPayments: React.Dispatch<React.SetStateAction<any[]>>;
  handleCustomerDataChange: (...args: any[]) => void;
  refreshCustomerData: () => Promise<CustomerData | null>;
  setObservation: React.Dispatch<React.SetStateAction<string>>;
  handleItemChange: (...args: any[]) => void;
  handleSelectProduct: (...args: any[]) => void;
  setSeller: React.Dispatch<React.SetStateAction<string>>;
  setSellerId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setTestModeFields: React.Dispatch<React.SetStateAction<Pick<Order, 'is_test' | 'testArtifact'>>>;
  setMarketingOrigin: React.Dispatch<React.SetStateAction<string>>;
  setOrderIndex: React.Dispatch<React.SetStateAction<number | null>>;
  loadOrderForEditing: (order: Order) => void;
  handleAutoCalculateDistance: (...args: any[]) => any;
  handleSaveOrder: (...args: any[]) => Promise<any>;
  handleCompleteOrder: (...args: any[]) => Promise<any>;
  flushDraftAutoSave: (...args: any[]) => Promise<any>;
  setErrors: React.Dispatch<React.SetStateAction<ValidationErrors>>;
  setOrderDate: React.Dispatch<React.SetStateAction<string>>;
  setCurrentStep: React.Dispatch<React.SetStateAction<number>>;
  goToNextStep: () => void;
  goToPrevStep: () => void;
}

/** Agrupa as ações estáveis do formulário de vendas e limpeza seletiva de erros de validação. */
export function useSalesOrderFormActions({
  latestState,
  canAccessLogistics,
  setItemsWithHandlingReset,
  setShipping,
  setDeliveryMethod,
  setPayments,
  handleCustomerDataChange,
  refreshCustomerData,
  setObservation,
  handleItemChange,
  handleSelectProduct,
  setSeller,
  setSellerId,
  setTestModeFields,
  setMarketingOrigin,
  setOrderIndex,
  loadOrderForEditing,
  handleAutoCalculateDistance,
  handleSaveOrder,
  handleCompleteOrder,
  flushDraftAutoSave,
  setErrors,
  setOrderDate,
  setCurrentStep,
  goToNextStep,
  goToPrevStep,
}: UseSalesOrderFormActionsParams) {
  const clearForm = useCallback(async () => {
    if (await requestConfirmation({
      title: 'Limpar formulário do pedido?',
      message: 'Os dados não salvos deste pedido serão descartados.',
      confirmLabel: 'Limpar formulário',
      type: 'warning',
    })) {
      window.location.reload();
    }
  }, []);

  const setTestMode = useCallback((enabled: boolean) => {
    const identity = getTestArtifactContext();
    if (enabled && !identity) {
      toast.error('O modo de teste exige operador autorizado nesta execução.');
      return;
    }
    latestState.current.isTestMode = enabled;
    const fields: Pick<Order, 'is_test' | 'testArtifact'> =
      enabled && identity
        ? {
            is_test: true,
            testArtifact: testArtifactMetadata(identity) as NonNullable<Order['testArtifact']>,
          }
        : { is_test: false, testArtifact: null };
    latestState.current.testModeFields = fields;
    setTestModeFields(fields);
  }, [latestState, setTestModeFields]);

  const clearValidationErrors = useCallback((shouldClear: (key: string) => boolean) => {
    setErrors((previous) => {
      let changed = false;
      const next = { ...previous };
      Object.keys(next).forEach((key) => {
        if (shouldClear(key)) {
          delete next[key];
          changed = true;
        }
      });
      return changed ? next : previous;
    });
  }, [setErrors]);

  const setOrderShipping = useCallback((val: React.SetStateAction<Shipping>) => {
    setShipping(val);
    clearValidationErrors((key) => key.startsWith('shipping_'));
  }, [clearValidationErrors, setShipping]);

  const jumpToStep = useCallback((step: number) => {
    if (step === 4 && !canAccessLogistics) return;
    setCurrentStep(step);
  }, [canAccessLogistics, setCurrentStep]);

  const setOrderPayments = useCallback((update: React.SetStateAction<any[]>) => {
    const currentPayments = Array.isArray(latestState.current.payments) ? latestState.current.payments : [];
    const nextPayments = typeof update === 'function' ? update(currentPayments) : update;
    const usedIds = new Set<string>();
    const normalizedPayments: Payment[] = (Array.isArray(nextPayments) ? nextPayments : []).map((payment) => {
      if (latestState.current.orderType !== 'sale') return payment;
      const existingId = typeof payment?.id === 'string' && payment.id.trim() ? payment.id : undefined;
      const id = existingId && !usedIds.has(existingId) ? existingId : crypto.randomUUID();
      usedIds.add(id);
      return { ...payment, id };
    });
    latestState.current.payments = normalizedPayments;
    setPayments(normalizedPayments);

    if (latestState.current.orderType === 'sale') {
      const paymentsById = new Map(normalizedPayments.map((payment) => [payment.id!, payment]));
      setShipping((previous) => {
        const appointments = previous.scheduling.appointments || [];
        if (!appointments.some((appointment) => Array.isArray(appointment.payments))) return previous;
        let anyAppointmentChanged = false;
        const nextAppointments = appointments.map((appointment) => {
          if (!Array.isArray(appointment.payments)) return appointment;
          let appointmentChanged = false;
          const nextAssignedPayments = appointment.payments.flatMap((assignedPayment) => {
            const canonicalPayment = assignedPayment.id
              ? paymentsById.get(assignedPayment.id)
              : assignedPayment;
            if (!canonicalPayment) {
              appointmentChanged = true;
              return [];
            }
            if (canonicalPayment !== assignedPayment) appointmentChanged = true;
            return [canonicalPayment];
          });
          if (!appointmentChanged) return appointment;
          anyAppointmentChanged = true;
          return { ...appointment, payments: nextAssignedPayments };
        });
        if (!anyAppointmentChanged) return previous;
        return {
          ...previous,
          scheduling: {
            ...previous.scheduling,
            appointments: nextAppointments,
          },
        };
      });
    }
    clearValidationErrors((key) => key.startsWith('payment_') || key === 'payments_summary' ||
      key === 'shipping_operation_payments' ||
      (key.startsWith('shipping_appointment_') && key.endsWith('_payments')));
  }, [clearValidationErrors, latestState, setPayments, setShipping]);

  return useMemo(
    () => ({
      setItems: (update: React.SetStateAction<Item[]>) => {
        setItemsWithHandlingReset(update);
        clearValidationErrors((key) =>
          key.startsWith('item_') ||
          key === 'items_summary' ||
          (key.startsWith('shipping_appointment_') &&
            (key.endsWith('_items') || key.includes('_handling_') || key.includes('_assembly_')))
        );
      },
      setShipping: setOrderShipping,
      setDeliveryMethod,
      setPayments: setOrderPayments,
      setCustomerData: (...args: any[]) => {
        handleCustomerDataChange(...args);
        clearValidationErrors((key) => key.startsWith('customer_') || key === 'customer');
      },
      refreshCustomerData,
      setObservation,
      handleItemChange: (...args: any[]) => {
        handleItemChange(...args);
        const [index] = args;
        clearValidationErrors((key) =>
          key.startsWith(`item_${index}_`) ||
          (key.startsWith('shipping_appointment_') && key.endsWith('_items'))
        );
      },
      handleSelectProduct: (...args: any[]) => {
        handleSelectProduct(...args);
        const [index] = args;
        clearValidationErrors((key) =>
          key.startsWith(`item_${index}_`) ||
          (key.startsWith('shipping_appointment_') &&
            (key.endsWith('_items') || key.includes('_handling_') || key.includes('_assembly_')))
        );
      },
      setSeller: (val: string) => {
        setSeller(val);
        clearValidationErrors((key) => key === 'seller');
      },
      setSellerId,
      setSellerData: (data: { name: string; id?: string }) => {
        setSeller(data.name);
        setSellerId(data.id);
        clearValidationErrors((key) => key === 'seller');
      },
      setTestMode,
      setMarketingOrigin,
      setOrderIndex,
      loadOrderForEditing,
      handleAutoCalculateDistance,
      handleSaveOrder,
      handleCompleteOrder,
      flushDraftAutoSave,
      clearForm,
      setErrors,
      validateOrder,
      setOrderDate: (value: React.SetStateAction<string>) => {
        setOrderDate(value);
        clearValidationErrors((key) => key === 'date' || key === 'order_date');
      },
      goToNextStep,
      goToPrevStep,
      jumpToStep,
    }),
    [
      setItemsWithHandlingReset,
      clearValidationErrors,
      setShipping,
      setOrderShipping,
      setDeliveryMethod,
      setOrderPayments,
      handleCustomerDataChange,
      refreshCustomerData,
      setOrderDate,
      setErrors,
      setObservation,
      handleItemChange,
      handleSelectProduct,
      setSeller,
      setSellerId,
      setTestMode,
      setMarketingOrigin,
      setOrderIndex,
      loadOrderForEditing,
      handleAutoCalculateDistance,
      handleSaveOrder,
      handleCompleteOrder,
      flushDraftAutoSave,
      clearForm,
      goToNextStep,
      goToPrevStep,
      jumpToStep,
    ]
  );
}
