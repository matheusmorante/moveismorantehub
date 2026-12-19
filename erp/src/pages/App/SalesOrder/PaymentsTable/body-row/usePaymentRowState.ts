import { useEffect, useRef, useState } from 'react';
import { requestConfirmation } from '@/components/shared/confirmationService';
import type { Payment, PaymentsSummary } from '../../../../types/payments.type';
import { formatCurrency } from '../../../../utils/shared/formatters';
import type { ValidationErrors } from '../../../../utils/sales/validations';
import {
  getOrderPaymentDueDate,
  isPromissoryPaymentMethod,
} from '../../../../../../../shared-utils/orderPaymentState';
import { findSenffCreditOption } from '../../../../../../../shared-utils/orders/senffCredit';
import {
  canAssignPaymentToOperation,
  type OperationPaymentOption,
} from '../../components/steps/operationPaymentAssignments';

interface UsePaymentRowStateParams {
  payment: Payment;
  payments: Payment[];
  summary: PaymentsSummary;
  idx: number;
  errors: ValidationErrors;
  excludedPayments: Payment[];
  showOperationAssignment: boolean;
  operationOptions: OperationPaymentOption[];
  operationId?: string;
  onChange: (idx: number, key: keyof Payment, value: number | string) => void;
  onChangeFee: (idx: number, fee: number, feeType: 'fixed' | 'percentage') => void;
  onPendingPaymentStatusChange?: (payment: Payment) => void;
}

export const usePaymentRowState = ({
  payment,
  payments,
  summary,
  idx,
  errors,
  excludedPayments,
  showOperationAssignment,
  operationOptions,
  operationId,
  onChange,
  onChangeFee,
  onPendingPaymentStatusChange,
}: UsePaymentRowStateParams) => {
  const statusError = errors[`payment_${idx}_status`];
  const methodError = errors[`payment_${idx}_method`];
  const paymentDueDate = getOrderPaymentDueDate(payment, undefined);
  const dueDateError = paymentDueDate ? undefined : errors[`payment_${idx}_dueDate`];
  const isPromissoryPayment = isPromissoryPaymentMethod(payment.method);

  const otherPaymentAmounts = payments.reduce(
    (total, otherPayment, paymentIdx) =>
      paymentIdx === idx ? total : total + (Number(otherPayment.amount) || 0),
    0
  );
  const excludedPaymentAmounts = excludedPayments.reduce(
    (total, otherPayment) => total + (Number(otherPayment.amount) || 0),
    0
  );
  const targetPaymentAmount = Math.max(
    0,
    Number(
      (
        summary.totalOrderValue -
        summary.totalPaymentsFee -
        otherPaymentAmounts -
        excludedPaymentAmounts
      ).toFixed(2)
    )
  );
  const paymentAmountDifference = Number((targetPaymentAmount - payment.amount).toFixed(2));
  const shouldAdjustPaymentAmount = Math.abs(paymentAmountDifference) > 0.01;
  const paymentAmountAdjustmentTitle =
    paymentAmountDifference > 0
      ? `Ajustar o restante nos pagamentos (aumentar ${formatCurrency(paymentAmountDifference)})`
      : `Ajustar o restante nos pagamentos (reduzir ${formatCurrency(Math.abs(paymentAmountDifference))})`;

  const paymentCanBeAssigned = showOperationAssignment && canAssignPaymentToOperation(payment);
  const selectedOperationLabel = operationOptions.find((operation) => operation.id === operationId)?.label;

  const changePaymentStatus = async (status: string) => {
    if (
      !status ||
      !(await requestConfirmation({
        title: 'Alterar status do pagamento?',
        message: `Tem certeza que quer alterar o status para "${status}"?`,
        confirmLabel: 'Alterar status',
        type: 'warning',
      }))
    ) {
      return;
    }

    onChange(idx, 'status', status);
    const updatedPayment = { ...payment, status };
    if (canAssignPaymentToOperation(updatedPayment)) {
      onPendingPaymentStatusChange?.(updatedPayment);
    }
  };

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectPaymentMethod = (method: string) => {
    onChange(idx, 'method', method);
    const selectedInstallments = Number(method.match(/(\d+)x$/i)?.[1]);
    onChange(
      idx,
      'installments',
      Number.isInteger(selectedInstallments) && selectedInstallments > 0 ? selectedInstallments : 1
    );
    if (isPromissoryPaymentMethod(method)) {
      onChange(idx, 'status', 'N/A');
    } else if (payment.status === 'N/A') {
      onChange(idx, 'status', '');
    }
    const senffOption = findSenffCreditOption(method);
    const previousSenffOption = findSenffCreditOption(payment.method);
    if (senffOption) {
      onChangeFee(idx, senffOption.rate, 'percentage');
    } else if (
      previousSenffOption &&
      payment.feeType === 'percentage' &&
      payment.fee === previousSenffOption.rate
    ) {
      onChangeFee(idx, 0, 'fixed');
    }
    setIsDropdownOpen(false);
  };

  const feeReaisVal =
    payment.feeType === 'fixed'
      ? payment.fee
      : payment.amount > 0
        ? (payment.amount * payment.fee) / 100
        : 0;
  const feePercentVal =
    payment.feeType === 'percentage'
      ? payment.fee
      : payment.amount > 0
        ? (payment.fee / payment.amount) * 100
        : 0;

  const [tempFeeReais, setTempFeeReais] = useState<number>(feeReaisVal);
  const [tempFeePercent, setTempFeePercent] = useState<number>(feePercentVal);

  useEffect(() => {
    setTempFeeReais(feeReaisVal);
    setTempFeePercent(feePercentVal);
  }, [feeReaisVal, feePercentVal, payment.fee, payment.feeType, payment.amount]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  return {
    statusError,
    methodError,
    paymentDueDate,
    dueDateError,
    isPromissoryPayment,
    targetPaymentAmount,
    shouldAdjustPaymentAmount,
    paymentAmountAdjustmentTitle,
    paymentCanBeAssigned,
    selectedOperationLabel,
    changePaymentStatus,
    isDropdownOpen,
    setIsDropdownOpen,
    dropdownRef,
    selectPaymentMethod,
    tempFeeReais,
    setTempFeeReais,
    tempFeePercent,
    setTempFeePercent,
    commitFeeReais: () => onChangeFee(idx, tempFeeReais, 'fixed'),
    commitFeePercent: () => onChangeFee(idx, tempFeePercent, 'percentage'),
  };
};
