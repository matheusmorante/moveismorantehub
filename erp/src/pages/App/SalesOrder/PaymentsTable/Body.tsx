import React from 'react';
import { Payment, PaymentsSummary } from '../../../types/payments.type';
import { sanitizePayment } from '../../../utils/sanitization';
import BodyRow from './BodyRow';
import { ValidationErrors } from '../../../utils/sales/validations';
import type { OperationPaymentOption } from '../components/steps/operationPaymentAssignments';
import { canAssignPaymentToOperation } from '../components/steps/operationPaymentAssignments';

interface Props {
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  summary: PaymentsSummary;
  isMobile?: boolean;
  errors: ValidationErrors;
  deliveryMethod?: 'delivery' | 'pickup';
  excludedPayments?: Payment[];
  operationOptions?: OperationPaymentOption[];
  operationAssignments?: Record<string, string>;
  onOperationChange?: (payment: Payment, operationId: string) => void;
  onPendingPaymentStatusChange?: (payment: Payment) => void;
}

const Body = ({ payments, setPayments, summary, isMobile, errors, deliveryMethod, excludedPayments = [], operationOptions, operationAssignments = {}, onOperationChange, onPendingPaymentStatusChange }: Props) => {
  const changeFee = (idx: number, fee: number, feeType: 'fixed' | 'percentage') => {
    setPayments((prev: Payment[]) => {
      const newPayments = [...prev];
      let newPayment = { ...newPayments[idx], fee, feeType };
      newPayment = sanitizePayment(newPayment);
      newPayments[idx] = newPayment;
      return newPayments;
    });
  };

  const changePayments = (idx: number, key: keyof Payment, value: string | number): void => {
    setPayments((prev: Payment[]) => {
      const newPayments = [...prev];
      let newPayment = { ...newPayments[idx], [key]: value };
      newPayment = sanitizePayment(newPayment);

      newPayments[idx] = newPayment;

      return newPayments;
    });
  };

  const deletePayment = (targetIdx: number) => {
    setPayments((prev: Payment[]) => {
      return [...prev].filter((_, idx) => idx !== targetIdx);
    });
  };

  const content = payments.map((payment, idx) => (
    <BodyRow
      key={idx}
      onChangeFee={changeFee}
      onChange={changePayments}
      onDelete={() => deletePayment(idx)}
      payment={payment}
      payments={payments}
      summary={summary}
      idx={idx}
      isMobile={isMobile}
      errors={errors}
      deliveryMethod={deliveryMethod}
      excludedPayments={excludedPayments}
      showOperationAssignment={Boolean(operationOptions)}
      operationOptions={operationOptions}
      operationId={payment.id ? operationAssignments[payment.id] : undefined}
      operationAssignmentError={Boolean(
        errors.shipping_operation_payments &&
        canAssignPaymentToOperation(payment) &&
        !(payment.id && operationAssignments[payment.id]),
      )}
      onOperationChange={(operationId) => onOperationChange?.(payment, operationId)}
      onPendingPaymentStatusChange={onPendingPaymentStatusChange}
    />
  ));

  if (isMobile) {
    return <div className="space-y-4">{content}</div>;
  }

  return <tbody>{content}</tbody>;
};

export default Body;
