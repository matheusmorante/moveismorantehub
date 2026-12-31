import type Order from '@/pages/types/order.type';
import { getSaoPauloDayInfo } from '../../../../../../../../shared-utils/commercialOrderRules';
import { shouldAutoFulfillScheduledSaleOnEdit } from '@/pages/utils/orderHistoryService';
import { resolveFirstItemHandlingType } from '../../../orderItemHandling';

interface BuildUpdatedOrderParams {
  effectiveOrder: Order;
  formState: {
    items: any[];
    shipping: any;
    currentOrder: Order;
    schedulingSessionRef?: {
      current?: {
        dateMode?: string | null;
      } | null;
    };
  };
}

export function buildUpdatedOrder({
  effectiveOrder,
  formState,
}: BuildUpdatedOrderParams): Order {
  const firstHandling = resolveFirstItemHandlingType(formState.items);
  const currentShipping = formState.shipping || ({} as any);
  let resolvedScheduling = currentShipping.scheduling;
  const sessionDateMode = formState.schedulingSessionRef?.current?.dateMode;

  if (
    resolvedScheduling &&
    !resolvedScheduling.pendingScheduling &&
    !resolvedScheduling.notInformed &&
    !resolvedScheduling.immediatePickup &&
    (sessionDateMode === 'today' || sessionDateMode === 'tomorrow')
  ) {
    const dayInfo = getSaoPauloDayInfo(sessionDateMode === 'today' ? 0 : 1);
    resolvedScheduling = {
      ...resolvedScheduling,
      date: dayInfo.isoDate,
      endDate: '',
      dateType: 'fixed',
    };
  }

  const scheduleUnchanged =
    JSON.stringify(effectiveOrder.shipping?.scheduling ?? null) ===
    JSON.stringify(resolvedScheduling ?? null);

  const updatedOrder = {
    ...formState.currentOrder,
    id: effectiveOrder.id,
    items: formState.items,
    shipping: {
      ...currentShipping,
      scheduling: resolvedScheduling,
      orderType: firstHandling || currentShipping.orderType || '',
    },
    ...(effectiveOrder.autoFulfillExempt && scheduleUnchanged
      ? { autoFulfillExempt: true }
      : {}),
    isButtonsClicked:
      effectiveOrder.isButtonsClicked || formState.currentOrder.isButtonsClicked,
  } as Order;

  if (
    !(effectiveOrder.autoFulfillExempt && scheduleUnchanged) &&
    shouldAutoFulfillScheduledSaleOnEdit(effectiveOrder, updatedOrder)
  ) {
    updatedOrder.status = 'fulfilled';
  }

  return updatedOrder;
}
