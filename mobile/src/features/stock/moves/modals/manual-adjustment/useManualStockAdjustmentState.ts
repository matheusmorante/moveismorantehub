import { useEffect, useRef, useState } from 'react';
import { flattenFormErrors, useZodForm } from '../../../../../hooks/useZodForm';
import { manualStockAdjustmentFormSchema } from '../../../../../../../shared-utils/inventoryMoveSchemas';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  createManualStockAdjustment,
  fetchManualAdjustmentCurrentStock,
} from '../../../../../services/stockService';
import { useManualStockAdjustmentSearch } from './useManualStockAdjustmentSearch';

interface UseManualStockAdjustmentStateParams {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** Coordena busca de fornecedor/produto, leitura de saldo e envio protegido do ajuste manual. */
export function useManualStockAdjustmentState({
  visible,
  onClose,
  onSaved,
}: UseManualStockAdjustmentStateParams) {
  const [currentStock, setCurrentStock] = useState<number | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [newDesiredStock, setNewDesiredStock] = useState('');
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const stockRevision = useRef(0);
  const mounted = useRef(false);
  const savingRef = useRef(false);
  const blockedRef = useRef(false);

  const resetStockFields = () => {
    setCurrentStock(null);
    setNewDesiredStock('');
  };

  const searchState = useManualStockAdjustmentSearch({
    visible,
    mounted,
    saving,
    onSelectionCleared: resetStockFields,
    onSupplierSelected: () => {
      resetStockFields();
      setError('');
    },
  });

  const { supplier, product } = searchState;
  const formValues = {
    supplierId: supplier?.id || '',
    supplierName: supplier?.name || '',
    productId: product?.id || '',
    variationId: product?.variationId || '',
    productDescription: product?.name || '',
    currentStock: currentStock ?? 0,
    newDesiredStock,
  };
  const form = useZodForm(manualStockAdjustmentFormSchema, formValues);

  useEffect(() => {
    if (!visible) return;
    mounted.current = true;
    resetStockFields();
    setSaving(false);
    setUncertain(false);
    blockedRef.current = false;
    setError('');
    return () => {
      mounted.current = false;
      stockRevision.current += 1;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !product) return;
    const revision = ++stockRevision.current;
    setStockLoading(true);
    resetStockFields();
    setError('');
    void withTimeout(
      fetchManualAdjustmentCurrentStock(product.id, product.variationId),
      10_000,
      null,
      'mobile:estoque:saldo-ajuste',
    )
      .then((stock) => {
        if (stock === null) throw new Error('Não foi possível consultar o saldo atual.');
        if (mounted.current && stockRevision.current === revision) setCurrentStock(stock);
      })
      .catch((cause) => {
        if (mounted.current && stockRevision.current === revision) {
          setError(cause instanceof Error ? cause.message : 'Não foi possível consultar o saldo atual.');
        }
      })
      .finally(() => {
        if (mounted.current && stockRevision.current === revision) setStockLoading(false);
      });
  }, [visible, product]);

  const handleSave = async () => {
    if (savingRef.current || blockedRef.current || !supplier || !product || currentStock === null || stockLoading) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await form.validateAndRun(
        formValues,
        async (values) => {
          try {
            await createManualStockAdjustment(values);
            onSaved();
            onClose();
          } catch (cause) {
            if ((cause as { uncertain?: boolean })?.uncertain) {
              blockedRef.current = true;
              setUncertain(true);
            }
            setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o ajuste.');
          }
        },
        (errors) => {
          setError(Object.values(flattenFormErrors(errors))[0] || 'Confira os campos informados.');
        }
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível validar o ajuste.');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return {
    ...searchState,
    currentStock,
    stockLoading,
    newDesiredStock,
    setNewDesiredStock,
    saving,
    uncertain,
    error,
    handleSave,
  };
}
