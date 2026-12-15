import { useEffect, useRef, useState } from 'react';
import { matchScannedProductItem } from '@/pages/utils/shared/barcodeScannerUtils';
import type { AuditItem } from '../../types/inventoryAudit.types';
import { getPhysicalInventoryScanId } from '../../services/inventoryScanRules';
import {
  ensureOfflineInventoryCatalogSynced,
  findOfflineInventoryMatch,
} from '../../services/offlineInventoryCatalog';
import type { OfflineInventoryMatch } from '../../types/offlineInventoryCatalog.types';
import type { InventoryScanFeedback, InventoryScanRead } from '../InventoryScannerModal';
import { playInventoryCountBeep, prepareInventoryAudio } from '../inventoryScanAudio';

const SCAN_ERROR_FEEDBACK_COOLDOWN_MS = 10_000;

interface UseInventoryOperationScannerParams {
  scannerItems: AuditItem[];
  supplierItems: AuditItem[];
  isSupplierScanner: boolean;
  hasStages?: boolean;
  onIncrementScannedItem: (id: string, labelId?: string) => Promise<number | null>;
}

/** Encapsula estado do leitor QR/código de barras, cache offline e feedback de leitura no inventário. */
export function useInventoryOperationScanner({
  scannerItems,
  supplierItems,
  isSupplierScanner,
  hasStages,
  onIncrementScannedItem,
}: UseInventoryOperationScannerParams) {
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [isScanProcessing, setIsScanProcessing] = useState(false);
  const [lastRead, setLastRead] = useState<InventoryScanRead | null>(null);
  const [scanFeedback, setScanFeedback] = useState<InventoryScanFeedback | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recentErrorFeedbackAtRef = useRef(new Map<string, number>());
  const activeScansRef = useRef(0);

  useEffect(
    () => () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    },
    []
  );

  const openScanner = () => {
    setLastRead(null);
    setScanFeedback(null);
    prepareInventoryAudio();
    setIsQrScannerOpen(true);
  };

  const closeScanner = () => setIsQrScannerOpen(false);

  const showErrorFeedback = (rawCode: string, title: string, detail?: string) => {
    const feedbackKey = getPhysicalInventoryScanId(rawCode) || rawCode.trim();
    const now = Date.now();
    const lastShownAt = recentErrorFeedbackAtRef.current.get(feedbackKey);
    if (lastShownAt !== undefined && now - lastShownAt < SCAN_ERROR_FEEDBACK_COOLDOWN_MS) return;

    for (const [key, shownAt] of recentErrorFeedbackAtRef.current) {
      if (now - shownAt >= SCAN_ERROR_FEEDBACK_COOLDOWN_MS) {
        recentErrorFeedbackAtRef.current.delete(key);
      }
    }
    recentErrorFeedbackAtRef.current.set(feedbackKey, now);
    setLastRead(null);
    setScanFeedback({ type: 'error', title, detail });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setScanFeedback(null), 2200);
  };

  const handleQrScan = async (rawCode: string) => {
    let directScopedItem = scannerItems.find((candidate) =>
      matchScannedProductItem(candidate, rawCode)
    );
    let directOtherItem =
      !directScopedItem && isSupplierScanner
        ? supplierItems.find((candidate) => matchScannedProductItem(candidate, rawCode))
        : undefined;

    if (!directScopedItem && !directOtherItem) {
      try {
        await ensureOfflineInventoryCatalogSynced();
      } catch (error) {
        console.warn('[Inventory] Índice offline indisponível; usando os itens da sessão:', error);
      }
    }

    let catalogItem: OfflineInventoryMatch | null = null;
    if (!directScopedItem && !directOtherItem) {
      try {
        catalogItem = await findOfflineInventoryMatch(rawCode);
      } catch (error) {
        console.warn('[Inventory] Falha ao consultar índice offline:', error);
      }
    }

    if (catalogItem) {
      const matchesCatalog = (candidate: AuditItem) =>
        String(candidate.variationId || '') === catalogItem.variationId ||
        (String(candidate.productId) === catalogItem.productId && !candidate.variationId);
      directScopedItem = scannerItems.find(matchesCatalog);
      if (!directScopedItem && isSupplierScanner) {
        directOtherItem = supplierItems.find(matchesCatalog);
      }
    }

    if (!directScopedItem) {
      if (directOtherItem) {
        showErrorFeedback(
          rawCode,
          'Produto de outro fornecedor',
          `Produto: ${directOtherItem.name} · Fornecedor: ${directOtherItem.assignedSupplier || 'Sem fornecedor'}. Nenhuma quantidade foi alterada. Volte à lista e inicie a etapa desse fornecedor.`
        );
        return;
      }
      showErrorFeedback(
        rawCode,
        hasStages
          ? 'Produto não pertence às etapas deste inventário'
          : 'Produto não pertence a este inventário'
      );
      return;
    }

    try {
      const physicalLabelId = getPhysicalInventoryScanId(rawCode);
      const nextCount = await onIncrementScannedItem(directScopedItem.id, physicalLabelId);
      if (nextCount === null) {
        showErrorFeedback(rawCode, 'Unidade física já contabilizada', directScopedItem.name);
        return;
      }
      playInventoryCountBeep();
      setLastRead({ item: directScopedItem, quantity: nextCount });
      setScanFeedback(null);
      if (navigator.vibrate) navigator.vibrate(80);
    } catch {
      showErrorFeedback(
        rawCode,
        'Falha ao salvar a contagem local',
        'Verifique o armazenamento do navegador antes de continuar.'
      );
    }
  };

  const handleScannerRead = (code: string) => {
    activeScansRef.current += 1;
    setIsScanProcessing(true);
    return handleQrScan(code).finally(() => {
      activeScansRef.current = Math.max(0, activeScansRef.current - 1);
      setIsScanProcessing(activeScansRef.current > 0);
    });
  };

  return {
    isQrScannerOpen,
    isScanProcessing,
    lastRead,
    scanFeedback,
    openScanner,
    closeScanner,
    handleScannerRead,
  };
}
