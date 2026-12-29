import React from 'react';
import { createPortal } from 'react-dom';
import { CalendarX, Loader2, RefreshCw, X } from 'lucide-react';
import type Order from '@/pages/types/order.type';
import { DeliveryOrderCard } from '@/pages/App/DeliverySchedule/ScheduleCardView/components/DeliveryOrderCard';
import OrderDetailsModal from '@/pages/App/DeliverySchedule/OrderDetailsModal';
import { formatOperationsCountLabel } from '@/hooks/useScheduledDayOperations';

interface DayOperationsModalProps {
  isoDate: string;
  dayLabel: string;
  weekday: string;
  orders: Order[];
  isLoading: boolean;
  error: string;
  onRetry: () => void;
  onClose: () => void;
}

const fullDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  timeZone: 'UTC',
});

const capitalizeLabel = (value: string): string =>
  value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1);

/**
 * Exibe em modal a lista de cards das operações agendadas de um dia específico,
 * reutilizando o DeliveryOrderCard da Agenda sem o cabeçalho/tópico colapsável.
 */
export const DayOperationsModal: React.FC<DayOperationsModalProps> = ({
  isoDate,
  dayLabel,
  weekday,
  orders,
  isLoading,
  error,
  onRetry,
  onClose,
}) => {
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
  const titleId = `day-operations-modal-title-${isoDate}`;
  const formattedDayMonth = fullDateFormatter.format(new Date(`${isoDate}T12:00:00.000Z`));
  const headingPrefix =
    dayLabel === 'Hoje' || dayLabel === 'Amanhã' ? dayLabel : capitalizeLabel(weekday);
  const modalTitle = `${headingPrefix}, ${formattedDayMonth}`;
  const countLabel = formatOperationsCountLabel(orders.length);

  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selectedOrder) {
        event.stopPropagation();
        setSelectedOrder(null);
        return;
      }
      event.stopPropagation();
      onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder, onClose]);

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[1000010] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-testid={`day-operations-modal-${isoDate}`}
          className="flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:max-h-[min(86dvh,820px)]"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-base font-bold sm:text-lg">
                {modalTitle}
              </h2>
              {!isLoading && !error && (
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {countLabel}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="Fechar operações do dia"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {error && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/60 bg-amber-400 px-4 py-3 text-sm font-semibold text-[#3b1900] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#3b1900] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 dark:bg-amber-500 dark:text-[#3b1900]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            )}

            {isLoading && orders.length === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center justify-center gap-3 py-16 text-center"
              >
                <Loader2
                  className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Carregando operações do dia...
                </p>
              </div>
            ) : orders.length > 0 ? (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {orders.map((order, index) => (
                  <DeliveryOrderCard
                    key={(order as any)._taskKey || order.id || `order-${index}`}
                    order={order}
                    index={index}
                    scheduleDate={isoDate}
                    onOrderClick={(clickedOrder) => setSelectedOrder(clickedOrder)}
                    isReadOnly
                  />
                ))}
              </div>
            ) : !error ? (
              <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <CalendarX
                  className="h-10 w-10 text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Nenhuma operação agendada para este dia.
                </p>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {selectedOrder &&
        createPortal(
          <div className="relative z-[1000020]">
            <OrderDetailsModal
              order={selectedOrder}
              onClose={() => setSelectedOrder(null)}
              isReadOnly
            />
          </div>,
          document.body,
        )}
    </>,
    document.body,
  );
};
