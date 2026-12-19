import React from 'react';
import { PaymentsSummary, Payment } from '../../../types/payments.type';
import CurrencyInput from '../../../../components/inputs/CurrencyInput';
import CurrencyOrPercentInput from '../../../../components/inputs/CurrencyOrPercentInput';
import CurrencyDisplay from '../../../../components/display/CurrencyDisplay';
import { calcPaymentTotalValue } from '../../../utils/sales/calculations';
import PaymentMethodSelector from './PaymentMethodSelector';
import { ValidationErrors } from '../../../utils/sales/validations';
import type { OperationPaymentOption } from '../components/steps/operationPaymentAssignments';
import { usePaymentRowState } from './body-row/usePaymentRowState';
import {
  PaymentMagicAdjustButton,
  PaymentOperationAssignmentField,
  PaymentStatusSelect,
  PromissoryDueDateField,
} from './body-row/PaymentRowSharedControls';
import { PaymentRowMobileCard } from './body-row/PaymentRowMobileCard';

interface Props {
  payment: Payment;
  payments: Payment[];
  summary: PaymentsSummary;
  onChange: (idx: number, key: keyof Payment, value: number | string) => void;
  onChangeFee: (idx: number, fee: number, feeType: 'fixed' | 'percentage') => void;
  onDelete: () => void;
  idx: number;
  isMobile?: boolean;
  errors: ValidationErrors;
  deliveryMethod?: 'delivery' | 'pickup';
  excludedPayments?: Payment[];
  showOperationAssignment?: boolean;
  operationOptions?: OperationPaymentOption[];
  operationId?: string;
  operationAssignmentError?: boolean;
  onOperationChange?: (operationId: string) => void;
  onPendingPaymentStatusChange?: (payment: Payment) => void;
}

const BodyRow: React.FC<Props> = ({
  payment,
  payments,
  summary,
  onChange,
  onChangeFee,
  onDelete,
  idx,
  isMobile,
  errors,
  deliveryMethod = 'delivery',
  excludedPayments = [],
  showOperationAssignment = false,
  operationOptions = [],
  operationId,
  operationAssignmentError = false,
  onOperationChange,
  onPendingPaymentStatusChange,
}) => {
  const state = usePaymentRowState({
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
  });

  const operationAssignmentField = state.paymentCanBeAssigned ? (
    <PaymentOperationAssignmentField
      idx={idx}
      paymentId={payment.id}
      isMobile={isMobile}
      operationOptions={operationOptions}
      operationId={operationId}
      selectedOperationLabel={state.selectedOperationLabel}
      operationAssignmentError={operationAssignmentError}
      onOperationChange={onOperationChange}
    />
  ) : null;

  if (isMobile) {
    return (
      <PaymentRowMobileCard
        idx={idx}
        payment={payment}
        deliveryMethod={deliveryMethod}
        statusError={state.statusError}
        methodError={state.methodError}
        paymentDueDate={state.paymentDueDate}
        dueDateError={state.dueDateError}
        isPromissoryPayment={state.isPromissoryPayment}
        isDropdownOpen={state.isDropdownOpen}
        setIsDropdownOpen={state.setIsDropdownOpen}
        dropdownRef={state.dropdownRef}
        selectPaymentMethod={state.selectPaymentMethod}
        shouldAdjustPaymentAmount={state.shouldAdjustPaymentAmount}
        paymentAmountAdjustmentTitle={state.paymentAmountAdjustmentTitle}
        targetPaymentAmount={state.targetPaymentAmount}
        tempFeeReais={state.tempFeeReais}
        setTempFeeReais={state.setTempFeeReais}
        commitFeeReais={state.commitFeeReais}
        tempFeePercent={state.tempFeePercent}
        setTempFeePercent={state.setTempFeePercent}
        commitFeePercent={state.commitFeePercent}
        changePaymentStatus={(nextStatus) => void state.changePaymentStatus(nextStatus)}
        onChange={onChange}
        onDelete={onDelete}
        operationAssignmentField={operationAssignmentField}
      />
    );
  }

  return (
    <tr
      key={idx}
      className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors border-b border-slate-100 dark:border-slate-800 last:border-0"
    >
      <td className="px-4 py-3">
        <div className={state.isPromissoryPayment ? 'flex items-end gap-3' : ''}>
          <PaymentMethodSelector
            method={payment.method}
            amount={payment.amount}
            fee={payment.fee}
            feeType={payment.feeType}
            isPromissoryPayment={state.isPromissoryPayment}
            error={state.methodError}
            isOpen={state.isDropdownOpen}
            dropdownRef={state.dropdownRef}
            onToggle={() => state.setIsDropdownOpen(!state.isDropdownOpen)}
            onSelect={state.selectPaymentMethod}
          />
          {state.isPromissoryPayment && (
            <PromissoryDueDateField
              idx={idx}
              paymentDueDate={state.paymentDueDate}
              dueDateError={state.dueDateError}
              variant="desktop"
              onChange={onChange}
            />
          )}
        </div>
        {state.methodError && <p className="mt-1 text-[10px] text-red-600">{state.methodError}</p>}
      </td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-1 group/input">
          <CurrencyInput
            value={payment.amount}
            onChange={(value: number) => onChange(idx, 'amount', value)}
            showBadge={true}
            badgeText="R$"
          />
          {state.shouldAdjustPaymentAmount && (
            <PaymentMagicAdjustButton
              variant="desktop"
              title={state.paymentAmountAdjustmentTitle}
              onClick={() => onChange(idx, 'amount', state.targetPaymentAmount)}
            />
          )}
        </div>
      </td>
      <td className="px-4 py-2">
        <CurrencyInput
          value={state.tempFeeReais}
          onChange={(val: number) => state.setTempFeeReais(val)}
          onBlur={state.commitFeeReais}
          showBadge={true}
          badgeText="R$"
        />
      </td>
      <td className="px-4 py-2">
        <CurrencyOrPercentInput
          value={state.tempFeePercent}
          onChange={(val: number) => state.setTempFeePercent(val)}
          onBlur={state.commitFeePercent}
          showBadge={true}
          badgeText="%"
        />
      </td>
      <td className="px-4 py-2 text-right">
        <div className="font-bold text-slate-700 dark:text-slate-200">
          <CurrencyDisplay value={calcPaymentTotalValue(payment)} />
        </div>
      </td>
      <td className="px-4 py-2">
        <PaymentStatusSelect
          variant="desktop"
          status={payment.status}
          isPromissoryPayment={state.isPromissoryPayment}
          statusError={state.statusError}
          deliveryMethod={deliveryMethod}
          onStatusChange={(nextStatus) => void state.changePaymentStatus(nextStatus)}
        />
      </td>
      {showOperationAssignment && <td className="px-3 py-2">{operationAssignmentField}</td>}
      <td className="px-4 py-2 text-center border-none">
        <button
          type="button"
          onClick={onDelete}
          className="w-8 h-8 flex items-center justify-center text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all opacity-0 group-hover:opacity-100"
          title="Excluir pagamento"
        >
          <i className="bi bi-trash" />
        </button>
      </td>
    </tr>
  );
};

export default BodyRow;
