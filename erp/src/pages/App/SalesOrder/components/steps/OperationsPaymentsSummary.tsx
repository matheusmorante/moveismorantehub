import React from 'react';
import SectionCard from '@/components/display/SectionCard';
import CurrencyDisplay from '@/components/display/CurrencyDisplay';
import type Shipping from '@/pages/types/Shipping.type';
import type { Payment, PaymentsSummary } from '@/pages/types/payments.type';
import { calcPaymentTotalValue, calcPaymentsTotalValue } from '@/pages/utils/sales/calculations';
import type { ValidationErrors } from '@/pages/utils/sales/validations';

type Appointment = NonNullable<Shipping['scheduling']['appointments']>[number];

interface OperationsPaymentsSummaryProps {
  appointments: Appointment[];
  payments: Payment[];
  summary: PaymentsSummary;
  errors: ValidationErrors;
  onEditOperations: () => void;
}

export const OperationsPaymentsSummary: React.FC<OperationsPaymentsSummaryProps> = ({
  appointments,
  payments,
  summary,
  errors,
  onEditOperations,
}) => {
  const difference = Number((summary.totalOrderValue - calcPaymentsTotalValue(payments)).toFixed(2));
  const hasExcess = difference < -0.01;
  const balanceValue = Math.abs(difference) < 0.01 ? 0 : Math.abs(difference);
  const operationLabel = (appointment: Appointment, index: number) => {
    const method = appointment.deliveryMethod;
    const methodLabel = method === 'pickup' ? 'Retirada' : method === 'delivery' ? 'Entrega' : 'Operação';
    return `Operação ${index + 1} · ${methodLabel}`;
  };

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <SectionCard
        icon="bi bi-credit-card-2-front"
        iconBg="bg-indigo-600 shadow-indigo-100 dark:shadow-indigo-900/20"
        title="Pagamentos por operação"
        action={
          <button
            type="button"
            onClick={onEditOperations}
            className="rounded-xl border border-indigo-200 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-indigo-700 transition-colors hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/30"
          >
            Editar operações
          </button>
        }
      >
        {errors.payments_summary && (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {errors.payments_summary}
          </p>
        )}

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Total do pedido</p>
            <p className="mt-1 text-lg font-black text-slate-900 dark:text-white"><CurrencyDisplay value={summary.totalOrderValue} /></p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Pagamentos informados</p>
            <p className="mt-1 text-lg font-black text-slate-900 dark:text-white"><CurrencyDisplay value={calcPaymentsTotalValue(payments)} /></p>
          </div>
          <div className={`rounded-2xl border p-4 ${hasExcess ? 'border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/30' : 'border-orange-200 bg-orange-50 dark:border-orange-900/50 dark:bg-orange-950/30'}`}>
            <p className={`text-[10px] font-black uppercase tracking-widest ${hasExcess ? 'text-red-700 dark:text-red-300' : 'text-orange-700 dark:text-orange-300'}`}>
              {hasExcess ? 'Excesso informado' : 'Restante a informar'}
            </p>
            <p className={`mt-1 text-lg font-black ${hasExcess ? 'text-red-700 dark:text-red-300' : 'text-orange-700 dark:text-orange-300'}`}><CurrencyDisplay value={balanceValue} /></p>
          </div>
        </div>

        {appointments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Adicione uma operação na etapa Logística para informar os pagamentos da venda.
          </p>
        ) : (
          <div className="space-y-3">
            {appointments.map((appointment, index) => {
              const operationPayments = appointment.payments || [];
              const operationTotal = calcPaymentsTotalValue(operationPayments);
              return (
                <section key={appointment.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      {operationLabel(appointment, index)}
                    </h3>
                    <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300"><CurrencyDisplay value={operationTotal} /></span>
                  </div>
                  {operationPayments.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Nenhum pagamento informado nesta operação.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {operationPayments.map((payment, paymentIndex) => (
                        <li key={`${appointment.id}-${paymentIndex}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {payment.method?.trim() || 'Forma não selecionada'}
                            <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
                              {payment.status?.trim() || 'Status não informado'}
                            </span>
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-200"><CurrencyDisplay value={calcPaymentTotalValue(payment)} /></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}

        <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
          O restante é calculado pelo total do pedido menos os pagamentos informados em todas as operações.
        </p>
      </SectionCard>
    </div>
  );
};
