import type { Payment } from '../../../../types/payments.type';

export type OperationPaymentGroup = {
  id: string;
  payments?: Payment[];
};

export type OperationPaymentOption = {
  id: string;
  label: string;
};

const normalizePaymentStatus = (status: unknown) => String(status || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase();

export const canAssignPaymentToOperation = (payment: Payment) => {
  const status = normalizePaymentStatus(payment.status);
  return status.startsWith('pendente') || status.startsWith('pending');
};

export const getPaymentOperationAssignments = (operations: OperationPaymentGroup[]) => {
  const assignments = new Map<string, string>();
  const duplicatedPaymentIds = new Set<string>();

  operations.forEach((operation) => {
    (operation.payments || []).forEach((payment) => {
      if (!payment.id) return;
      const existingOperationId = assignments.get(payment.id);
      if (existingOperationId && existingOperationId !== operation.id) {
        duplicatedPaymentIds.add(payment.id);
      } else {
        assignments.set(payment.id, operation.id);
      }
    });
  });

  return Object.fromEntries(
    [...assignments.entries()].filter(([paymentId]) => !duplicatedPaymentIds.has(paymentId)),
  );
};

export const assignPaymentToOperation = <TOperation extends OperationPaymentGroup>(
  operations: TOperation[],
  payment: Payment,
  operationId: string,
): TOperation[] => {
  if (!payment.id) return operations;

  return operations.map((operation) => {
    const currentPayments = operation.payments || [];
    const paymentsWithoutTarget = currentPayments.filter((entry) => entry.id !== payment.id);
    const nextPayments = operation.id === operationId
      ? [...paymentsWithoutTarget, payment]
      : paymentsWithoutTarget;

    if (
      nextPayments.length === currentPayments.length &&
      nextPayments.every((entry, index) => entry === currentPayments[index])
    ) {
      return operation;
    }

    return { ...operation, payments: nextPayments };
  });
};

const paymentSignature = (payment: Payment) => JSON.stringify([
  String(payment.method || '').trim().toLowerCase(),
  Number(payment.amount) || 0,
  Number(payment.fee) || 0,
  payment.feeType || 'fixed',
  Number(payment.installments) || 1,
  payment.dueDate || '',
  payment.paymentDate || '',
  payment.fiscalCard || null,
]);

/** Older sales stored pending payments only at the order level. Treat them as Operation 1. */
export const assignUnassignedPendingPaymentsToFirstOperation = <TOperation extends OperationPaymentGroup>(
  operations: TOperation[],
  payments: Payment[],
  legacyPaymentIdPrefix = 'legacy-payment',
): TOperation[] => {
  const firstOperation = operations[0];
  if (!firstOperation) return operations;

  const assignedIds = new Set<string>();
  const assignedSignatures = new Map<string, number>();
  operations.forEach((operation) => {
    (operation.payments || []).forEach((payment) => {
      const id = typeof payment.id === 'string' ? payment.id.trim() : '';
      if (id) assignedIds.add(id);
      const signature = paymentSignature(payment);
      assignedSignatures.set(signature, (assignedSignatures.get(signature) || 0) + 1);
    });
  });

  return payments.reduce((currentOperations, payment, index) => {
    if (!canAssignPaymentToOperation(payment)) return currentOperations;

    const existingId = typeof payment.id === 'string' ? payment.id.trim() : '';
    if (existingId && assignedIds.has(existingId)) return currentOperations;

    const signature = paymentSignature(payment);
    const assignedSignatureCount = assignedSignatures.get(signature) || 0;
    const canMatchLegacyAssignment = !existingId || operations.some((operation) =>
      (operation.payments || []).some((assignedPayment) =>
        !assignedPayment.id && paymentSignature(assignedPayment) === signature,
      ),
    );
    if (assignedSignatureCount > 0 && canMatchLegacyAssignment) {
      assignedSignatures.set(signature, assignedSignatureCount - 1);
      return currentOperations;
    }

    const id = existingId || `${legacyPaymentIdPrefix}-${index + 1}`;
    if (assignedIds.has(id)) return currentOperations;
    assignedIds.add(id);
    return assignPaymentToOperation(currentOperations, { ...payment, id }, firstOperation.id);
  }, operations);
};

/** Resolve os pagamentos pendentes da operação e os exibidos na impressão da entrega/retirada. */
export const resolvePaymentsForOperation = <TOperation extends OperationPaymentGroup>({
  orderPayments = [],
  appointments = [],
  appointmentId,
  operationIndex,
  operationCount,
  legacyPaymentIdPrefix = 'legacy-payment',
}: {
  orderPayments?: Payment[];
  appointments?: TOperation[];
  appointmentId?: string;
  operationIndex: number;
  operationCount?: number;
  legacyPaymentIdPrefix?: string;
}): {
  appointment: TOperation | undefined;
  assignedPendingPayments: Payment[];
  documentPayments: Payment[];
} => {
  const totalOperations = Math.max(operationCount || 0, appointments.length, 1);
  // Só atribui pagamentos pendentes legados à Operação 1 quando todas as operações estão presentes;
  // caso contrário, uma operação posterior isolada em [appointment] seria confundida com a primeira.
  const canResolveLegacyPending = appointments.length >= totalOperations;
  const resolvedAppointments = canResolveLegacyPending
    ? assignUnassignedPendingPaymentsToFirstOperation(
        appointments,
        orderPayments,
        legacyPaymentIdPrefix,
      )
    : appointments;
  const appointment =
    (appointmentId
      ? resolvedAppointments.find((entry) => entry.id === appointmentId)
      : undefined) ||
    resolvedAppointments[operationIndex] ||
    (resolvedAppointments.length === 1 ? resolvedAppointments[0] : undefined);
  if (!appointment) {
    return {
      appointment: undefined,
      assignedPendingPayments: [],
      documentPayments: [],
    };
  }

  const assignedPendingPayments = appointment.payments || [];
  if (totalOperations <= 1) {
    return {
      appointment,
      assignedPendingPayments,
      documentPayments: orderPayments.length > 0 ? orderPayments : assignedPendingPayments,
    };
  }

  const assignedPendingIds = new Set<string>();
  const assignedPendingSignatureCounts = new Map<string, number>();
  let hasLegacyAssignedWithoutId = false;
  assignedPendingPayments.forEach((payment) => {
    const id = typeof payment.id === 'string' ? payment.id.trim() : '';
    if (id) assignedPendingIds.add(id);
    else hasLegacyAssignedWithoutId = true;
    const signature = paymentSignature(payment);
    assignedPendingSignatureCounts.set(signature, (assignedPendingSignatureCounts.get(signature) || 0) + 1);
  });

  const matchedAssignedIndices = new Set<number>();
  const documentPaymentsFromOrder = orderPayments.filter((payment) => {
    if (!canAssignPaymentToOperation(payment)) return true;

    const id = typeof payment.id === 'string' ? payment.id.trim() : '';
    const signature = paymentSignature(payment);
    if (id && assignedPendingIds.has(id)) {
      const currentCount = assignedPendingSignatureCounts.get(signature) || 0;
      if (currentCount > 0) assignedPendingSignatureCounts.set(signature, currentCount - 1);
      const assignedIdx = assignedPendingPayments.findIndex((entry) => entry.id?.trim() === id);
      if (assignedIdx >= 0) matchedAssignedIndices.add(assignedIdx);
      return true;
    }

    if (!id || hasLegacyAssignedWithoutId) {
      const remaining = assignedPendingSignatureCounts.get(signature) || 0;
      if (remaining > 0) {
        assignedPendingSignatureCounts.set(signature, remaining - 1);
        const assignedIdx = assignedPendingPayments.findIndex(
          (entry, idx) =>
            !matchedAssignedIndices.has(idx) &&
            (!id || !entry.id) &&
            paymentSignature(entry) === signature,
        );
        if (assignedIdx >= 0) matchedAssignedIndices.add(assignedIdx);
        return true;
      }
    }

    return false;
  });

  const extraAssignedPayments = assignedPendingPayments.filter(
    (_, idx) => !matchedAssignedIndices.has(idx),
  );

  return {
    appointment,
    assignedPendingPayments,
    documentPayments: [...documentPaymentsFromOrder, ...extraAssignedPayments],
  };
};
