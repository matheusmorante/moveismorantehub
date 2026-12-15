import type React from 'react';
import { useCallback } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { inventoryAuditDraftSchema } from '../../../../../../../../shared-utils/inventoryAuditFormSchemas';
import { buildInventoryAuditDraftSnapshot } from '../../domain/inventoryAuditDraftSnapshot';
import { saveWebInventoryDraft } from '../../services/inventoryLocalDrafts';
import type { AuditItem } from '../../types/inventoryAudit.types';
import type {
  InventoryAuditWorkflowDraft,
  InventoryAuditWorkflowOwner,
  InventoryAuditWorkflowScopeConfig,
} from '../useInventoryAuditFinalization';

interface UseInventoryAuditDraftQueueParams {
  mounted: React.MutableRefObject<boolean>;
  owner: React.MutableRefObject<InventoryAuditWorkflowOwner>;
  renderOwner: InventoryAuditWorkflowOwner;
  readyOwner: React.MutableRefObject<InventoryAuditWorkflowOwner | null>;
  operation: React.MutableRefObject<InventoryAuditWorkflowOwner | null>;
  draftRef: React.MutableRefObject<InventoryAuditWorkflowDraft>;
  scopeConfigRef: React.MutableRefObject<InventoryAuditWorkflowScopeConfig | null>;
  latestItemsRef: React.MutableRefObject<AuditItem[]>;
  frozenSubmissionRef: React.MutableRefObject<boolean>;
  scannedLabelsRef: React.MutableRefObject<Set<string>>;
  writeQueueRef: React.MutableRefObject<Promise<void>>;
  writeErrorRef: React.MutableRefObject<unknown>;
  setItemsState: React.Dispatch<React.SetStateAction<AuditItem[]>>;
  setOperationError: React.Dispatch<React.SetStateAction<string>>;
}

export const rejectInvalidInventorySnapshot = (
  errors: Parameters<typeof flattenFormErrors>[0]
): never => {
  throw new Error(
    Object.values(flattenFormErrors(errors))[0] || 'Confira os dados do inventário.'
  );
};

/**
 * Gerencia fila serializada de gravação de rascunho local, validação Zod e mutação protegida dos itens.
 */
export function useInventoryAuditDraftQueue({
  mounted,
  owner,
  renderOwner,
  readyOwner,
  operation,
  draftRef,
  scopeConfigRef,
  latestItemsRef,
  frozenSubmissionRef,
  scannedLabelsRef,
  writeQueueRef,
  writeErrorRef,
  setItemsState,
  setOperationError,
}: UseInventoryAuditDraftQueueParams) {
  const { validateAndRun: validateDraft } = useZodForm(inventoryAuditDraftSchema, {
    id: '',
    code: '',
    date: '',
    name: '',
    responsibleId: '',
    hasStages: false,
    status: 'in_progress',
    items: [],
    updatedAt: '',
  });

  const getDraftSnapshot = useCallback(
    (nextItems: AuditItem[]) =>
      buildInventoryAuditDraftSnapshot(
        draftRef.current,
        scopeConfigRef.current,
        nextItems,
        scannedLabelsRef.current
      ),
    [draftRef, scannedLabelsRef, scopeConfigRef]
  );

  const errorRef = writeErrorRef;
  const persistItems = useCallback(
    (nextItems: AuditItem[]) => {
      const snapshot = getDraftSnapshot(nextItems);
      if (!snapshot) return;
      const captured = owner.current;
      const write = writeQueueRef.current.then(async () => {
        const result = await validateDraft(
          snapshot,
          async (values) => {
            if (captured.draftUncertain) {
              throw new Error('A gravação anterior do rascunho não foi confirmada.');
            }
            const confirmed = await withTimeout(
              saveWebInventoryDraft(values).then(() => true),
              15_000,
              false,
              'inventario:rascunho'
            );
            if (!confirmed) {
              captured.draftUncertain = true;
              throw new Error('Não foi possível confirmar o rascunho neste navegador.');
            }
            return true;
          },
          rejectInvalidInventorySnapshot
        );
        if (!result) throw new Error('Não foi possível validar a contagem local.');
      });
      writeQueueRef.current = write.then(
        () => {
          if (captured === owner.current) errorRef.current = null;
        },
        (error) => {
          if (captured !== owner.current || !mounted.current) return;
          errorRef.current = error;
          setOperationError(
            'Não foi possível confirmar a contagem neste navegador. Confira o rascunho antes de sair.'
          );
          toast.error('Não foi possível salvar a contagem neste navegador.');
        }
      );
    },
    [errorRef, getDraftSnapshot, mounted, owner, setOperationError, validateDraft, writeQueueRef]
  );

  const setItems: React.Dispatch<React.SetStateAction<AuditItem[]>> = useCallback(
    (nextValue) => {
      if (
        !mounted.current ||
        !renderOwner.open ||
        renderOwner !== owner.current ||
        readyOwner.current !== renderOwner
      ) {
        return;
      }
      if (renderOwner.draftUncertain) {
        toast.error(
          'A gravação anterior não foi confirmada. Confira o rascunho e reabra o inventário.'
        );
        return;
      }
      if (operation.current === owner.current) return;
      if (frozenSubmissionRef.current) {
        toast.error('Esta conclusão já foi salva. Retome o envio sem alterar a contagem.');
        return;
      }
      const next = typeof nextValue === 'function' ? nextValue(latestItemsRef.current) : nextValue;
      latestItemsRef.current = next;
      setItemsState(next);
      persistItems(next);
    },
    [frozenSubmissionRef, latestItemsRef, mounted, operation, owner, persistItems, readyOwner, renderOwner, setItemsState]
  );

  const flushLocalWrites = useCallback(async () => {
    const completed = await withTimeout(
      writeQueueRef.current.then(() => true),
      20_000,
      false,
      'inventario:fila'
    );
    if (!completed) throw new Error('A gravação local ainda não foi confirmada.');
    if (writeErrorRef.current) throw writeErrorRef.current;
  }, [writeErrorRef, writeQueueRef]);

  return {
    validateDraft,
    getDraftSnapshot,
    persistItems,
    setItems,
    flushLocalWrites,
  };
}
