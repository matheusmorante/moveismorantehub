import React, { useEffect, useRef, useState } from 'react';
import type Order from '@/pages/types/order.type';
import type { IsButtonsClicked, OrderAction } from '@/pages/types/order.type';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { formatOrderCode } from '@/pages/utils/orderCode';
import { updateOrder } from '@/pages/utils/orderHistoryService';
import {
  createOrderForOperation,
  getOperationAddressLabel,
  getOrderOperations,
  operationActionStateKey,
} from '../../../OrderActions/operationActionScope';
import {
  SCHEDULE_EDIT_ALERT_LOCK_SECONDS,
  type ChangedOperationEntry,
} from '../utils/scheduleEditChanges';

interface ScheduleEditAlertModalProps {
  readonly order: Order;
  readonly changes: ChangedOperationEntry[];
  readonly onOrderMetadataChange?: (nextOrder: Order) => void;
  readonly onClose: () => void;
}

const REASON_BADGE_MAP: Record<ChangedOperationEntry['reason'], { label: string; className: string }> = {
  updated: {
    label: 'Alterada',
    className: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700',
  },
  added: {
    label: 'Nova',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700',
  },
  removed: {
    label: 'Removida',
    className: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-900/40 dark:text-rose-200 dark:border-rose-700',
  },
};

export const ScheduleEditAlertModal: React.FC<ScheduleEditAlertModalProps> = ({
  order,
  changes,
  onOrderMetadataChange,
  onClose,
}) => {
  useBodyScrollLock(true);
  const [secondsLeft, setSecondsLeft] = useState(SCHEDULE_EDIT_ALERT_LOCK_SECONDS);
  const [clickedActions, setClickedActions] = useState<Record<string, boolean | undefined>>(
    () => ({ ...(order.isButtonsClicked || {}) }),
  );
  const clickedActionsRef = useRef<Record<string, boolean | undefined>>({
    ...(order.isButtonsClicked || {}),
  });
  const staleActionsRef = useRef<Record<string, boolean | undefined>>({
    ...(order.isButtonsStale || {}),
  });
  const isCloseLocked = secondsLeft > 0;
  const totalOperations = Math.max(1, getOrderOperations(order).length);
  const orderCode = formatOrderCode(order);

  useEffect(() => {
    setSecondsLeft(SCHEDULE_EDIT_ALERT_LOCK_SECONDS);
    const intervalId = window.setInterval(() => {
      setSecondsLeft((current) => {
        if (current <= 1) {
          window.clearInterval(intervalId);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [order.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!isCloseLocked) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isCloseLocked, onClose]);

  const markActionCompleted = async (key: string) => {
    const nextClicked = {
      ...clickedActionsRef.current,
      [key]: true,
    } as IsButtonsClicked;
    const nextStale = { ...staleActionsRef.current };
    delete nextStale[key];

    clickedActionsRef.current = nextClicked;
    staleActionsRef.current = nextStale;
    setClickedActions(nextClicked);
    onOrderMetadataChange?.({
      ...order,
      isButtonsClicked: nextClicked,
      isButtonsStale: nextStale,
    });

    if (!order.id) return;
    try {
      await updateOrder(
        order.id,
        {
          isButtonsClicked: nextClicked,
          isButtonsStale: nextStale,
        },
        undefined,
        undefined,
        { metadataOnly: true },
      );
    } catch (error) {
      console.error('Erro ao registrar ação após edição do agendamento:', error);
    }
  };

  const executeAction = async (
    key: string,
    action: OrderAction,
    actionOrder: Order = order,
  ) => {
    try {
      const module = await import('../../../OrderActions/orderActionsConfig');
      const result = module.actionsMap[action]?.(actionOrder);
      if (action === 'PRINT_SHIPPING_ORDER') await result;
      await markActionCompleted(key);
    } catch (error) {
      console.error('Erro ao executar ação de atualização do agendamento:', error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000005] flex items-center justify-center p-4 overscroll-contain overflow-y-auto"
      role="presentation"
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-900/70 backdrop-blur-md"
        onClick={() => {
          if (!isCloseLocked) onClose();
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-edit-alert-title"
        className="relative z-10 flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-3xl border border-amber-300 bg-white shadow-2xl dark:border-amber-700/70 dark:bg-slate-900"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-400 px-6 py-4 text-[#3b1900] dark:border-amber-500/40 dark:bg-amber-950/70 dark:text-amber-100">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3b1900]/10 text-[#3b1900] dark:bg-amber-400/20 dark:text-amber-200">
              <i className="bi bi-exclamation-triangle-fill text-xl" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="schedule-edit-alert-title" className="truncate text-base font-black">
                Agendamento alterado — atualize a operação
              </h3>
              <p className="text-xs font-bold opacity-90">
                Venda #{orderCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCloseLocked}
            onClick={onClose}
            aria-label={isCloseLocked ? `Aguarde ${secondsLeft} segundos para fechar` : 'Fechar aviso'}
            title={isCloseLocked ? `Aguarde ${secondsLeft}s` : 'Fechar'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3b1900]/10 text-[#3b1900] transition-colors hover:bg-[#3b1900]/20 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-400/15 dark:text-amber-100 dark:hover:bg-amber-400/25"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-500/60 bg-amber-400 px-4 py-3 text-sm font-semibold text-[#3b1900] dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-100"
          >
            <i className="bi bi-megaphone-fill mt-0.5 text-lg shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <strong>Aviso: avise os entregadores se possível (presencialmente, por ligação ou marcando eles no grupo de entregas)!</strong>
              <span className="text-xs font-medium opacity-95">
                Esta venda já estava registrada ou editada há pelo menos 15 minutos. Envie as novas informações da operação e imprima o papel atualizado abaixo.
              </span>
            </div>
          </div>

          <section aria-label="Enviar novas informações" className="flex flex-col gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Enviar novas informações da operação
            </h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void executeAction('sendShippingOrder', 'SEND_SHIPPING_ORDER')}
                className={`relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all hover:shadow-md ${
                  clickedActions.sendShippingOrder
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                    : 'border-orange-200 bg-orange-50/80 hover:bg-orange-100/80 dark:border-orange-800/50 dark:bg-orange-950/20'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-xl text-orange-600 dark:bg-orange-900/50 dark:text-orange-300">
                  <i className="bi bi-truck" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                    Enviar para a equipe
                  </span>
                  <span className="block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Atualizar entregadores no WhatsApp
                  </span>
                </div>
                {clickedActions.sendShippingOrder && (
                  <i className="bi bi-check-circle-fill text-lg text-emerald-600" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void executeAction('sendCustomerOrder', 'SEND_CUSTOMER_ORDER')}
                className={`relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all hover:shadow-md ${
                  clickedActions.sendCustomerOrder
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                    : 'border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100/80 dark:border-emerald-800/50 dark:bg-emerald-950/20'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-xl text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
                  <i className="bi bi-whatsapp" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                    Enviar para o cliente
                  </span>
                  <span className="block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Confirmar novo horário no WhatsApp
                  </span>
                </div>
                {clickedActions.sendCustomerOrder && (
                  <i className="bi bi-check-circle-fill text-lg text-emerald-600" aria-hidden="true" />
                )}
              </button>
            </div>
          </section>

          <section aria-label="Operações afetadas" className="flex flex-col gap-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {changes.length > 1
                ? `Operações editadas (${changes.length}) — imprima cada papel`
                : 'Operação editada — imprima o papel atualizado'}
            </h4>

            <div className="flex flex-col gap-3">
              {changes.map((change) => {
                const { entry, reason, summary, currentScheduleLabel, previousScheduleLabel, modality } = change;
                const badge = REASON_BADGE_MAP[reason];
                const operationNumber = entry.index + 1;
                const isRemoved = reason === 'removed';
                const operationOrder = isRemoved
                  ? null
                  : createOrderForOperation(order, entry, totalOperations);
                const printKey = operationActionStateKey(entry.id, 'printShippingOrder');
                const isPrinted = Boolean(clickedActions[printKey]);
                const addressLabel = operationOrder ? getOperationAddressLabel(operationOrder) : null;

                return (
                  <article
                    key={`${reason}-${entry.id}`}
                    data-testid={`schedule-edit-topic-${entry.id}`}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="text-sm font-black text-slate-800 dark:text-slate-100">
                          Operação {operationNumber} — {modality}
                        </h5>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {summary}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-300">
                      {previousScheduleLabel && (
                        <p>
                          <span className="font-semibold text-slate-500 dark:text-slate-400">Antes: </span>
                          <span className="line-through opacity-80">{previousScheduleLabel}</span>
                        </p>
                      )}
                      <p>
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {isRemoved ? 'Programação removida: ' : 'Novo agendamento: '}
                        </span>
                        <strong className="font-bold text-slate-800 dark:text-slate-100">
                          {currentScheduleLabel}
                        </strong>
                      </p>
                      {addressLabel && (
                        <p>
                          <span className="font-semibold text-slate-500 dark:text-slate-400">Local: </span>
                          <span>{addressLabel}</span>
                        </p>
                      )}
                    </div>

                    {isRemoved ? (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/30 dark:text-rose-200">
                        Se o papel desta operação já foi impresso anteriormente, descarte a via antiga e avise os entregadores.
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (operationOrder) {
                            void executeAction(printKey, 'PRINT_SHIPPING_ORDER', operationOrder);
                          }
                        }}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-black uppercase tracking-wide transition-all ${
                          isPrinted
                            ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                        }`}
                      >
                        <i className={`bi ${isPrinted ? 'bi-check-lg' : 'bi-printer-fill'}`} aria-hidden="true" />
                        <span>
                          {isPrinted
                            ? `Papel da operação ${operationNumber} aberto`
                            : `Imprimir papel da operação ${operationNumber}`}
                        </span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-700 dark:bg-slate-800/60">
          <span
            aria-live="polite"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            {isCloseLocked
              ? `Aguarde ${secondsLeft}s para poder fechar este aviso.`
              : 'Você já pode fechar esta janela.'}
          </span>
          <button
            type="button"
            disabled={isCloseLocked}
            onClick={onClose}
            className="flex min-w-[140px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-all hover:bg-slate-900 disabled:cursor-not-allowed disabled:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600 dark:disabled:bg-slate-700/50"
          >
            <i className={`bi ${isCloseLocked ? 'bi-hourglass-split' : 'bi-check2'}`} aria-hidden="true" />
            <span>{isCloseLocked ? `Fechar (${secondsLeft}s)` : 'Fechar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
