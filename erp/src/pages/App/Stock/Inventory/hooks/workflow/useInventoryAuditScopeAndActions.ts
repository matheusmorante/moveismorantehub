import type React from 'react';
import { useCallback } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { getNextInventoryCode } from '@/pages/utils/inventoryService';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import {
  initializeGeneralInventoryCounts,
  resetSupplierStageItems,
  startSupplierStageItems,
} from '../../../../../../../../shared-utils/inventorySupplierStages';
import { createInventoryAuditItemsFromScope } from '../../domain/inventoryAuditItemMappers';
import { deleteWebInventoryDraft } from '../../services/inventoryLocalDrafts';
import { getInventorySubmission } from '../../services/inventoryOutbox';
import { listReservedLocalInventoryCodes } from '../../services/listReservedLocalInventoryCodes';
import { ensureOfflineInventoryCatalogSynced } from '../../services/offlineInventoryCatalog';
import type { AuditItem } from '../../types/inventoryAudit.types';
import type { ScopeConfiguration } from '../../types/inventoryScope.types';
import { getEmployeeDisplayName } from '../../utils/employeeDisplayName';
import type {
  InventoryAuditWorkflowDraft,
  InventoryAuditWorkflowOwner,
  InventoryAuditWorkflowScopeConfig,
} from '../useInventoryAuditFinalization';

interface UseInventoryAuditScopeAndActionsParams {
  employees: any[];
  onClose: () => void;
  setView: React.Dispatch<React.SetStateAction<'scope' | 'operation' | 'review'>>;
  setItemsState: React.Dispatch<React.SetStateAction<AuditItem[]>>;
  setItems: React.Dispatch<React.SetStateAction<AuditItem[]>>;
  setOperationError: React.Dispatch<React.SetStateAction<string>>;
  setScopeConfig: React.Dispatch<React.SetStateAction<InventoryAuditWorkflowScopeConfig | null>>;
  renderOwner: InventoryAuditWorkflowOwner;
  readyOwner: React.MutableRefObject<InventoryAuditWorkflowOwner | null>;
  owner: React.MutableRefObject<InventoryAuditWorkflowOwner>;
  operation: React.MutableRefObject<InventoryAuditWorkflowOwner | null>;
  uncertainCompletion: React.MutableRefObject<InventoryAuditWorkflowOwner | null>;
  isCurrent: (captured: InventoryAuditWorkflowOwner) => boolean;
  beginOperation: () => InventoryAuditWorkflowOwner | null;
  finishOperation: (captured: InventoryAuditWorkflowOwner) => void;
  scopeConfigRef: React.MutableRefObject<InventoryAuditWorkflowScopeConfig | null>;
  draftRef: React.MutableRefObject<InventoryAuditWorkflowDraft>;
  latestItemsRef: React.MutableRefObject<AuditItem[]>;
  frozenSubmissionRef: React.MutableRefObject<boolean>;
  scannedLabelsRef: React.MutableRefObject<Set<string>>;
  validateDraft: any;
  validateScope: any;
  getDraftSnapshot: (nextItems: AuditItem[]) => any;
  persistItems: (nextItems: AuditItem[]) => void;
  flushLocalWrites: () => Promise<void>;
  rejectInvalidSnapshot: (errors: Parameters<typeof flattenFormErrors>[0]) => never;
}

const reserveUnusedInventoryCode = async (auditId: string): Promise<string> => {
  const reservedCodes = await listReservedLocalInventoryCodes(auditId);
  return getNextInventoryCode([...new Set(reservedCodes)]);
};

/**
 * Encapsula ações operacionais de inventário: confirmação de escopo, etapas, descarte, rascunho e bipagem.
 */
export function useInventoryAuditScopeAndActions({
  employees,
  onClose,
  setView,
  setItemsState,
  setItems,
  setOperationError,
  setScopeConfig,
  renderOwner,
  readyOwner,
  owner,
  operation,
  uncertainCompletion,
  isCurrent,
  beginOperation,
  finishOperation,
  scopeConfigRef,
  draftRef,
  latestItemsRef,
  frozenSubmissionRef,
  scannedLabelsRef,
  validateDraft,
  validateScope,
  getDraftSnapshot,
  persistItems,
  flushLocalWrites,
  rejectInvalidSnapshot,
}: UseInventoryAuditScopeAndActionsParams) {
  const startSupplierStage = useCallback(
    async (supplierName: string) => {
      if (frozenSubmissionRef.current) throw new Error('A submissão já está congelada.');
      setItems(startSupplierStageItems(latestItemsRef.current, supplierName));
      await flushLocalWrites();
    },
    [flushLocalWrites, frozenSubmissionRef, latestItemsRef, setItems]
  );

  const resetSupplierStage = useCallback(
    async (supplierName: string) => {
      if (frozenSubmissionRef.current) throw new Error('A submissão já está congelada.');
      const previousItems = latestItemsRef.current;
      setItems(resetSupplierStageItems(latestItemsRef.current, supplierName));
      try {
        await flushLocalWrites();
      } catch (error) {
        setItems(previousItems);
        await flushLocalWrites().catch(() => {});
        throw error;
      }
    },
    [flushLocalWrites, frozenSubmissionRef, latestItemsRef, setItems]
  );

  const discardInventory = async (): Promise<boolean> => {
    const captured = beginOperation();
    if (!captured) return false;
    try {
      if (!scopeConfigRef.current) throw new Error('O escopo do inventário não pode ser identificado.');
      if (frozenSubmissionRef.current) throw new Error('Este inventário possui uma submissão pendente.');
      await flushLocalWrites();
      if (!isCurrent(captured)) return false;
      const draftId = draftRef.current.id;
      if (!draftId) throw new Error('O rascunho local não pode ser identificado.');

      const submissionResult = await withTimeout(
        getInventorySubmission(draftId).then((pending) => ({ pending })),
        10_000,
        null,
        'inventario:cancelar-conferir-submissao'
      );
      if (!submissionResult) throw new Error('Não foi possível conferir a fila de envio local.');
      if (submissionResult.pending) {
        frozenSubmissionRef.current = true;
        throw new Error('Este inventário possui uma submissão pendente e não pode ser apagado.');
      }

      await deleteWebInventoryDraft(draftId);
      if (!isCurrent(captured)) return false;

      owner.current.draftUncertain = false;
      owner.current.finalized = false;
      latestItemsRef.current = [];
      setItemsState([]);
      scopeConfigRef.current = null;
      setScopeConfig(null);
      draftRef.current = {};
      scannedLabelsRef.current.clear();
      uncertainCompletion.current = null;
      setView('scope');
      return true;
    } finally {
      finishOperation(captured);
    }
  };

  const handleConfirmScope = async (nextConfig: ScopeConfiguration) => {
    const captured = beginOperation();
    if (!captured) return false;
    try {
      return await validateScope(
        {
          ...nextConfig,
          supplierId: nextConfig.supplierId ?? '',
          itemsSnapshot: nextConfig.itemsSnapshot.map((item) => ({ ...item })),
        },
        async (config: any) => {
          if (!isCurrent(captured)) return false;
          frozenSubmissionRef.current = false;
          await withTimeout(ensureOfflineInventoryCatalogSynced(), 15_000, null, 'inventario:catalogo');
          if (!isCurrent(captured)) return false;
          const initialItems = createInventoryAuditItemsFromScope(config.itemsSnapshot, config.type);
          const startedItems =
            config.type === 'general' ? initializeGeneralInventoryCounts(initialItems) : initialItems;

          const responsible = employees.find((e) => String(e.id) === config.responsibleId);
          const nextScope = {
            name: config.name,
            hasStages: config.hasStages,
            scopeType: config.type,
            supplierId: config.supplierId,
            responsibleId: config.responsibleId,
            responsibleName: responsible ? getEmployeeDisplayName(responsible) : undefined,
          };
          const auditId = draftRef.current.id || crypto.randomUUID();
          let code = draftRef.current.code || '';
          try {
            if (!code) {
              code = await withTimeout(reserveUnusedInventoryCode(auditId), 10_000, '', 'inventario:codigo');
            }
          } catch {
            code = `LOCAL-${auditId.replace(/-/g, '').slice(0, 12)}`;
          }
          if (!isCurrent(captured)) return false;
          if (!code) code = `LOCAL-${auditId.replace(/-/g, '').slice(0, 12)}`;
          draftRef.current = { id: auditId, code, date: new Date().toISOString() };
          scannedLabelsRef.current.clear();
          scopeConfigRef.current = nextScope;
          setScopeConfig(nextScope);
          latestItemsRef.current = startedItems;
          setItemsState(startedItems);
          persistItems(startedItems);
          await flushLocalWrites();
          if (!isCurrent(captured)) return false;
          setView('operation');
          return true;
        },
        (errors: any) => {
          if (!isCurrent(captured)) return;
          const message = Object.values(flattenFormErrors(errors))[0] || 'Confira o escopo do inventário.';
          setOperationError(message);
          toast.error(message);
        }
      );
    } catch {
      if (isCurrent(captured)) {
        setOperationError('Não foi possível iniciar o inventário: armazenamento local indisponível.');
        toast.error('Não foi possível iniciar o inventário: armazenamento local indisponível.');
      }
      return false;
    } finally {
      finishOperation(captured);
    }
  };

  const saveDraft = async (closeAfterSave = false) => {
    const captured = beginOperation();
    if (!captured) return false;
    try {
      await flushLocalWrites();
      if (!isCurrent(captured)) return false;
      const snapshot = getDraftSnapshot(latestItemsRef.current);
      if (!snapshot) throw new Error('Rascunho não identificado.');
      return await validateDraft(
        snapshot,
        () => {
          if (!isCurrent(captured)) return false;
          if (closeAfterSave) onClose();
          return true;
        },
        rejectInvalidSnapshot
      );
    } catch {
      if (!isCurrent(captured)) return false;
      setOperationError('Não foi possível salvar o rascunho do inventário.');
      toast.error('Não foi possível salvar o rascunho do inventário.');
      return false;
    } finally {
      finishOperation(captured);
    }
  };

  const incrementScannedItem = async (itemId: string, labelId?: string): Promise<number | null> => {
    if (!isCurrent(renderOwner) || readyOwner.current !== renderOwner || renderOwner.draftUncertain) return null;
    if (operation.current === owner.current) return null;
    const captured = owner.current;
    if (frozenSubmissionRef.current) {
      toast.error('Esta conclusão já foi salva. Retome o envio sem alterar a contagem.');
      return null;
    }
    const current = latestItemsRef.current.find((item) => item.id === itemId);
    if (!current) throw new Error('Produto não encontrado no inventário local.');
    if (labelId && current.scannedLabelIds?.includes(labelId)) return null;
    if (labelId && scannedLabelsRef.current.has(labelId) && current.supplierStageReset !== true) return null;
    const count = (current.physicalCount ?? 0) + 1;
    if (labelId) scannedLabelsRef.current.add(labelId);
    setItems((previous) =>
      previous.map((item) =>
        item.id === itemId
          ? {
              ...item,
              physicalCount: count,
              countedAt: new Date().toISOString(),
              scannedLabelIds: labelId
                ? [...new Set([...(item.scannedLabelIds || []), labelId])]
                : item.scannedLabelIds,
            }
          : item
      )
    );
    await flushLocalWrites();
    return isCurrent(captured) ? count : null;
  };

  return {
    handleConfirmScope,
    startSupplierStage,
    resetSupplierStage,
    discardInventory,
    saveDraft,
    incrementScannedItem,
  };
}
