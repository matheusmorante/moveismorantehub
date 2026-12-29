import React, { useState } from 'react';
import { toast } from 'react-toastify';
import Order from '../../../../types/order.type';
import { formatDate } from '../../../../utils/shared/formatters';
import { getFulfillmentLabels } from '../../../../utils/orderStatusPresentation';
import { MarkFulfilledConfirmModal } from '@/components/shared/dialogs/MarkFulfilledConfirmModal';
import { hasSeparateFulfillments } from '../../../../../../../shared-utils/fulfillmentScheduleGuard';
import type { EffectiveScheduleResolution } from '../../../../../../../shared-utils/commercialScheduling';
import { getStatusIcon } from './cardViewHelpers';
import { formatOrderCode, getOrderIndex } from '../../../../utils/orderCode';

const COMPLETED_ORDER_STATUSES = new Set([
  'fulfilled',
  'atendido',
  'delivered',
  'entregue',
  'retirado',
  'completed',
  'concluido',
  'concluído',
]);
const COMPLETED_DELIVERY_STATUSES = new Set(['completed', 'delivered', 'entregue', 'retirado']);
const TRANSIT_DELIVERY_STATUSES = new Set([
  'in_progress',
  'in_transit',
  'in-transit',
  'out_for_delivery',
  'out-for-delivery',
  'em_transito',
  'em_rota',
  'em rota',
  'em_entrega',
  'em entrega',
]);
const KNOWN_DELIVERY_STATUSES = new Set([
  ...COMPLETED_DELIVERY_STATUSES,
  ...TRANSIT_DELIVERY_STATUSES,
  'in_service',
  'arrived',
  'preparing',
  'unattended',
]);

interface CardTimeStatusBarProps {
  order: Order;
  displayTime: string;
  scheduleDate?: string;
  cls: any;
  currentStatus: any;
  scheduleRes: EffectiveScheduleResolution;
  isReadOnly?: boolean;
  onMarkFulfilled?: (order: Order) => void;
}

export const CardTimeStatusBar: React.FC<CardTimeStatusBarProps> = ({
  order,
  displayTime,
  cls,
  currentStatus,
  scheduleRes,
  isReadOnly = false,
  onMarkFulfilled,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const scheduling = order.shipping?.scheduling;
  const isUsingAlternative = scheduleRes.isUsingAlternative;
  const activeOption = scheduleRes.effective;
  const scheduleAppointment = (order as any).scheduleAppointment;
  const orderCode = getOrderIndex(order) ? formatOrderCode(order) : null;
  const orderData = (order as any).order_data || {};
  const deliveryStatus = String(
    order.deliveryStatus ||
      (order as any).delivery_status ||
      orderData.deliveryStatus ||
      orderData.shipping?.deliveryStatus ||
      ''
  )
    .trim()
    .toLowerCase();
  const orderStatus = String(order.status || '').trim().toLowerCase();
  const isDraftOrder = order.orderType === 'sale' && orderStatus === 'draft';
  const deliveryFinishedAt =
    order.deliveryFinishedAt ||
    (order as any).delivery_finished_at ||
    orderData.deliveryFinishedAt;
  const isCompleted =
    COMPLETED_ORDER_STATUSES.has(orderStatus) ||
    COMPLETED_DELIVERY_STATUSES.has(deliveryStatus) ||
    Boolean(deliveryFinishedAt);
  const isPickup =
    /pickup|retirada/.test(
      String(
        order.shipping?.deliveryMethod ||
          (order as any).delivery_method ||
          orderData.shipping?.deliveryMethod ||
          ''
      ).toLowerCase()
    ) ||
    String((order as any).taskType || (order as any).task_type || orderData.taskType || '').toLowerCase() ===
      'pickup';
  const serviceStartedAt =
    (order as any).deliveryServiceStartedAt || orderData.deliveryServiceStartedAt;
  const arrivedAt = order.deliveryArrivedAt || orderData.deliveryArrivedAt;
  const startedAt = order.deliveryStartedAt || orderData.deliveryStartedAt;
  const preparationStartedAt =
    (order as any).deliveryPreparationStartedAt || orderData.deliveryPreparationStartedAt;
  const canUseTimestampFallback = !KNOWN_DELIVERY_STATUSES.has(deliveryStatus);
  const activeStage = (() => {
    if (isCompleted || isPickup) return null;
    if (deliveryStatus === 'in_service' || (canUseTimestampFallback && serviceStartedAt)) {
      return { label: 'EM ATENDIMENTO', icon: 'bi-tools', style: 'bg-blue-600 border-blue-500' };
    }
    if (deliveryStatus === 'arrived' || (canUseTimestampFallback && arrivedAt)) return null;
    if (deliveryStatus === 'preparing') {
      return { label: 'EM PREPARAÇÃO', icon: 'bi-box-seam-fill', style: 'bg-amber-600 border-amber-500' };
    }
    if (
      TRANSIT_DELIVERY_STATUSES.has(deliveryStatus) ||
      (canUseTimestampFallback && startedAt)
    ) {
      return { label: 'DESLOCAMENTO', icon: 'bi-truck', style: 'bg-orange-500 border-orange-400' };
    }
    if (deliveryStatus === 'unattended') return null;
    if (canUseTimestampFallback && preparationStartedAt) {
      return { label: 'EM PREPARAÇÃO', icon: 'bi-box-seam-fill', style: 'bg-amber-600 border-amber-500' };
    }
    return null;
  })();

  const isScheduledOrder = orderStatus === 'scheduled' || orderStatus === 'completed';
  const isImmediatePickupSingle =
    isPickup &&
    Boolean(scheduling?.immediatePickup) &&
    (!Array.isArray(scheduling?.appointments) || scheduling.appointments.length <= 1);
  const canMarkFulfilled =
    !isReadOnly &&
    !isDraftOrder &&
    !activeStage &&
    !isCompleted &&
    isScheduledOrder &&
    !isImmediatePickupSingle &&
    Boolean(order.id) &&
    !['showroom', 'return'].includes(String(order.orderType || '').toLowerCase()) &&
    Boolean(onMarkFulfilled);
  const targetFulfillmentLabel = canMarkFulfilled
    ? getFulfillmentLabels(order, 'Atendido').status
    : '';
  const handleStatusClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (
      order.orderType === 'sale' &&
      hasSeparateFulfillments(order.shipping?.scheduling, order.items)
    ) {
      toast.warning(
        'Este pedido possui agendamentos por itens. A conclusão individual de cada agendamento ainda não está disponível.'
      );
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <div
      className={`px-3.5 py-2.5 border-b dark:border-slate-800 flex justify-between items-center transition-colors ${cls.headerBg}`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        {orderCode && (
          <span className="text-[10px] font-black tracking-wide text-slate-600 dark:text-slate-300">
            #{orderCode}
          </span>
        )}
        {scheduleAppointment?.total > 1 && (
          <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-1 text-[10px] font-black uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Operação {scheduleAppointment.index}/{scheduleAppointment.total}
          </span>
        )}
        <span className="font-black text-xs sm:text-sm tracking-tight flex items-center text-slate-800 dark:text-slate-200">
          <i className={`bi bi-clock-fill mr-1.5 ${cls.timeText}`} />
          {displayTime}
        </span>
        {isUsingAlternative && activeOption && (
          <span className="text-[9px] font-black text-amber-800 dark:text-amber-200 uppercase px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/40 rounded-md border border-amber-300 dark:border-amber-700">
            {activeOption.formattedDate}
          </span>
        )}
        {!isUsingAlternative && scheduleRes.alternatives.length > 0 && (
          <span
            className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700"
            title={scheduleRes.alternativesSummaryText}
          >
            +{scheduleRes.alternatives.length} alt.
          </span>
        )}
        {scheduling?.dateType === 'range' && scheduling?.endDate && !isUsingAlternative && (
          <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 uppercase px-1.5 py-0.5 bg-blue-50 dark:bg-blue-900/20 rounded-md border border-blue-100 dark:border-blue-900/30">
            Até {formatDate(scheduling.endDate)}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!isDraftOrder && activeStage ? (
          <div
            className={`relative overflow-hidden flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-white ${activeStage.style}`}
            role="status"
            title={activeStage.label}
            aria-label={`Etapa atual: ${activeStage.label}`}
          >
            <span aria-hidden="true" className="order-fiscal-badge-shimmer-container">
              <span className="order-fiscal-badge-shimmer-beam" />
            </span>
            <span className="relative z-10 flex items-center gap-1.5">
              <i className={`bi ${activeStage.icon} text-[9px]`} />
              <span className="text-[9px] font-black uppercase tracking-wider">
                {activeStage.label}
              </span>
            </span>
          </div>
        ) : isCompleted || isDraftOrder || !currentStatus ? null : canMarkFulfilled ? (
          <button
            type="button"
            onClick={handleStatusClick}
            onKeyDown={(event) => event.stopPropagation()}
            title={`Clique para alterar para ${targetFulfillmentLabel}`}
            aria-label={`Status: ${currentStatus.label}. Clique para alterar para ${targetFulfillmentLabel}`}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-amber-600 dark:hover:bg-amber-900/40 dark:hover:text-amber-200"
          >
            <i className={`bi ${getStatusIcon(order.status || 'draft')} text-${currentStatus.color}-500 text-[9px]`} />
            <span className="text-[9px] font-black uppercase tracking-wider">
              {currentStatus.label}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700">
            <i className={`bi ${getStatusIcon(order.status || 'draft')} text-${currentStatus.color}-500 text-[9px]`} />
            <span className="text-[9px] font-black uppercase tracking-wider">
              {currentStatus.label}
            </span>
          </div>
        )}
      </div>
      {confirmOpen && (
        <MarkFulfilledConfirmModal
          isOpen={confirmOpen}
          order={order}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => onMarkFulfilled?.(order)}
        />
      )}
    </div>
  );
};
