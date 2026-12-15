import React, { useEffect, useMemo, useState } from 'react';
import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import { sumInventoryCountedQuantities } from '../../../../../../../shared-utils/inventorySupplierStages';
import type { AuditItem } from '../types/inventoryAudit.types';
import type { InventoryScopeType } from '../types/inventoryScope.types';
import { InventoryManualMode } from './InventoryManualMode';
import { InventoryOperationHeader } from './InventoryOperationHeader';
import InventoryScannerModal from './InventoryScannerModal';
import { InventoryStagesView } from './InventoryStagesView';
import { InventoryOperationBottomBar } from './operation-screen/InventoryOperationBottomBar';
import {
  InventoryOperationConfirmDialogs,
  InventoryStageActionsMenu,
} from './operation-screen/InventoryOperationDialogsAndMenus';
import { useInventoryOperationScanner } from './operation-screen/useInventoryOperationScanner';

interface InventoryOperationScreenProps {
  readonly items: AuditItem[];
  readonly hasStages?: boolean;
  readonly inventoryName: string;
  readonly scopeType?: InventoryScopeType | null;
  readonly onUpdateCount: (id: string, count: number | null) => void;
  readonly onIncrementScannedItem: (id: string, labelId?: string) => Promise<number | null>;
  readonly onStartSupplierStage: (supplierName: string) => Promise<void>;
  readonly onResetSupplierStage?: (supplierName: string) => Promise<void>;
  readonly onDiscardInventory?: () => Promise<boolean>;
  readonly onAddManualItem: () => void;
  readonly onUpdateItemProduct?: (itemId: string, product: Product, variation?: Variation) => void;
  readonly onReview: () => void;
  readonly onClose?: () => void;
}

/** Tela operacional da auditoria de inventário (contagem manual, etapas por fornecedor e scanner). */
export const InventoryOperationScreen: React.FC<InventoryOperationScreenProps> = ({
  items,
  hasStages,
  inventoryName,
  scopeType,
  onUpdateCount,
  onIncrementScannedItem,
  onStartSupplierStage,
  onResetSupplierStage,
  onDiscardInventory,
  onAddManualItem,
  onUpdateItemProduct,
  onReview,
  onClose,
}) => {
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [isStageMenuOpen, setIsStageMenuOpen] = useState(false);
  const [isCancelStageConfirmOpen, setIsCancelStageConfirmOpen] = useState(false);
  const [isCancellingStage, setIsCancellingStage] = useState(false);
  const [isCancelInventoryConfirmOpen, setIsCancelInventoryConfirmOpen] = useState(false);
  const [isCancellingInventory, setIsCancellingInventory] = useState(false);
  const [cancelInventoryError, setCancelInventoryError] = useState('');
  const [stageActionError, setStageActionError] = useState('');

  const activeItems = useMemo(() => {
    if (!hasStages && scopeType !== 'general') return items;
    if (!activeStage) return scopeType === 'general' ? items : [];
    return items.filter((item) => (item.assignedSupplier || 'Sem fornecedor') === activeStage);
  }, [items, hasStages, scopeType, activeStage]);

  const supplierItems = useMemo(
    () => items.filter((item) => (item.assignedSupplier || 'Sem fornecedor') !== 'Sem fornecedor'),
    [items]
  );

  const scannerItems = hasStages
    ? activeStage
      ? activeItems
      : []
    : scopeType === 'general' && activeStage
      ? []
      : items;

  const isShowingStages = hasStages && !activeStage;
  const isSupplierSpecific = Boolean(hasStages && scopeType === 'supplier');
  const isShowingSupplierSelection = isSupplierSpecific && !activeStage;
  const isShowingSupplierSummary = scopeType === 'general' && !activeStage;
  const countItems = isShowingStages || isShowingSupplierSummary ? items : activeItems;
  const countedQuantityTotal = sumInventoryCountedQuantities(countItems);
  const isCustom = scopeType === 'custom';
  const hasIncompleteItems = items.some((item) => !item.productId?.trim());
  const isSupplierScanner = Boolean(hasStages && activeStage);

  const scanner = useInventoryOperationScanner({
    scannerItems,
    supplierItems,
    isSupplierScanner,
    hasStages,
    onIncrementScannedItem,
  });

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

  const cancelActiveStage = async () => {
    if (!activeStage || !onResetSupplierStage || isCancellingStage) return;
    setIsCancellingStage(true);
    setStageActionError('');
    try {
      await onResetSupplierStage(activeStage);
      scanner.closeScanner();
      setActiveStage(null);
      setIsStageMenuOpen(false);
    } catch {
      setStageActionError('Não foi possível cancelar a etapa. A contagem foi preservada; tente novamente.');
    } finally {
      setIsCancellingStage(false);
    }
  };

  const requestCancelInventory = () => {
    setCancelInventoryError('');
    setIsCancelInventoryConfirmOpen(true);
  };

  const cancelInventory = async () => {
    if (!onDiscardInventory || isCancellingInventory) return;
    setIsCancellingInventory(true);
    setCancelInventoryError('');
    try {
      const discarded = await onDiscardInventory();
      if (!discarded) throw new Error('discard-not-confirmed');
      setIsCancelInventoryConfirmOpen(false);
    } catch {
      setCancelInventoryError('Não foi possível cancelar o inventário. Os dados foram preservados; tente novamente.');
    } finally {
      setIsCancellingInventory(false);
    }
  };

  const scannerButton =
    (!isShowingStages || isShowingSupplierSummary) && !(scopeType === 'general' && activeStage) ? (
      <button
        type="button"
        onClick={scanner.openScanner}
        className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 active:scale-95"
        title={activeStage ? `Escanear produtos de ${activeStage}` : scopeType === 'general' ? 'Scanner Geral' : 'Escanear itens selecionados'}
        aria-label={activeStage ? 'Escanear fornecedor atual' : scopeType === 'general' ? 'Scanner Geral' : 'Escanear itens selecionados'}
      >
        <i className="bi bi-qr-code-scan text-lg" aria-hidden="true" />
        {activeStage ? 'Escanear este fornecedor' : scopeType === 'general' ? 'Scanner Geral' : 'Escanear itens selecionados'}
      </button>
    ) : null;

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-900">
      <InventoryOperationHeader
        items={countItems}
        title={activeStage ? `${inventoryName} - ${activeStage}` : inventoryName}
        showCount={!isShowingSupplierSelection}
        count={countedQuantityTotal}
        countLabel="quantidades contadas"
        onClose={!isSupplierSpecific && !activeStage ? onClose : undefined}
        onRequestCancelInventory={
          scopeType === 'full' && hasStages && activeStage && onResetSupplierStage ? undefined : requestCancelInventory
        }
      />

      <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-6">
        <div className="max-w-5xl mx-auto space-y-6 h-full">
          {!isShowingSupplierSummary && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex shrink-0 items-center justify-end gap-2">
                {scannerButton}
                {scopeType === 'full' && hasStages && activeStage && onResetSupplierStage && (
                  <InventoryStageActionsMenu
                    activeStage={activeStage}
                    isOpen={isStageMenuOpen}
                    onToggle={() => setIsStageMenuOpen((open) => !open)}
                    onClose={() => setIsStageMenuOpen(false)}
                    onRequestCancelStage={() => {
                      setIsStageMenuOpen(false);
                      setStageActionError('');
                      setIsCancelStageConfirmOpen(true);
                    }}
                    onRequestCancelInventory={() => {
                      setIsStageMenuOpen(false);
                      requestCancelInventory();
                    }}
                  />
                )}
              </div>
            </div>
          )}
          {stageActionError && (
            <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {stageActionError}
            </p>
          )}

          {isCustom && !isShowingStages && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onAddManualItem}
                className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-sm shadow-sm transition-colors active:scale-95"
              >
                <i className="bi bi-plus-lg" />
                Adicionar Item
              </button>
            </div>
          )}

          {isShowingStages || isShowingSupplierSummary ? (
            <InventoryStagesView
              items={items}
              variant={isShowingSupplierSummary ? 'summary' : isSupplierSpecific ? 'selection' : 'stages'}
              onSelectSupplier={isShowingSupplierSummary ? setActiveStage : undefined}
              summaryAction={isShowingSupplierSummary ? scannerButton : undefined}
              onStartStage={
                isShowingStages
                  ? async (supplierName) => {
                      await onStartSupplierStage(supplierName);
                      setActiveStage(supplierName);
                    }
                  : undefined
              }
            />
          ) : (
            <InventoryManualMode
              items={activeItems}
              onUpdateCount={onUpdateCount}
              isCustom={scopeType === 'custom'}
              onUpdateItemProduct={onUpdateItemProduct}
            />
          )}
        </div>
      </div>

      <InventoryOperationBottomBar
        showSupplierSpecificEmptyFooter={Boolean(isSupplierSpecific && !activeStage)}
        showBackButton={Boolean(!isSupplierSpecific && activeStage)}
        showReviewButton={!isSupplierSpecific || Boolean(activeStage)}
        hasIncompleteItems={hasIncompleteItems}
        onBackStage={() => {
          setIsStageMenuOpen(false);
          setActiveStage(null);
        }}
        onRequestCancelInventory={requestCancelInventory}
        onReview={onReview}
      />

      <InventoryScannerModal
        isOpen={scanner.isQrScannerOpen}
        onClose={scanner.closeScanner}
        onScan={scanner.handleScannerRead}
        title={isSupplierScanner ? 'Etapa iniciada' : scopeType === 'product' ? 'Produto selecionado' : 'Contagem geral'}
        subtitle={isSupplierScanner ? `Fornecedor: ${activeStage}` : scopeType === 'product' ? inventoryName : 'Aceita qualquer item deste inventário'}
        isScanProcessing={scanner.isScanProcessing}
        isSupplierScanner={isSupplierScanner}
        lastRead={scanner.lastRead}
        scanFeedback={scanner.scanFeedback}
        countedQuantityTotal={countedQuantityTotal}
      />

      <InventoryOperationConfirmDialogs
        activeStage={activeStage}
        isCancelStageConfirmOpen={isCancelStageConfirmOpen}
        isCancellingStage={isCancellingStage}
        onCloseCancelStage={() => setIsCancelStageConfirmOpen(false)}
        onConfirmCancelStage={() => { void cancelActiveStage(); }}
        isCancelInventoryConfirmOpen={isCancelInventoryConfirmOpen}
        isCancellingInventory={isCancellingInventory}
        cancelInventoryError={cancelInventoryError}
        onCloseCancelInventory={() => setIsCancelInventoryConfirmOpen(false)}
        onConfirmCancelInventory={() => { void cancelInventory(); }}
      />
    </div>
  );
};

export default InventoryOperationScreen;
