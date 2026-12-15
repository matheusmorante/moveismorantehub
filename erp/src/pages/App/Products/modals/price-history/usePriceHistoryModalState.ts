import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  inventoryBatchEditCommandFormSchema,
  priceHistoryQueryFormSchema,
} from '../../../../../../../shared-utils/catalogFormSchemas';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import type Product from '@/pages/types/product.type';
import { updateInventoryMove } from '@/pages/utils/inventoryService';
import {
  loadBatchHistory,
  loadPriceHistory,
  type InventoryMoveEntry,
  type PriceHistoryEntry,
} from '../../priceHistory';

interface UsePriceHistoryModalStateParams {
  product?: Product | null;
  onClose: () => void;
}

/** Gerencia consulta de histórico de preços/lotes, validação RHF+Zod e edição inline de movimentação. */
export function usePriceHistoryModalState({ product, onClose }: UsePriceHistoryModalStateParams) {
  const [activeTab, setActiveTab] = useState<'prices' | 'batches'>('prices');
  const [priceHistory, setPriceHistory] = useState<PriceHistoryEntry[]>([]);
  const [batchHistory, setBatchHistory] = useState<InventoryMoveEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCost, setEditCost] = useState<number>(0);
  const [editQty, setEditQty] = useState<number>(0);
  const [editingEntry, setEditingEntry] = useState<InventoryMoveEntry | null>(null);
  const scopeId = product ? product.id || '' : undefined;

  const form = useZodForm(inventoryBatchEditCommandFormSchema, {
    quantity: editQty,
    unitCost: editCost,
    moveId: '',
    productId: '',
    previousQuantity: 0,
    previousUnitCost: 0,
  });
  const { validateValues: validateQuery } = useZodForm(priceHistoryQueryFormSchema, {
    productId: scopeId,
    tab: activeTab,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [queryError, setQueryError] = useState('');
  const [uncertain, setUncertain] = useState(false);

  const mounted = useRef(false);
  const locked = useRef(false);
  const replayBlocked = useRef(false);
  const request = useRef(0);

  const close = () => {
    if (!locked.current) onClose();
  };

  useEffect(() => {
    mounted.current = true;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !locked.current) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      mounted.current = false;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const fetchData = useCallback(async () => {
    const revision = ++request.current;
    setLoading(true);
    setQueryError('');
    const current = () => mounted.current && revision === request.current;
    try {
      const values = await validateQuery({ productId: scopeId, tab: activeTab }, (errors) => {
        if (current()) {
          setQueryError(Object.values(flattenFormErrors(errors))[0] || 'Confira a consulta do histórico.');
        }
      });
      if (!values || !current()) return false;

      if (values.tab === 'prices') {
        const result = await withTimeout(
          loadPriceHistory(values.productId).then((rows) => ({ rows })),
          15_000,
          null,
          'historico:precos'
        );
        if (!current()) return false;
        if (!result) throw new Error('Consulta sem confirmação.');
        setPriceHistory(result.rows);
      } else {
        const result = await withTimeout(
          loadBatchHistory(values.productId).then((rows) => ({ rows })),
          15_000,
          null,
          'historico:lotes'
        );
        if (!current()) return false;
        if (!result) throw new Error('Consulta sem confirmação.');
        setBatchHistory(result.rows);
      }
      return true;
    } catch {
      if (current()) setQueryError('Não foi possível consultar o histórico. Tente carregar novamente.');
      return false;
    } finally {
      if (current()) setLoading(false);
    }
  }, [activeTab, scopeId, validateQuery]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleSave = async () => {
    if (locked.current || replayBlocked.current || !editingEntry) return;
    locked.current = true;
    setIsSaving(true);
    setError('');
    try {
      await form.validateAndRun(
        {
          quantity: editQty,
          unitCost: editCost,
          moveId: editingId || '',
          productId: editingEntry.product_id,
          previousQuantity: Number(editingEntry.quantity),
          previousUnitCost: Number(editingEntry.unit_cost ?? 0),
        },
        async (values) => {
          if (!mounted.current) return;
          const result = await withTimeout(
            updateInventoryMove(
              values.moveId,
              { quantity: values.quantity, unitCost: values.unitCost },
              {
                productId: values.productId,
                quantity: values.previousQuantity,
                unitCost: values.previousUnitCost,
              }
            ).then((move) => ({ move })),
            30_000,
            null,
            'historico:editar-lote'
          );
          if (!mounted.current) return;
          if (!result?.move?.id) throw { uncertain: true };
          setEditingId(null);
          setEditingEntry(null);
          toast.success('Lote atualizado com sucesso!');
          if (!(await fetchData()) && mounted.current) {
            setError('O lote foi atualizado, mas o histórico não pôde ser recarregado.');
          }
        },
        (errors) => {
          if (mounted.current) {
            setError(Object.values(flattenFormErrors(errors))[0] || 'Confira os valores do lote.');
          }
        }
      );
    } catch (cause) {
      if (!mounted.current) return;
      const details = cause as { uncertain?: boolean; persistedMoveId?: string };
      if (details?.uncertain || cause instanceof TypeError) {
        replayBlocked.current = true;
        setUncertain(true);
        setError(
          details?.persistedMoveId
            ? 'A alteração foi gravada, mas o saldo não foi confirmado. Consulte o estoque antes de repetir.'
            : 'A alteração não foi confirmada. Consulte o histórico antes de repetir.'
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Não foi possível alterar o lote. Confira os dados e as permissões.'
        );
      }
    } finally {
      locked.current = false;
      if (mounted.current) setIsSaving(false);
    }
  };

  const selectTab = (tab: 'prices' | 'batches') => {
    if (locked.current) return;
    setActiveTab(tab);
    if (tab === 'prices') {
      setEditingId(null);
      setEditingEntry(null);
      if (!replayBlocked.current) setError('');
    }
  };

  const startEditingBatch = (entry: InventoryMoveEntry) => {
    if (locked.current || replayBlocked.current) return;
    setEditingId(entry.id);
    setEditingEntry({ ...entry });
    setError('');
    setEditCost(Number(entry.unit_cost ?? 0));
    setEditQty(Number(entry.quantity));
  };

  const cancelEditingBatch = () => {
    if (locked.current) return;
    setEditingId(null);
    setEditingEntry(null);
    if (!replayBlocked.current) setError('');
  };

  return {
    activeTab,
    priceHistory,
    batchHistory,
    loading,
    editingId,
    editCost,
    setEditCost,
    editQty,
    setEditQty,
    isSaving,
    error,
    queryError,
    uncertain,
    close,
    fetchData,
    handleSave,
    selectTab,
    startEditingBatch,
    cancelEditingBatch,
  };
}
