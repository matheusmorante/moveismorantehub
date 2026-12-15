import { useEffect, useMemo, useRef, useState } from 'react';
import { matchScannedProductItem } from '../../../../../utils/barcodeScannerUtils';
import { getPhysicalInventoryScanId } from '../../services/inventoryScanRules';
import {
  ensureOfflineInventoryCatalogSynced,
  findOfflineInventoryMatch,
  type OfflineInventoryMatch,
} from '../../services/offlineInventoryCatalog';
import type { InventoryScanFeedback } from '../../screens/InventoryScannerScreen';
import type { AuditItem } from '../../types/inventoryWorkflow.types';
import { sumInventoryCountedQuantities } from '../../../../../../../shared-utils/inventorySupplierStages';

const SCAN_ERROR_FEEDBACK_COOLDOWN_MS = 10_000;

interface UseInventoryOperationControllerParams {
  items: AuditItem[];
  scopeType?: string | null;
  hasStages?: boolean;
  onIncrementScannedItem: (id: string, labelId?: string) => Promise<number | null>;
  onResetSupplierStage?: (supplierName: string) => Promise<void>;
  onDiscardInventory?: () => Promise<boolean>;
}

export function useInventoryOperationController({
  items,
  scopeType,
  hasStages,
  onIncrementScannedItem,
  onResetSupplierStage,
  onDiscardInventory,
}: UseInventoryOperationControllerParams) {
  const [showScanner, setShowScanner] = useState(false);
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [showCancelStageConfirm, setShowCancelStageConfirm] = useState(false);
  const [isCancellingStage, setIsCancellingStage] = useState(false);
  const [cancelStageError, setCancelStageError] = useState('');
  const [showCancelInventoryConfirm, setShowCancelInventoryConfirm] = useState(false);
  const [isCancellingInventory, setIsCancellingInventory] = useState(false);
  const [cancelInventoryError, setCancelInventoryError] = useState('');
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const recentErrorFeedbackAtRef = useRef(new Map<string, number>());

  const isStageBased = Boolean(hasStages && (scopeType === 'full' || scopeType === 'supplier'));
  const isSupplierSpecific = isStageBased && scopeType === 'supplier';
  const activeItems = useMemo(() => {
    if (!isStageBased && scopeType !== 'general') return items;
    if (!activeStage) return scopeType === 'general' ? items : [];
    return items.filter((item) => (item.assignedSupplier || 'Sem fornecedor') === activeStage);
  }, [items, isStageBased, scopeType, activeStage]);
  const scannerItems =
    scopeType === 'general' && activeStage
      ? []
      : isStageBased
        ? activeStage
          ? activeItems
          : []
        : items;

  const isShowingStages = isStageBased && !activeStage;
  const isShowingSupplierSelection = isSupplierSpecific && !activeStage;
  const isShowingSupplierSummary = scopeType === 'general' && !activeStage;
  const countItems = isShowingStages ? items : activeItems;
  const countedItems = countItems.filter((i) => typeof i.physicalCount === 'number');
  const countedQuantityTotal = sumInventoryCountedQuantities(countItems);
  const hasIncompleteProduct = items.some((item) => !item.productId?.trim());

  useEffect(() => {
    if (!isSupplierSpecific || activeStage) return;
    const startedSuppliers = new Set(
      items
        .filter((item) => item.supplierStageStarted === true || typeof item.physicalCount === 'number')
        .map((item) => item.assignedSupplier || 'Sem fornecedor')
        .filter((supplier) => supplier !== 'Sem fornecedor')
    );
    if (startedSuppliers.size === 1) setActiveStage([...startedSuppliers][0]);
  }, [items, isSupplierSpecific, activeStage]);

  const withErrorFeedbackCooldown = (
    data: string,
    feedback: InventoryScanFeedback
  ): InventoryScanFeedback | undefined => {
    if (feedback.kind === 'success') return feedback;

    const feedbackKey = getPhysicalInventoryScanId(data) || data.trim();
    const now = Date.now();
    const lastShownAt = recentErrorFeedbackAtRef.current.get(feedbackKey);
    if (lastShownAt !== undefined && now - lastShownAt < SCAN_ERROR_FEEDBACK_COOLDOWN_MS)
      return undefined;

    for (const [key, shownAt] of recentErrorFeedbackAtRef.current) {
      if (now - shownAt >= SCAN_ERROR_FEEDBACK_COOLDOWN_MS)
        recentErrorFeedbackAtRef.current.delete(key);
    }
    recentErrorFeedbackAtRef.current.set(feedbackKey, now);
    return feedback;
  };

  const handleScan = async (data: string): Promise<InventoryScanFeedback | undefined> => {
    const findDirect = (source: AuditItem[]) =>
      source.find((i) => matchScannedProductItem(i, data));
    let item = findDirect(scannerItems);
    let otherSupplierItem = !item && activeStage ? findDirect(items) : undefined;

    let catalogItem: OfflineInventoryMatch | null = null;
    if (!item && !otherSupplierItem) {
      try {
        catalogItem = await findOfflineInventoryMatch(data);
        if (!catalogItem) {
          await ensureOfflineInventoryCatalogSynced();
          catalogItem = await findOfflineInventoryMatch(data);
        }
      } catch (error) {
        console.warn('[Inventory] Índice offline indisponível; usando os itens da sessão:', error);
      }
    }
    if (catalogItem) {
      const matchesCatalog = (candidate: AuditItem) =>
        String(candidate.variationId || '') === catalogItem.variationId ||
        (String(candidate.productId) === catalogItem.productId && !candidate.variationId);
      item = scannerItems.find(matchesCatalog);
      if (!item && activeStage) otherSupplierItem = items.find(matchesCatalog);
    }

    if (!item) {
      if (otherSupplierItem)
        return withErrorFeedbackCooldown(data, {
          kind: 'error',
          title: 'Produto de outro fornecedor',
          message: `Produto: ${otherSupplierItem.name}\nFornecedor: ${otherSupplierItem.assignedSupplier || 'Sem fornecedor'}\nNenhuma quantidade foi alterada. Volte à lista e inicie a etapa desse fornecedor.`,
        });
      return withErrorFeedbackCooldown(data, {
        kind: 'error',
        title: 'Produto não pertence a este inventário',
      });
    }

    try {
      const physicalLabelId = getPhysicalInventoryScanId(data);
      const nextCount = await onIncrementScannedItem(item.id, physicalLabelId);
      if (nextCount === null)
        return withErrorFeedbackCooldown(data, {
          kind: 'warning',
          title: 'Unidade física já contabilizada',
          message: item.name,
        });
      return withErrorFeedbackCooldown(data, {
        kind: 'success',
        title: item.name,
        sku: item.sku || item.code || item.barcode || '—',
        supplier: activeStage ? undefined : item.assignedSupplier || 'Sem fornecedor',
        quantity: nextCount,
        itemId: item.id,
        message:
          item.isActive === false
            ? `Produto desativado — ${nextCount} ${nextCount === 1 ? 'unidade encontrada' : 'unidades encontradas'}`
            : undefined,
      });
    } catch (error) {
      console.error('[Inventory] Falha ao salvar leitura:', error);
      return withErrorFeedbackCooldown(data, {
        kind: 'error',
        title: 'Falha ao salvar a contagem local',
        message: 'Verifique o armazenamento do aparelho antes de continuar.',
      });
    }
  };

  const confirmCancelStage = async () => {
    if (!activeStage || !onResetSupplierStage || isCancellingStage) return;
    setIsCancellingStage(true);
    setCancelStageError('');
    try {
      await onResetSupplierStage(activeStage);
      setShowScanner(false);
      setActiveStage(null);
      setShowCancelStageConfirm(false);
    } catch {
      setCancelStageError(
        'Não foi possível salvar o cancelamento. A etapa continua preservada; tente novamente.'
      );
    } finally {
      setIsCancellingStage(false);
    }
  };

  const confirmCancelInventory = async () => {
    if (!onDiscardInventory || isCancellingInventory) return;
    setIsCancellingInventory(true);
    setCancelInventoryError('');
    try {
      const discarded = await onDiscardInventory();
      if (!discarded) throw new Error('discard-not-confirmed');
      setShowCancelInventoryConfirm(false);
    } catch {
      setCancelInventoryError(
        'Não foi possível cancelar o inventário. Os dados foram preservados; tente novamente.'
      );
    } finally {
      setIsCancellingInventory(false);
    }
  };

  return {
    showScanner,
    setShowScanner,
    activeStage,
    setActiveStage,
    showCancelStageConfirm,
    setShowCancelStageConfirm,
    isCancellingStage,
    cancelStageError,
    setCancelStageError,
    showCancelInventoryConfirm,
    setShowCancelInventoryConfirm,
    isCancellingInventory,
    cancelInventoryError,
    setCancelInventoryError,
    focusIndex,
    setFocusIndex,
    isStageBased,
    isSupplierSpecific,
    activeItems,
    isShowingStages,
    isShowingSupplierSelection,
    isShowingSupplierSummary,
    countedItems,
    countedQuantityTotal,
    hasIncompleteProduct,
    handleScan,
    confirmCancelStage,
    confirmCancelInventory,
  };
}
