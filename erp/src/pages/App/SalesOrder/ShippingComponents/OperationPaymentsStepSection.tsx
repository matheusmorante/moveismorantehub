import React, { useCallback, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import SectionCard from '@/components/display/SectionCard';
import type { ItemsSummary } from '@/pages/types/items.type';
import type { Payment, PaymentsSummary } from '@/pages/types/payments.type';
import type { ValidationErrors } from '@/pages/utils/sales/validations';
import { calcPaymentsSummary } from '@/pages/utils/sales/calculations';
import type { OperationPaymentsFormValues } from '../../../../../../shared-utils/orders/operationPaymentsFormSchema';
import { operationPaymentsFormSchema } from '../../../../../../shared-utils/orders/operationPaymentsFormSchema';
import PaymentsTable from '../PaymentsTable/Index';

interface OperationPaymentsStepSectionProps {
  operationNumber: number;
  payments: Payment[];
  otherOperationPayments: Payment[];
  itemsSummary: ItemsSummary;
  shippingValue: number;
  errors: ValidationErrors;
  deliveryMethod: 'delivery' | 'pickup';
  onChangePayments: (payments: Payment[]) => void;
}

export const OperationPaymentsStepSection: React.FC<OperationPaymentsStepSectionProps> = ({
  operationNumber,
  payments,
  otherOperationPayments,
  itemsSummary,
  shippingValue,
  errors,
  deliveryMethod,
  onChangePayments,
}) => {
  const form = useForm<OperationPaymentsFormValues>({
    defaultValues: { payments },
    resolver: zodResolver(operationPaymentsFormSchema),
    mode: 'onChange',
  });
  const currentPayments = useWatch({ control: form.control, name: 'payments' }) || [];
  const summary: PaymentsSummary = calcPaymentsSummary(
    [...otherOperationPayments, ...currentPayments] as Payment[],
    itemsSummary,
    shippingValue,
  );

  const submitVersion = useRef(0);
  const submitPayments = useCallback(() => {
    const version = ++submitVersion.current;
    const submit = form.handleSubmit((values) => {
      if (version === submitVersion.current) onChangePayments(values.payments as Payment[]);
    });
    void submit();
  }, [form, onChangePayments]);
  const setPayments = useCallback<React.Dispatch<React.SetStateAction<Payment[]>>>((update) => {
    const current = form.getValues('payments') as Payment[];
    const next = typeof update === 'function' ? update(current) : update;
    form.setValue('payments', next as OperationPaymentsFormValues['payments'], {
      shouldDirty: true,
      shouldValidate: true,
    });
    submitPayments();
  }, [form, submitPayments]);

  return (
    <form
      aria-label={`Pagamentos da operação ${operationNumber}`}
      onSubmit={(event) => {
        event.preventDefault();
        submitPayments();
      }}
      className="max-w-5xl mx-auto animate-fade-in"
    >
      <SectionCard
        icon="bi bi-credit-card-2-front"
        iconBg="bg-indigo-600 shadow-indigo-100 dark:shadow-indigo-900/20"
        title={`Pagamentos da operação ${operationNumber}`}
        action={
          <button
            type="button"
            onClick={() => setPayments((current) => [
              ...current,
              { method: '', amount: 0, fee: 0, feeType: 'fixed', status: '' },
            ])}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-white transition-all hover:bg-indigo-700 active:scale-95"
          >
            <i className="bi bi-plus-lg" />
            <span className="hidden sm:inline">Adicionar pagamento</span>
          </button>
        }
      >
        <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
          <PaymentsTable
            payments={currentPayments as Payment[]}
            setPayments={setPayments}
            summary={summary}
            errors={errors}
            deliveryMethod={deliveryMethod}
            excludedPayments={otherOperationPayments}
          />
        </div>
        {form.formState.isSubmitted && !form.formState.isValid && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:bg-red-950/30 dark:text-red-300">
            Revise os valores dos pagamentos desta operação.
          </p>
        )}
        <button type="submit" className="sr-only">
          Salvar pagamentos desta operação
        </button>
      </SectionCard>
    </form>
  );
};
