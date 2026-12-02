import Order, { type AssistanceItem } from '../../../../types/order.type';
import type { Item } from '../../../../types/items.type';
import {
  restoreOrder,
  moveToTrash,
  permanentDeleteDraftOrder,
  permanentDeleteOrder,
  updateOrder,
} from '../../../../utils/orderHistoryService';
import { toast } from 'react-toastify';
import { getFulfillmentLabels } from '@/pages/utils/orderStatusPresentation';
import { processOrderCancellationFiscalEffects } from '@/pages/utils/nfe/nfeService';
import { canUndoFulfillment } from '@/pages/utils/orderStatusTransitionRules';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { requestConfirmation } from '@/components/shared/confirmationService';
import { loadCompleteOrder } from '@/pages/utils/orderDetailsLoader';
import { isOrderSummary } from '../../../../../../../shared-utils/orderSummaryQuery';

interface OrderHistoryOperationsParams {
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  selectedOrders: string[];
  setSelectedOrders: React.Dispatch<React.SetStateAction<string[]>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  refresh: () => Promise<void>;
}

export const createOrderHistoryOperations = ({
  orders,
  setOrders,
  selectedOrders,
  setSelectedOrders,
  setLoading,
  refresh,
}: OrderHistoryOperationsParams) => {
  const handleDelete = async (id: string, orderOverride?: Order) => {
    const order = orders.find((item) => item.id === id) || orderOverride;
    try {
      if (order?.orderType === 'assistance' && order.status !== 'draft') {
        await moveToTrash(id);
        toast.success('Assistência movida para a lixeira.');
        refresh();
        return;
      }
      if (order && order.status !== 'draft') {
        toast.warning('Somente pedidos em rascunho podem ser excluídos.');
        return;
      }
      await permanentDeleteDraftOrder(id);
      toast.success('Rascunho excluído da lista.');
      refresh();
    } catch (error) {
      toast.error(error instanceof Error
        ? error.message
        : 'Não foi possível descartar o rascunho. Tente novamente.');
    }
  };

  const handleRestore = async (id: string) => {
    await restoreOrder(id);
    toast.success('Pedido restaurado com sucesso!');
    refresh();
  };

  const handlePermanentDelete = async (id: string) => {
    if (await requestConfirmation({
      title: 'Excluir pedido permanentemente?',
      message: 'Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir pedido',
      type: 'danger',
    })) {
      await permanentDeleteOrder(id);
      toast.success('Pedido excluído permanentemente.');
      refresh();
    }
  };

  const handleBulkTrash = async () => {
    if (selectedOrders.length === 0) return;
    const selected = orders.filter((order) => selectedOrders.includes(order.id || ''));
    if (selected.some((order) => order.status !== 'draft')) {
      toast.warning('Somente pedidos em rascunho podem ser excluídos.');
      return;
    }
    setLoading(true);
    try {
      await Promise.all(selectedOrders.map((id) => permanentDeleteOrder(id)));
      toast.success(`${selectedOrders.length} rascunho(s) excluído(s) permanentemente.`);
      setSelectedOrders([]);
      refresh();
    } catch {
      toast.error('Erro ao mover alguns pedidos para a lixeira.');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedOrders.length === 0) return;
    setLoading(true);
    try {
      await Promise.all(selectedOrders.map((id) => restoreOrder(id)));
      toast.success(`${selectedOrders.length} pedido(s) restaurado(s) com sucesso!`);
      setSelectedOrders([]);
      refresh();
    } catch {
      toast.error('Erro ao restaurar alguns pedidos.');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkPermanentDelete = async () => {
    if (selectedOrders.length === 0) return;
    if (await requestConfirmation({
      title: 'Excluir pedidos permanentemente?',
      message: `Deseja excluir definitivamente ${selectedOrders.length} pedido(s)? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir pedidos',
      type: 'danger',
    })) {
      setLoading(true);
      try {
        await Promise.all(selectedOrders.map((id) => permanentDeleteOrder(id)));
        toast.success(`${selectedOrders.length} pedido(s) excluído(s) permanentemente.`);
        setSelectedOrders([]);
        refresh();
      } catch {
        toast.error('Erro ao excluir alguns pedidos.');
      } finally {
        setLoading(false);
      }
    }
  };

  const commitStatusUpdate = async (
    currentOrder: Order,
    newStatus: Order['status'],
    fiscalOptions: { productionConfirmed?: boolean; isCurrent?: () => boolean } = {}
  ) => {
    if (fiscalOptions.isCurrent?.() === false) return false;
    const id = currentOrder.id!;
    const isCancelled = newStatus === 'cancelled';
    const expectedStockProcessed = isCancelled ? false : currentOrder.stockProcessed;
    const expectedStockReversed = isCancelled ? true : currentOrder.stockReversed || false;
    const expectedReturnStockProcessed = isCancelled ? false : currentOrder.returnStockProcessed;
    const expectedReturnStockReversed = isCancelled
      ? true
      : currentOrder.returnStockReversed || false;

    const isUndoFulfillment = currentOrder.status === 'fulfilled' && newStatus === 'scheduled';
    if (isUndoFulfillment && !canUndoFulfillment(currentOrder)) {
      toast.warning(
        'Só é possível corrigir um atendimento marcado por engano quando não há confirmação de entrega, retirada ou saída.'
      );
      return false;
    }

    const payload: Partial<Order> = {
      status: newStatus,
      ...(isUndoFulfillment ? { autoFulfillExempt: true } : {}),
    };

    // A cancellation must remain open until its commercial/fiscal result is known.
    const applyStatus = () => setOrders((prev) =>
      prev.map((o) =>
        o.id === id
          ? {
              ...o,
              status: newStatus,
              stockProcessed: expectedStockProcessed,
              stockReversed: expectedStockReversed,
              returnStockProcessed: expectedReturnStockProcessed,
              returnStockReversed: expectedReturnStockReversed,
              ...(isUndoFulfillment
                ? {
                    autoFulfillExempt: true,
                    delivery_status: null,
                    deliveryStatus: null,
                    unattendedReason: undefined,
                    unattendedNotes: undefined,
                    unattendedProofUrl: undefined,
                    unattendedProofUrls: undefined,
                    unattendedAt: undefined,
                    deliveryStartedAt: undefined,
                    deliveryArrivedAt: undefined,
                    deliveryServiceStartedAt: undefined,
                    deliveryFinishedAt: undefined,
                    deliveryChecklist: undefined,
                  }
                : {}),
            }
          : o
      )
    );
    if (!isCancelled) applyStatus();
    try {
      const committed = await withTimeout(Promise.resolve(updateOrder(id, payload, currentOrder)).then(() => true), 30_000, false, 'pedido:confirmar-status-comercial');
      if (!committed) throw new Error('A alteração comercial não foi confirmada no prazo. Consulte o histórico antes de repetir.');
      if (isUndoFulfillment) {
        const labels = getFulfillmentLabels(currentOrder);
        toast.success(
          `${labels.correctionAction} concluída. Pedido retornado para ${labels.preFulfillmentStatus}.`
        );
      } else if (newStatus === 'fulfilled') {
        toast.success(getFulfillmentLabels(currentOrder).successMessage);
      } else if (!isCancelled) {
        toast.success('Status do pedido atualizado!');
      }
    } catch (error) {
      // Rollback only when the commercial transaction failed to commit.
      setOrders((prev) =>
        prev.map((o) =>
          o.id === id
            ? {
                ...o,
                status: currentOrder.status,
                stockProcessed: currentOrder.stockProcessed,
                stockReversed: currentOrder.stockReversed,
                returnStockProcessed: currentOrder.returnStockProcessed,
                returnStockReversed: currentOrder.returnStockReversed,
              }
            : o
        )
      );
      console.error('Erro ao atualizar status:', error);
      toast.error(isCancelled ? 'Erro no cancelamento comercial do pedido.' : 'Erro ao atualizar status do pedido.');
      return false;
    }

    if (isCancelled && fiscalOptions.isCurrent?.() === false) {
      applyStatus();
      toast.warning('Cancelamento comercial confirmado em outro contexto. Consulte NF/NFH para conferir a regularização fiscal; nenhum novo procedimento fiscal foi iniciado.');
      return true;
    }
    if (isCancelled) {
      try {
        const result = await withTimeout(processOrderCancellationFiscalEffects(
          id,
          String(currentOrder.orderIndex || currentOrder.orderNumber || id),
          { productionConfirmed: fiscalOptions.productionConfirmed }
        ), 30_000, null, 'pedido:confirmar-regularizacao-fiscal');
        if (!result) throw new Error('O resultado fiscal não foi confirmado no prazo. Consulte NF/NFH antes de repetir.');
        if (result.action === 'batch') {
          const outcomes = result.results || [];
          const failed = outcomes.filter((item) => item.action === 'failed');
          const pending = outcomes.filter((item) => item.action === 'reconcile');
          if (failed.length || pending.length) {
            toast.warning(
              `Cancelamento comercial concluído e estoque atualizado. ${failed.length} nota(s) com falha no cancelamento fiscal e ${pending.length} pendente(s) de confirmação. Consulte NF/NFH no card para resolver cada documento.`
            );
          } else {
            toast.success('Cancelamento comercial concluído; regularização fiscal de todas as notas autorizadas concluída.');
          }
        } else if (result.action === 'reconcile') {
          toast.warning(
            result.reconciliationState === 'authorized'
              ? 'Cancelamento comercial concluído e estoque restituído. A consulta confirmou a NF autorizada; o cancelamento fiscal não foi registrado nem retransmitido.'
              : 'Cancelamento comercial concluído e estoque restituído. O resultado do cancelamento fiscal ainda precisa ser verificado; nenhum novo evento foi enviado.'
          );
        } else if (result.action === 'cancel' && result.reconciliationRequired) {
          toast.warning(
            'A SEFAZ confirmou o cancelamento fiscal, mas a situação local precisa ser reconciliada.'
          );
        } else {
          toast.success(
            result.action === 'cancel'
              ? 'Cancelamento comercial concluído; cancelamento fiscal confirmado pela SEFAZ.'
              : result.action === 'estorno'
                ? 'Cancelamento comercial concluído; estorno fiscal preparado para conferência.'
                : 'Cancelamento comercial concluído sem documento fiscal autorizado.'
          );
        }
      } catch (error) {
        console.error('Cancelamento comercial concluído; efeito fiscal pendente de reconciliação:', error);
        toast.error(
          `Cancelamento comercial concluído e estoque revertido. Falha no cancelamento fiscal: ${error instanceof Error ? error.message : 'regularização fiscal pendente.'}`
        );
      }
    }

    if (isCancelled) applyStatus();
    try {
      if (isCancelled || (currentOrder.status === 'fulfilled' && newStatus === 'scheduled')) {
        const refreshed = await withTimeout(refresh().then(() => true), 10_000, false, 'pedido:recarregar-status');
        if (!refreshed) throw new Error('O recarregamento excedeu o prazo.');
      }
    } catch {
      toast.warning('O pedido foi atualizado, mas a lista não pôde ser recarregada.');
    }
    return true;
  };

  const retryFiscalCancellation = async (order: Order, documentId?: string) => {
    if (!order.id || order.status !== 'cancelled') return;
    try {
      const result = await processOrderCancellationFiscalEffects(
        order.id,
        String(order.orderIndex || order.orderNumber || order.id),
        {
          ...(documentId ? { documentId } : {}),
          confirmProduction: () => requestConfirmation({
            title: 'Confirmar cancelamento fiscal em Produção?',
            message: 'Esta ação reprocessará o cancelamento fiscal desta nota na SEFAZ de Produção.',
            confirmLabel: 'Confirmar cancelamento fiscal',
            type: 'danger',
          }),
        }
      );
      if (result.action === 'reconcile') {
        toast.warning(
          result.reconciliationState === 'authorized'
            ? 'Consulta confirmou a NF autorizada; o cancelamento fiscal não foi registrado. Clique novamente para iniciar outra tentativa, se ainda elegível.'
            : 'A consulta não confirmou o resultado final do cancelamento fiscal. Nenhum novo evento foi enviado; consulte novamente antes de tentar o cancelamento fiscal.'
        );
      } else if (result.action === 'cancel' && result.reconciliationRequired) {
        toast.warning('Cancelamento fiscal confirmado pela SEFAZ; reconciliação local ainda necessária.');
      } else {
        toast.success(
          result.action === 'cancel'
            ? 'Cancelamento fiscal confirmado pela SEFAZ.'
            : result.action === 'estorno'
              ? 'Estorno fiscal preparado para conferência.'
              : 'Não há documento fiscal autorizado pendente neste pedido.'
        );
      }
    } catch (error) {
      toast.error(
        `Falha no cancelamento fiscal: ${error instanceof Error ? error.message : 'tente novamente.'}`
      );
    } finally {
      try {
        await refresh();
      } catch {
        toast.warning('A nota foi processada, mas a tela não pôde ser atualizada.');
      }
    }
  };

  const handleStockCheckUpdate = async (
    id: string,
    value: boolean,
    updatedItems?: readonly Item[],
    updatedAssistanceItems?: readonly AssistanceItem[]
  ) => {
    const summary = orders.find((o) => o.id === id);
    if (!summary) return;
    const currentOrder = await loadCompleteOrder(summary);
    if (isOrderSummary(summary) && summary.updatedAt && summary.updatedAt !== currentOrder.updatedAt) {
      throw new Error('O pedido mudou. Atualize a lista antes de confirmar a checagem.');
    }

    const updatePayload: any = { isStockChecked: value };
    if (updatedItems) updatePayload.items = isOrderSummary(summary)
      ? currentOrder.items.map((item, index) => ({ ...item, isStockChecked: Boolean((updatedItems[index] as Item & { isStockChecked?: boolean })?.isStockChecked) }))
      : [...updatedItems];
    if (updatedAssistanceItems) updatePayload.assistanceItems = [...updatedAssistanceItems];

    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...updatePayload } : o)));
    try {
      await updateOrder(id, updatePayload, currentOrder);
      toast.success(value ? 'Estoque checado com sucesso!' : 'Checagem parcial salva!');
    } catch (error) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === id
            ? {
                ...o,
                isStockChecked: currentOrder.isStockChecked,
                items: currentOrder.items,
                assistanceItems: currentOrder.assistanceItems,
              }
            : o
        )
      );
      console.error('Erro ao atualizar status do estoque:', error);
      toast.error('Erro ao atualizar status do estoque.');
    }
  };

  return {
    handleDelete,
    handleRestore,
    handlePermanentDelete,
    handleBulkTrash,
    handleBulkRestore,
    handleBulkPermanentDelete,
    commitStatusUpdate,
    retryFiscalCancellation,
    handleStockCheckUpdate,
  };
};
