import React, { useState } from 'react';
import { Check } from 'lucide-react';
import Order from '../../../../types/order.type';
import InventoryMovementBadge from './InventoryMovementBadge';
import { binaryOrderBadgeClass } from '../utils/orderBadgeStyles';
import { isPartialSaleStockMovement } from '@/pages/utils/sales/saleInventoryRules';
import ReturnIcon from '@/components/shared/ReturnIcon';
import PickupIcon from '@/components/shared/PickupIcon';

interface OrderOperationalBadgesProps {
  order: Order;
  showTrash?: boolean;
  showMethodBadge?: boolean;
  showStatusBadge?: boolean;
  isPaidTraffic: boolean;
  statusConfig: Record<string, { label: string; bg: string; text: string; dot: string }>;
  onStatusUpdate: (id: string, newStatus: Order['status']) => void;
  onStockCheckUpdate?: (id: string, value: boolean) => void;
  onAction?: (actionKey: string, order: Order) => void;
}

export const OrderOperationalBadges = ({
  order,
  showTrash,
  showMethodBadge = true,
  showStatusBadge = true,
  isPaidTraffic,
  statusConfig,
  onStatusUpdate,
  onStockCheckUpdate,
  onAction,
}: OrderOperationalBadgesProps) => {
  const [showPicker, setShowPicker] = useState(false);
  const isCancelled = order.status === 'cancelled';
  const isAssis = order.orderType === 'assistance';
  const isRet = order.orderType === 'return';
  const isPick = !isAssis && order.shipping?.deliveryMethod === 'pickup';
  const hasLinkedReturn = !isRet && Boolean(order.returnOrderId);
  const isPendingScheduling =
    Boolean(order.shipping?.scheduling?.pendingScheduling) &&
    order.status !== 'cancelled' &&
    order.status !== 'fulfilled';

  const tIcon = isRet ? 'bi-arrow-return-left' : isPick ? 'bi-shop' : 'bi-truck';
  const sIcons: Record<string, string> = {
    draft: 'bi-clock',
    scheduled: 'bi-calendar3',
    fulfilled: 'bi-check-circle-fill',
    quoted: 'bi-file-text',
    cancelled: 'bi-x-circle-fill',
  };
  const sIcon = sIcons[order.status || 'draft'] || 'bi-dot';

  const statusKey =
    (order.status as string) === 'completed' ? 'scheduled' : order.status || 'draft';
  const currentStatus = statusConfig[statusKey] ||
    statusConfig.draft || {
      label: 'Rascunho',
      bg: 'bg-slate-100',
      text: 'text-slate-500',
      dot: 'bg-slate-400',
    };
  const isStatusBadgeReadOnly =
    ['sale', 'showroom', 'return'].includes(order.orderType || 'sale') ||
    (order.orderType === 'budget' && order.status === 'quoted');

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 ${isCancelled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      {/* 1. Stock Check Badge — Selo de Etiquetado */}
      {!showTrash &&
        order.status !== 'draft' &&
        order.orderType !== 'assistance' &&
        order.orderType !== 'return' && (
          <div
            className="flex items-center"
            onClick={isCancelled ? undefined : (e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onStockCheckUpdate?.(order.id!, !order.isStockChecked)}
              className={`relative flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer select-none transition-all hover:scale-105 shadow-2xs ${binaryOrderBadgeClass(Boolean(order.isStockChecked))}`}
              title={
                order.isStockChecked
                  ? 'Etiquetado (Clique para desmarcar)'
                  : 'Não Etiquetado (Clique para marcar)'
              }
            >
              <i className="bi bi-tag-fill text-[14px] leading-none text-white" />
              {order.isStockChecked && (
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-800 text-white shadow-2xs ring-1 ring-white dark:ring-slate-900 pointer-events-none">
                  <i className="bi bi-check text-[8px] font-black leading-none" />
                </span>
              )}
            </button>
          </div>
      )}

      {/* 3. Tráfego Pago Badge */}
      {isPaidTraffic && order.orderType !== 'return' && (
        <div
          className="flex items-center justify-center h-6 w-6 rounded-md bg-orange-500 text-white border border-orange-600 shadow-2xs"
          title="Gerado por Tráfego Pago"
        >
          <i className="bi bi-megaphone-fill text-[14px] leading-none text-white" />
        </div>
      )}

      {/* 4. Status Badge / Picker */}
      {showStatusBadge && (order.status === 'draft' ? (
        <span
          className="inline-flex h-6 items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 text-[9px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          title={currentStatus.label}
          aria-label={currentStatus.label}
        >
          <i className={`bi ${sIcon} text-[11px] leading-none`} aria-hidden="true" />
          {currentStatus.label}
        </span>
      ) : (
      <div
        className="relative"
        onClick={isCancelled ? undefined : (e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isStatusBadgeReadOnly) setShowPicker(!showPicker);
          }}
          className={`relative flex items-center justify-center h-6 w-6 rounded-md ${
            order.status === 'cancelled'
              ? 'bg-red-600 border border-red-700'
              : order.status === 'draft'
                ? 'bg-slate-400 dark:bg-slate-600 border border-slate-500 dark:border-slate-600'
                : currentStatus.bg.replace('/10', '').replace('/20', '').replace('-50', '-500')
          } text-white transition-all shadow-2xs border border-black/10 ${isStatusBadgeReadOnly ? 'cursor-default' : 'hover:brightness-110 active:scale-95'}`}
          title={`Status: ${currentStatus.label}${isPendingScheduling ? ' (Agendamento pendente)' : ''} | Tipo: ${isRet ? 'Devolução' : isAssis ? 'Assistência' : isPick ? 'Retirada' : 'Entrega'}`}
        >
          <i className={`bi ${sIcon} text-white text-[14px] leading-none`} />
          {isPendingScheduling && (
            <span
              className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full bg-orange-500 text-white shadow-2xs border border-white dark:border-slate-900 pointer-events-none"
              title="Agendamento pendente"
              aria-label="Agendamento pendente"
            >
              <i className="bi bi-clock text-[8px] leading-none text-white" aria-hidden="true" />
            </span>
          )}
        </button>

        {!isStatusBadgeReadOnly && showPicker && (
          <>
            <div
              className="fixed inset-0 z-10"
              onClick={(e) => {
                e.stopPropagation();
                setShowPicker(false);
              }}
            />
            <div className="absolute top-full mt-1 left-0 w-40 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl shadow-2xl p-1.5 flex flex-col gap-1 z-[250] animate-slide-up">
              {Object.keys(statusConfig).map((k) => {
                const s = statusConfig[k];
                return (
                  <button
                    key={k}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStatusUpdate(order.id!, k);
                      setShowPicker(false);
                    }}
                    className={`flex items-center gap-2.5 p-2 rounded-lg transition-all hover:bg-slate-50 dark:hover:bg-slate-950 group/item ${order.status === k ? 'bg-blue-50/50 dark:bg-blue-900/20' : ''}`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                    <span
                      className={`text-[9px] font-black uppercase tracking-widest ${order.status === k ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'}`}
                    >
                      {s.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
      ))}

      {/* 5. Método de Entrega / Retirada / Devolução Vinculada */}
      {hasLinkedReturn ? (
        <div className="flex h-6 w-6 items-center justify-center rounded-md border border-orange-600 bg-orange-500 text-white shadow-2xs" title="Devolução vinculada">
          <ReturnIcon white className="h-5 w-5" />
        </div>
      ) : showMethodBadge && isAssis ? (
        <div
          className="flex h-6 w-6 items-center justify-center rounded-md border border-amber-700 bg-amber-600 text-white shadow-2xs"
          title="Assistência"
        >
          <i className="bi bi-tools text-[14px] leading-none text-white" />
        </div>
      ) : showMethodBadge && !isRet ? (
        <div
          className={`flex items-center justify-center h-6 w-6 rounded-md border shadow-2xs ${
            isPick
              ? 'bg-purple-600 text-white border-purple-700'
              : 'bg-emerald-600 text-white border-emerald-700'
          }`}
          title={isPick ? 'Retirada' : 'Entrega'}
        >
          {isPick ? (
            <PickupIcon white className="h-5 w-5" />
          ) : (
            <i className={`bi ${tIcon} text-[14px] leading-none text-white`} />
          )}
        </div>
      ) : null}

      {/* 6. Stock Processed Indicator */}
      {(order.orderType === 'sale' ||
        order.orderType === 'showroom' ||
        order.orderType === 'return') &&
        order.status !== 'draft' && (
          <InventoryMovementBadge
            orderType={order.orderType}
            order={order}
            hasMovement={
              order.orderType === 'return'
                ? Boolean(order.returnStockProcessed)
                : Boolean(order.stockProcessed)
            }
            isReversed={
              order.orderType === 'return'
                ? Boolean(order.returnStockReversed)
                : Boolean(order.stockReversed)
            }
            isPartial={isPartialSaleStockMovement(order, order.movedProductIds)}
          />
      )}

      {/* 7. Enviar pedido de avaliação (Google Maps) */}
      {!showTrash &&
        !isCancelled &&
        order.status !== 'draft' &&
        (order.orderType || 'sale') === 'sale' &&
        onAction && (() => {
          const reviewSent = Boolean(
            order.reviewRequested || order.isButtonsClicked?.sendCustomerReviews
          );
          const title = reviewSent
            ? 'Pedido de avaliação já enviado (Clique para reenviar)'
            : 'Enviar pedido de avaliação da loja no Google Maps';
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAction('sendCustomerReviews', order);
              }}
              onKeyDown={(e) => e.stopPropagation()}
              className="relative flex h-6 w-6 shrink-0 cursor-pointer select-none items-center justify-center rounded-md border border-yellow-500 bg-yellow-400 text-black shadow-2xs transition-all hover:scale-105 hover:bg-yellow-300 active:scale-95 focus:outline-none focus:ring-2 focus:ring-yellow-500"
              title={title}
              aria-label={title}
            >
              <i className="bi bi-star-fill text-[13px] leading-none text-black" aria-hidden="true" />
              {reviewSent && (
                <span
                  data-testid="review-sent-check"
                  className="pointer-events-none absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-800 text-white shadow-2xs ring-1 ring-white dark:ring-slate-900"
                >
                  <Check className="h-2 w-2 stroke-[3]" aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })()}

    </div>
  );
};
