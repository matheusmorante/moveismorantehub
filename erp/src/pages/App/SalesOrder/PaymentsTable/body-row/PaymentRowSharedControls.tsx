import React from 'react';
import type { Payment } from '../../../../types/payments.type';
import type { OperationPaymentOption } from '../../components/steps/operationPaymentAssignments';

export const PaymentOperationAssignmentField: React.FC<{
  idx: number;
  paymentId?: string;
  isMobile?: boolean;
  operationOptions: OperationPaymentOption[];
  operationId?: string;
  selectedOperationLabel?: string;
  operationAssignmentError: boolean;
  onOperationChange?: (operationId: string) => void;
}> = ({
  idx,
  paymentId,
  isMobile,
  operationOptions,
  operationId,
  selectedOperationLabel,
  operationAssignmentError,
  onOperationChange,
}) => (
  <div className={isMobile ? 'min-w-0 flex-1 space-y-1' : 'min-w-[170px]'}>
    {isMobile && (
      <label
        htmlFor={`payment-${idx}-operation`}
        className="block min-h-[14px] text-[9px] font-black uppercase text-slate-400"
      >
        Operação <span className="text-red-500">*</span>
      </label>
    )}
    <div>
      <select
        id={`payment-${idx}-operation`}
        aria-label={`Operação do pagamento ${idx + 1}`}
        aria-invalid={operationAssignmentError && !operationId}
        required
        value={operationId || ''}
        disabled={!paymentId || operationOptions.length === 0}
        onChange={(event) => onOperationChange?.(event.target.value)}
        className={`w-full border-b-2 bg-transparent px-2 py-2 text-xs font-semibold outline-none transition-colors focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-200 ${
          operationAssignmentError && !operationId
            ? 'border-red-500 text-red-700 dark:text-red-300'
            : 'border-slate-200 dark:border-slate-700'
        }`}
      >
        <option value="" disabled>
          {operationOptions.length ? 'Selecionar operação...' : 'Cadastre uma operação'}
        </option>
        {operationId && !selectedOperationLabel && (
          <option value={operationId}>Operação não encontrada</option>
        )}
        {operationOptions.map((operation) => (
          <option key={operation.id} value={operation.id}>
            {operation.label}
          </option>
        ))}
      </select>
      {operationAssignmentError && !operationId && (
        <p className="mt-1 text-[10px] text-red-600">Selecione a operação deste pagamento.</p>
      )}
    </div>
  </div>
);

export const PromissoryDueDateField: React.FC<{
  idx: number;
  paymentDueDate?: string;
  dueDateError?: string;
  variant: 'mobile' | 'desktop';
  onChange: (idx: number, key: keyof Payment, value: number | string) => void;
}> = ({ idx, paymentDueDate, dueDateError, variant, onChange }) => (
  <div className={variant === 'mobile' ? 'min-w-0 space-y-1' : 'min-w-[180px] flex-1 space-y-1'}>
    <label
      htmlFor={`payment-${idx}-first-installment-due-date`}
      className={`block text-[9px] font-black uppercase ${
        dueDateError ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
      }`}
    >
      Vencimento da 1ª parcela <span className="text-red-500">*</span>
    </label>
    <input
      id={`payment-${idx}-first-installment-due-date`}
      type="date"
      value={paymentDueDate || ''}
      onChange={(event) => onChange(idx, 'dueDate', event.target.value)}
      className={`w-full ${variant === 'mobile' ? 'min-w-0 ' : ''}border-b-2 bg-slate-50 px-3 py-2 text-xs text-slate-700 outline-none transition-colors focus:border-blue-600 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500 ${
        dueDateError
          ? 'border-red-500 focus:border-red-500'
          : 'border-slate-200 dark:border-slate-700'
      }`}
    />
    {dueDateError && <p className="text-[10px] text-red-600">{dueDateError}</p>}
  </div>
);

export const PaymentMagicAdjustButton: React.FC<{
  variant: 'mobile' | 'desktop';
  title: string;
  onClick: () => void;
}> = ({ variant, title, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`p-1.5 text-amber-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 ${
      variant === 'mobile' ? 'rounded-xl' : 'rounded-lg'
    } transition-all shrink-0`}
    title={title}
  >
    <i className="bi bi-magic" />
  </button>
);

export const PaymentStatusSelect: React.FC<{
  variant: 'mobile' | 'desktop';
  status: string;
  isPromissoryPayment: boolean;
  statusError?: string;
  deliveryMethod: 'delivery' | 'pickup';
  onStatusChange: (status: string) => void;
}> = ({
  variant,
  status,
  isPromissoryPayment,
  statusError,
  deliveryMethod,
  onStatusChange,
}) => (
  <div className={variant === 'desktop' ? 'relative group/status min-w-[140px]' : 'relative'}>
    <select
      className={`w-full appearance-none border-b-2 bg-transparent px-3 py-2 ${
        variant === 'mobile' ? 'text-xs font-bold leading-4' : 'text-sm'
      } outline-none transition-colors focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-70 dark:text-slate-200 dark:focus:border-blue-500 ${
        statusError
          ? 'border-red-500 focus:border-red-500'
          : 'border-slate-200 dark:border-slate-700'
      }`}
      value={isPromissoryPayment ? 'N/A' : status}
      disabled={isPromissoryPayment}
      onChange={(e) => onStatusChange(e.target.value)}
      required
    >
      <option value="" disabled className={variant === 'desktop' ? 'text-slate-400' : undefined}>
        {variant === 'mobile' ? 'Selecionar status...' : 'Status...'}
      </option>
      {isPromissoryPayment && <option value="N/A">N/A</option>}
      <option value="Pago">Pago</option>
      <option value="Pendente">
        Pendente - na {deliveryMethod === 'delivery' ? 'entrega' : 'retirada'}
      </option>
      <option value="Verificar">Verificar</option>
      {status && !['Pago', 'Pendente', 'Verificar'].includes(status) && (
        <option value={status}>{status}</option>
      )}
    </select>
    <i
      className={`bi bi-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none ${
        variant === 'desktop' ? 'text-[10px]' : ''
      }`}
    />
  </div>
);
