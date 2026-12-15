import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useZodForm } from '@/hooks/useZodForm';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { inventoryAuditScopeSchema } from '../../../../../../../shared-utils/inventoryAuditFormSchemas';
import { getWebInventoryDraft } from '../services/inventoryLocalDrafts';
import { getInventorySubmission } from '../services/inventoryOutbox';
import type { AuditItem, InventoryAuditSession } from '../types/inventoryAudit.types';
import { useInventoryAuditData } from './useInventoryAuditData';
import {
  useInventoryAuditFinalization,
  type InventoryAuditWorkflowDraft,
  type InventoryAuditWorkflowOwner,
  type InventoryAuditWorkflowScopeConfig,
} from './useInventoryAuditFinalization';
import {
  buildFallbackRestoredSessionResult,
  buildLoadedDraftSessionResult,
  type RestoredInventoryAuditPayload,
} from './workflow/inventoryAuditSessionRestoreHelper';
import {
  rejectInvalidInventorySnapshot,
  useInventoryAuditDraftQueue,
} from './workflow/useInventoryAuditDraftQueue';
import { useInventoryAuditScopeAndActions } from './workflow/useInventoryAuditScopeAndActions';

/**
 * Orquestra estado, fila offline, restauração síncrona/assíncrona e ciclo de vida do inventário no ERP.
 */
export const useInventoryAuditWorkflow = (
  isOpen: boolean,
  onClose: () => void,
  editingSession?: InventoryAuditSession | null
) => {
  const {
    allProducts, suppliers, employees, getSupplierNames,
    catalogSyncedAt, searchEmployees, rememberEmployee,
  } = useInventoryAuditData(isOpen);

  const [view, setView] = useState<'scope' | 'operation' | 'review'>('scope');
  const [items, setItemsState] = useState<AuditItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [isRestoring, setIsRestoring] = useState(true);
  const [scopeConfig, setScopeConfig] = useState<InventoryAuditWorkflowScopeConfig | null>(null);

  const draftRef = useRef<InventoryAuditWorkflowDraft>({});
  const latestItemsRef = useRef<AuditItem[]>([]);
  const frozenSubmissionRef = useRef(false);
  const scannedLabelsRef = useRef<Set<string>>(new Set());
  const scopeConfigRef = useRef(scopeConfig);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const writeErrorRef = useRef<unknown>(null);
  const initializedSessionRef = useRef<string | null>(null);
  const ownerKey = JSON.stringify([isOpen, editingSession?.id || 'new']);
  const owner = useRef<InventoryAuditWorkflowOwner>({
    key: ownerKey,
    open: isOpen,
    draftUncertain: false,
    finalized: false,
  });
  if (owner.current.key !== ownerKey) {
    owner.current = { key: ownerKey, open: isOpen, draftUncertain: false, finalized: false };
  }
  const renderOwner = owner.current;
  const readyOwner = useRef<typeof owner.current | null>(null);
  const restoreInputs = useRef({ editingSession, allProducts, getSupplierNames });
  restoreInputs.current = { editingSession, allProducts, getSupplierNames };
  const mounted = useRef(false);
  const operation = useRef<typeof owner.current | null>(null);
  const uncertainCompletion = useRef<typeof owner.current | null>(null);
  const isCurrent = (captured: typeof owner.current) =>
    mounted.current && captured.open && captured === owner.current;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    setIsSaving(false);
    setOperationError('');
  }, [ownerKey]);

  const beginOperation = () => {
    if (
      !isCurrent(renderOwner) ||
      readyOwner.current !== renderOwner ||
      renderOwner.draftUncertain ||
      operation.current === owner.current
    ) {
      return null;
    }
    operation.current = owner.current;
    setIsSaving(true);
    setOperationError('');
    return owner.current;
  };

  const finishOperation = (captured: typeof owner.current) => {
    if (operation.current !== captured) return;
    operation.current = null;
    if (isCurrent(captured)) setIsSaving(false);
  };

  const { validateAndRun: validateScope } = useZodForm(inventoryAuditScopeSchema, {
    type: 'full',
    name: '',
    supplierId: '',
    responsibleId: '',
    itemsSnapshot: [],
  });

  const { validateDraft, getDraftSnapshot, persistItems, setItems, flushLocalWrites } =
    useInventoryAuditDraftQueue({
      mounted, owner, renderOwner, readyOwner, operation, draftRef, scopeConfigRef,
      latestItemsRef, frozenSubmissionRef, scannedLabelsRef, writeQueueRef, writeErrorRef,
      setItemsState, setOperationError,
    });

  const handleFinalize = useInventoryAuditFinalization({
    renderOwner, readyOwner, uncertainCompletion, owner, isCurrent, beginOperation, finishOperation,
    scopeConfig, frozenSubmissionRef, draftRef, flushLocalWrites, latestItemsRef, employees,
    editingSession, setOperationError, onClose,
  });

  useEffect(() => {
    if (!isOpen) {
      initializedSessionRef.current = null;
      readyOwner.current = null;
      setIsRestoring(false);
      return;
    }
    const sessionKey = editingSession?.id || 'new';
    if (initializedSessionRef.current === sessionKey) return;
    let cancelled = false;
    readyOwner.current = null;
    setIsRestoring(true);
    writeErrorRef.current = null;

    const applyRestoredPayload = (payload: RestoredInventoryAuditPayload) => {
      frozenSubmissionRef.current = payload.frozenSubmission;
      draftRef.current = payload.draft;
      scannedLabelsRef.current = new Set(payload.scannedLabelIds);
      scopeConfigRef.current = payload.scopeConfig;
      setScopeConfig(payload.scopeConfig);
      latestItemsRef.current = payload.items;
      setItemsState(payload.items);
    };

    const restore = async () => {
      const { editingSession: activeSession, allProducts: productsList, getSupplierNames: resolveSuppliers } =
        restoreInputs.current;
      if (activeSession) {
        const restored = await withTimeout(
          getWebInventoryDraft(activeSession.id).then((draft) => ({ draft })),
          15_000,
          null,
          'inventario:restaurar'
        );
        if (cancelled) return;
        if (!restored) throw new Error('Não foi possível consultar o rascunho salvo.');
        const local = restored.draft;
        if (local) {
          const submission = await withTimeout(
            getInventorySubmission(local.id).then((pending) => ({ pending })),
            15_000,
            null,
            'inventario:submissao-salva'
          );
          if (cancelled) return;
          if (!submission) throw new Error('Não foi possível conferir a submissão salva.');
          const payload = buildLoadedDraftSessionResult(activeSession, local, submission.pending);
          applyRestoredPayload(payload);
          if (payload.persistAction === 'persist_and_flush') {
            persistItems(payload.items);
            await flushLocalWrites();
          }
          if (cancelled) return;
          setView('operation');
          initializedSessionRef.current = sessionKey;
          readyOwner.current = renderOwner;
          setIsRestoring(false);
          return;
        }
        const fallback = buildFallbackRestoredSessionResult(activeSession, productsList, resolveSuppliers);
        applyRestoredPayload(fallback);
        persistItems(fallback.items);
        setView('operation');
      } else {
        frozenSubmissionRef.current = false;
        latestItemsRef.current = [];
        setItemsState([]);
        scopeConfigRef.current = null;
        setScopeConfig(null);
        draftRef.current = {};
        scannedLabelsRef.current.clear();
        setView('scope');
      }
      initializedSessionRef.current = sessionKey;
      readyOwner.current = renderOwner;
      setIsRestoring(false);
    };

    void restore().catch((error) => {
      if (cancelled) return;
      setOperationError(
        error instanceof Error
          ? error.message
          : 'Não foi possível recuperar a contagem salva neste navegador.'
      );
      setIsRestoring(false);
      toast.error('Não foi possível recuperar a contagem salva neste navegador.');
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, ownerKey, renderOwner, editingSession?.id, persistItems, flushLocalWrites]);

  const actions = useInventoryAuditScopeAndActions({
    employees, onClose, setView, setItemsState, setItems, setOperationError, setScopeConfig,
    renderOwner, readyOwner, owner, operation, uncertainCompletion, isCurrent, beginOperation,
    finishOperation, scopeConfigRef, draftRef, latestItemsRef, frozenSubmissionRef,
    scannedLabelsRef, validateDraft, validateScope, getDraftSnapshot, persistItems,
    flushLocalWrites, rejectInvalidSnapshot: rejectInvalidInventorySnapshot,
  });

  return {
    allProducts,
    suppliers,
    employees,
    searchEmployees,
    rememberEmployee,
    catalogSyncedAt,
    view,
    setView,
    items,
    setItems,
    scopeConfig,
    draftRef,
    isSaving,
    operationError,
    isRestoring,
    isReady: readyOwner.current === renderOwner,
    hasChanges: items.some((i) => i.physicalCount !== null),
    handleFinalize,
    flushLocalWrites,
    ...actions,
  };
};
