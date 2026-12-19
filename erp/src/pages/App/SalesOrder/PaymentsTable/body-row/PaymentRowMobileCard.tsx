import React from 'react';
import CurrencyInput from '../../../../../components/inputs/CurrencyInput';
import CurrencyOrPercentInput from '../../../../../components/inputs/CurrencyOrPercentInput';
import CurrencyDisplay from '../../../../../components/display/CurrencyDisplay';
import type { Payment } from '../../../../types/payments.type';
import { calcPaymentTotalValue } from '../../../../utils/sales/calculations';
import PaymentMethodSelector from '../PaymentMethodSelector';
import {
  PaymentMagicAdjustButton,
  PaymentStatusSelect,
  PromissoryDueDateField,
} from './PaymentRowSharedControls';

interface PaymentRowMobileCardProps {
  idx: number;
  payment: Payment;
  deliveryMethod: 'delivery' | 'pickup';
  statusError?: string;
  methodError?: string;
  paymentDueDate?: string;
  dueDateError?: string;
  isPromissoryPayment: boolean;
  isDropdownOpen: boolean;
  setIsDropdownOpen: (open: boolean) => void;
  dropdownRef: React.RefObject<HTMLDivElement>;
  selectPaymentMethod: (method: string) => void;
  shouldAdjustPaymentAmount: boolean;
  paymentAmountAdjustmentTitle: string;
  targetPaymentAmount: number;
  tempFeeReais: number;
  setTempFeeReais: (val: number) => void;
  commitFeeReais: () => void;
  tempFeePercent: number;
  setTempFeePercent: (val: number) => void;
  commitFeePercent: () => void;
  changePaymentStatus: (status: string) => void;
  onChange: (idx: number, key: keyof Payment, value: number | string) => void;
  onDelete: () => void;
  operationAssignmentField: React.ReactNode;
}

export const PaymentRowMobileCard: React.FC<PaymentRowMobileCardProps> = ({
  idx,
  payment,
  deliveryMethod,
  statusError,
  methodError,
  paymentDueDate,
  dueDateError,
  isPromissoryPayment,
  isDropdownOpen,
  setIsDropdownOpen,
  dropdownRef,
  selectPaymentMethod,
  shouldAdjustPaymentAmount,
  paymentAmountAdjustmentTitle,
  targetPaymentAmount,
  tempFeeReais,
  setTempFeeReais,
  commitFeeReais,
  tempFeePercent,
  setTempFeePercent,
  commitFeePercent,
  changePaymentStatus,
  onChange,
  onDelete,
  operationAssignmentField,
}) => (
  <div
    className={`p-4 bg-white dark:bg-slate-900/40 rounded-2xl border shadow-sm relative group overflow-hidden ${
      statusError || methodError
        ? 'border-red-500 ring-2 ring-red-500/10'
        : 'border-slate-100 dark:border-slate-800'
    }`}
  >
    <div className="flex flex-col gap-4">
      <div
        className={
          isPromissoryPayment
            ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3'
            : 'flex items-center justify-between gap-2'
        }
      >
        <PaymentMethodSelector
          method={payment.method}
          amount={payment.amount}
          fee={payment.fee}
          feeType={payment.feeType}
          isPromissoryPayment={isPromissoryPayment}
          isMobile
          error={methodError}
          isOpen={isDropdownOpen}
          dropdownRef={dropdownRef}
          onToggle={() => setIsDropdownOpen(!isDropdownOpen)}
          onSelect={selectPaymentMethod}
        />
        {isPromissoryPayment && (
          <PromissoryDueDateField
            idx={idx}
            paymentDueDate={paymentDueDate}
            dueDateError={dueDateError}
            variant="mobile"
            onChange={onChange}
          />
        )}
        <button
          type="button"
          onClick={onDelete}
          className={`p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-2xl transition-all grow-0 shrink-0 ${
            isPromissoryPayment ? 'self-start' : ''
          }`}
        >
          <i className="bi bi-trash text-lg" />
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-x-4 gap-y-4">
        <div className="w-36 max-w-full space-y-1">
          <label className="block min-h-[14px] text-[9px] font-black uppercase text-slate-400">
            Valor
          </label>
          <div className="flex items-center gap-1 group/input">
            <CurrencyInput
              value={payment.amount}
              onChange={(value: number) => onChange(idx, 'amount', value)}
              showBadge={true}
              badgeText="R$"
            />
            {shouldAdjustPaymentAmount && (
              <PaymentMagicAdjustButton
                variant="mobile"
                title={paymentAmountAdjustmentTitle}
                onClick={() => onChange(idx, 'amount', targetPaymentAmount)}
              />
            )}
          </div>
        </div>

        <div className="w-32 max-w-full space-y-1">
          <label className="block min-h-[14px] text-[9px] font-black uppercase text-slate-400">
            Taxa R$
          </label>
          <CurrencyInput
            value={tempFeeReais}
            onChange={(val: number) => setTempFeeReais(val)}
            onBlur={commitFeeReais}
            showBadge={true}
            badgeText="R$"
          />
        </div>

        <div className="w-32 max-w-full space-y-1">
          <label className="block min-h-[14px] text-[9px] font-black uppercase text-slate-400">
            Taxa %
          </label>
          <CurrencyOrPercentInput
            value={tempFeePercent}
            onChange={(val: number) => setTempFeePercent(val)}
            onBlur={commitFeePercent}
            showBadge={true}
            badgeText="%"
          />
        </div>
        <div className="w-44 max-w-full space-y-1">
          <label
            className={`block min-h-[14px] text-[9px] font-black uppercase ${
              statusError ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
            }`}
          >
            Status <span className="text-red-500">*</span>
          </label>
          <PaymentStatusSelect
            variant="mobile"
            status={payment.status}
            isPromissoryPayment={isPromissoryPayment}
            statusError={statusError}
            deliveryMethod={deliveryMethod}
            onStatusChange={changePaymentStatus}
          />
        </div>
        {operationAssignmentField}
      </div>

      <div className="flex justify-between items-center pt-3 border-t border-slate-50 dark:border-slate-800 mt-2">
        <span className="text-[10px] font-black uppercase text-slate-400">
          Total com Taxas:
        </span>
        <div className="text-sm font-black text-indigo-600 dark:text-indigo-400">
          <CurrencyDisplay value={calcPaymentTotalValue(payment)} />
        </div>
      </div>
    </div>
  </div>
);
