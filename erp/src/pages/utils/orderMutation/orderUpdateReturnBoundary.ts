import Order from '../../types/order.type';
import type { OrderUpdateOptions } from './orderMutationTypes';
import {
  getReturnCancellationFormValues,
  getReturnFulfillmentFormValues,
  ReturnCancellationUnconfirmedError,
  returnCancellationFormSchema,
  returnCancellationReceiptSchema,
  ReturnFulfillmentUnconfirmedError,
  returnFulfillmentFormSchema,
  returnFulfillmentReceiptSchema,
  type ReturnCancellationReceipt,
  type ReturnFulfillmentReceipt,
} from '../../../../../shared-utils/returnFormSchemas';

export type OrderSnapshotRecord = Record<string, unknown>;

export interface ReturnConfirmationBoundary {
  isActive: boolean;
  isCancellation: boolean;
  isCurrent?: () => boolean;
  assertCurrent: (committed?: boolean) => void;
  createUnconfirmedError: () => ReturnCancellationUnconfirmedError | ReturnFulfillmentUnconfirmedError;
  validateInitialContext: () => void;
  validateStatusSnapshot: ((snapshot: OrderSnapshotRecord) => void) | undefined;
  parseReceipt: (transaction: unknown) => ReturnFulfillmentReceipt | ReturnCancellationReceipt;
}

/** Isola as asserções Zod e o ciclo de confirmação/cancelamento de devoluções comerciais. */
export const createReturnConfirmationBoundary = (
  options: OrderUpdateOptions,
  id: string,
  currentOrder: Order | undefined,
  expectedUpdatedAt: string | undefined,
  orderToUpdate: Partial<Order>
): ReturnConfirmationBoundary => {
  const isCancellation = Boolean(options.returnCancellation);
  const confirmation = options.returnFulfillment ?? options.returnCancellation;
  const isActive = Boolean(confirmation);

  const createUnconfirmedError = () =>
    isCancellation ? new ReturnCancellationUnconfirmedError() : new ReturnFulfillmentUnconfirmedError();

  const assertCurrent = (committed = false) => {
    if (confirmation && !confirmation.isCurrent()) {
      throw Object.assign(
        new Error('O contexto da confirmação mudou. Atualize o histórico da devolução comercial.'),
        { requiresRefresh: committed }
      );
    }
  };

  const validateInitialContext = () => {
    if (!confirmation) return;
    const source = isCancellation
      ? returnCancellationFormSchema.parse(getReturnCancellationFormValues(currentOrder ?? {}, true))
      : returnFulfillmentFormSchema.parse(getReturnFulfillmentFormValues(currentOrder ?? {}, true));
    if (
      id !== source.orderId ||
      expectedUpdatedAt !== source.expectedUpdatedAt ||
      options.metadataOnly ||
      (options.returnCancellation && options.returnFulfillment) ||
      orderToUpdate.status !== (isCancellation ? 'cancelled' : 'fulfilled') ||
      Object.keys(orderToUpdate).some((key) => key !== 'status')
    ) {
      throw new Error('A devolução comercial mudou. Reabra a confirmação.');
    }
  };

  const validateStatusSnapshot = confirmation
    ? (snapshot: OrderSnapshotRecord) => {
        const original = { ...currentOrder, ...snapshot, updatedAt: currentOrder?.updatedAt };
        const parsed = isCancellation
          ? returnCancellationFormSchema.safeParse(getReturnCancellationFormValues(original, true))
          : returnFulfillmentFormSchema.safeParse(getReturnFulfillmentFormValues(original, true));
        if (!parsed.success) {
          throw new Error(
            parsed.error.issues[0]?.message || 'Confira o registro original da devolução comercial.'
          );
        }
        if (
          parsed.data.orderId !== id ||
          parsed.data.returnMethod !== (currentOrder?.returnMethod ?? 'store_collection')
        ) {
          throw new Error('A devolução comercial mudou. Reabra a confirmação.');
        }
      }
    : undefined;

  const parseReceipt = (
    transaction: unknown
  ): ReturnFulfillmentReceipt | ReturnCancellationReceipt => {
    const receipt = (
      isCancellation ? returnCancellationReceiptSchema : returnFulfillmentReceiptSchema
    ).safeParse(transaction);
    if (
      !receipt.success ||
      receipt.data.id !== id ||
      receipt.data.order_data.id !== id ||
      (receipt.data.order_data.returnMethod ?? 'store_collection') !==
        (currentOrder?.returnMethod ?? 'store_collection')
    ) {
      throw createUnconfirmedError();
    }
    return receipt.data;
  };

  return {
    isActive,
    isCancellation,
    isCurrent: confirmation?.isCurrent,
    assertCurrent,
    createUnconfirmedError,
    validateInitialContext,
    validateStatusSnapshot,
    parseReceipt,
  };
};
