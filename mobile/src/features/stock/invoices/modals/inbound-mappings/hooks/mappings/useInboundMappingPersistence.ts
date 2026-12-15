import { useState, type MutableRefObject } from 'react';
import { flattenFormErrors, useZodForm } from '../../../../../../../hooks/useZodForm';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../../../../shared-utils/inboundInvoiceSupplierRules';
import { mobileInboundMappingsFormSchema } from '../../../../../../../../../shared-utils/inboundProductLinkFormSchemas';
import * as stockService from '../../../../../../../services/stockService';
import type { MappingItem } from '../../types';

export type MappingValues = {
  invoiceId: string;
  supplierId: string;
  items: MappingItem[];
};

interface UseInboundMappingPersistenceParams {
  details: any;
  supplierId: string;
  items: MappingItem[];
  isSalvadosSupplier: boolean;
  setItems: (items: MappingItem[]) => void;
  setSupplierId: (supplierId: string) => void;
  setErrorMessage: (message: string) => void;
  setHasUncertainWrite: (uncertain: boolean) => void;
  uncertainMappingOperation: MutableRefObject<string>;
  savingInFlight: MutableRefObject<boolean>;
  onSaved: () => void | Promise<void>;
}

/** Valida mapeamentos via RHF+Zod e coordena gravação protegida com controle de escrita incerta. */
export function useInboundMappingPersistence({
  details,
  supplierId,
  items,
  isSalvadosSupplier,
  setItems,
  setSupplierId,
  setErrorMessage,
  setHasUncertainWrite,
  uncertainMappingOperation,
  savingInFlight,
  onSaved,
}: UseInboundMappingPersistenceParams) {
  const [saving, setSaving] = useState(false);

  const mappingForm = useZodForm(mobileInboundMappingsFormSchema, {
    invoiceId: '',
    supplierId,
    items,
  });

  const saveValidatedMappings = async (values: MappingValues, changedItemNumbers: number[]) => {
    if (uncertainMappingOperation.current) {
      setErrorMessage(uncertainMappingOperation.current);
      return false;
    }
    const effectiveSupplierId = isSalvadosSupplier ? supplierId : values.supplierId;
    const effectiveItems = isSalvadosSupplier
      ? markInboundInvoiceItemsNotApplicable(values.items)
      : values.items;
    try {
      const persistedItems = await withTimeout(
        stockService.updateInboundInvoiceMappings(
          values.invoiceId,
          effectiveSupplierId || null,
          effectiveItems,
          changedItemNumbers
        ),
        30_000,
        null,
        'entrada:salvar-mapeamentos'
      );
      if (!Array.isArray(persistedItems)) {
        throw new Error('A gravação dos vínculos não foi confirmada no prazo.');
      }
      setItems(persistedItems);
      setSupplierId(effectiveSupplierId);
      try {
        const refreshed = await withTimeout(
          Promise.resolve(onSaved()).then(() => true),
          15_000,
          false,
          'entrada:atualizar-lista'
        );
        if (!refreshed) {
          setErrorMessage('Vínculos salvos. A atualização da lista demorou demais; recarregue a lista.');
        }
      } catch {
        setErrorMessage('Vínculos salvos. Não foi possível atualizar a lista; recarregue a lista.');
      }
      return true;
    } catch (error: any) {
      const message = `${error?.message || 'Não foi possível salvar os vínculos.'} Confira a nota antes de repetir.`;
      uncertainMappingOperation.current = message;
      setHasUncertainWrite(true);
      setErrorMessage(message);
      try {
        await withTimeout(
          Promise.resolve(onSaved()).then(() => true),
          15_000,
          false,
          'entrada:atualizar-lista-incerta'
        );
      } catch {
        // A lista ainda pode ser atualizada quando a escrita da NF fica incerta.
      }
      return false;
    }
  };

  const validateMappings = async (nextItems: MappingItem[], nextSupplierId = supplierId) => {
    if (!details) return false;
    return mappingForm.validateAndRun(
      { invoiceId: String(details.id), supplierId: nextSupplierId, items: nextItems },
      (values) => values as MappingValues,
      (errors) =>
        setErrorMessage(Object.values(flattenFormErrors(errors))[0] || 'Confira os vínculos.')
    );
  };

  const persist = async (
    nextItems: MappingItem[],
    nextSupplierId = supplierId,
    changedItemNumbers: number[] = []
  ) => {
    const uncertainMessage = uncertainMappingOperation.current;
    if (savingInFlight.current) return false;
    if (uncertainMessage) {
      setErrorMessage(uncertainMessage);
      return false;
    }
    const values = await validateMappings(nextItems, nextSupplierId);
    if (!values) return false;
    savingInFlight.current = true;
    setSaving(true);
    setErrorMessage('');
    try {
      return await saveValidatedMappings(values, changedItemNumbers);
    } finally {
      savingInFlight.current = false;
      setSaving(false);
    }
  };

  return {
    saving,
    persist,
  };
}
