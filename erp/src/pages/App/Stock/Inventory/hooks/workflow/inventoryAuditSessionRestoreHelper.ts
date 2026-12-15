import type Product from '@/pages/types/product.type';
import { initializeGeneralInventoryCounts } from '../../../../../../../../shared-utils/inventorySupplierStages';
import { restoreInventoryAuditItems } from '../../domain/inventoryAuditItemMappers';
import type { AuditItem, InventoryAuditSession } from '../../types/inventoryAudit.types';
import type {
  InventoryAuditWorkflowDraft,
  InventoryAuditWorkflowScopeConfig,
} from '../useInventoryAuditFinalization';

export interface RestoredInventoryAuditPayload {
  draft: InventoryAuditWorkflowDraft;
  scannedLabelIds: string[];
  scopeConfig: InventoryAuditWorkflowScopeConfig;
  items: AuditItem[];
  frozenSubmission: boolean;
  persistAction: 'none' | 'persist' | 'persist_and_flush';
}

/** Constrói estado de inventário restaurado a partir de um rascunho salvo no navegador. */
export function buildLoadedDraftSessionResult(
  editingSession: InventoryAuditSession,
  local: any,
  pendingSubmission: unknown
): RestoredInventoryAuditPayload {
  const config: InventoryAuditWorkflowScopeConfig = {
    name: local.name,
    hasStages: local.hasStages,
    responsibleId: local.responsibleId,
    responsibleName: local.responsibleName,
    scopeType: local.scopeType,
    supplierId: local.supplierId,
  };
  const restoredItems =
    !pendingSubmission && config.scopeType === 'general'
      ? initializeGeneralInventoryCounts(local.items)
      : local.items;

  return {
    draft: {
      id: local.id,
      code: local.code,
      date: local.date,
      markerMoveId: editingSession.markerMoveId,
    },
    scannedLabelIds: local.scannedLabelIds || [],
    scopeConfig: config,
    items: restoredItems,
    frozenSubmission: Boolean(pendingSubmission),
    persistAction: restoredItems !== local.items ? 'persist_and_flush' : 'none',
  };
}

/** Constrói estado de inventário a partir dos itens da sessão quando não há rascunho local. */
export function buildFallbackRestoredSessionResult(
  editingSession: InventoryAuditSession,
  allProducts: readonly Product[],
  getSupplierNames: (product: Product) => string
): RestoredInventoryAuditPayload {
  const restoredItems = restoreInventoryAuditItems(
    editingSession.items,
    allProducts,
    getSupplierNames
  );
  return {
    draft: {
      id: editingSession.id,
      code: editingSession.inventoryCode,
      markerMoveId: editingSession.markerMoveId,
      date: editingSession.date,
    },
    scannedLabelIds: [],
    scopeConfig: {
      name: editingSession.inventoryCode,
      hasStages: editingSession.hasStages ?? false,
      responsibleId: editingSession.responsibleId || '',
      responsibleName: editingSession.responsibleName,
    },
    items: restoredItems,
    frozenSubmission: false,
    persistAction: 'persist',
  };
}
