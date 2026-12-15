import React from 'react';
import {
  View,
  Text,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { InventoryScannerScreen } from './InventoryScannerScreen';
import { InventoryStagesView } from '../components/inventory-stages/InventoryStagesView';
import { InventoryFocusMode } from '../components/InventoryFocusMode';
import { InventoryOperationHeader } from '../components/inventory-operation/InventoryOperationHeader';
import { InventoryOperationFilterBar } from '../components/inventory-operation/InventoryOperationFilterBar';
import { InventoryOperationItemCard } from '../components/inventory-operation/InventoryOperationItemCard';
import { InventoryOperationFooter } from '../components/inventory-operation/InventoryOperationFooter';
import { InventoryOperationConfirmModal } from '../components/inventory-operation/InventoryOperationConfirmModal';
import { useInventoryOperationController } from '../components/inventory-operation/useInventoryOperationController';
import { inventoryOperationContentStyles as styles } from '../components/inventory-operation/inventoryOperationContent.styles';
import type { AuditItem } from '../types/inventoryWorkflow.types';

interface Props {
  isDarkMode: boolean;
  inventoryId: string;
  inventoryName: string;
  items: AuditItem[];
  scopeType?: string | null;
  hasStages?: boolean;
  onUpdateCount: (id: string, count: number | null) => void;
  onIncrementScannedItem: (id: string, labelId?: string) => Promise<number | null>;
  onStartSupplierStage: (supplierName: string) => Promise<void>;
  onResetSupplierStage?: (supplierName: string) => Promise<void>;
  onDiscardInventory?: () => Promise<boolean>;
  onFlushLocalWrites: () => Promise<void>;
  onAddManualItem: () => void;
  onOpenProductSearch?: (itemId: string) => void;
  onReview: () => void;
  onCancel?: () => void;
}

export const InventoryOperationScreenContent: React.FC<Props> = ({
  isDarkMode,
  inventoryName,
  items,
  scopeType,
  hasStages,
  onUpdateCount,
  onIncrementScannedItem,
  onStartSupplierStage,
  onResetSupplierStage,
  onDiscardInventory,
  onFlushLocalWrites,
  onAddManualItem,
  onOpenProductSearch,
  onReview,
  onCancel,
}) => {
  const controller = useInventoryOperationController({
    items,
    scopeType,
    hasStages,
    onIncrementScannedItem,
    onResetSupplierStage,
    onDiscardInventory,
  });

  const bg = isDarkMode ? '#0f172a' : '#f8fafc';
  const muted = isDarkMode ? '#94a3b8' : '#64748b';
  const closeScannerWithFlush = () => {
    void onFlushLocalWrites()
      .then(() => controller.setShowScanner(false))
      .catch(() =>
        Alert.alert('Falha ao salvar', 'Aguarde a contagem ser gravada antes de sair.')
      );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <InventoryOperationHeader
        isDarkMode={isDarkMode}
        title={controller.activeStage || inventoryName}
        countedCount={controller.countedQuantityTotal}
        countLabel="quantidades contadas"
        onBack={
          controller.activeStage ? () => controller.setActiveStage(null) : onCancel || (() => {})
        }
        onOpenScanner={() => controller.setShowScanner(true)}
        showBackButton={!controller.isSupplierSpecific}
        showCount={!controller.isShowingSupplierSelection}
        showScanner={
          !controller.isShowingStages && !(scopeType === 'general' && controller.activeStage)
        }
        showStageActions={
          scopeType === 'full' && Boolean(controller.activeStage && onResetSupplierStage)
        }
        onRequestCancelInventory={
          scopeType === 'full' && Boolean(controller.activeStage)
            ? undefined
            : () => {
                controller.setCancelInventoryError('');
                controller.setShowCancelInventoryConfirm(true);
              }
        }
        onRequestCancelStage={() => {
          controller.setCancelStageError('');
          controller.setShowCancelStageConfirm(true);
        }}
      />

      {controller.isShowingStages || controller.isShowingSupplierSummary ? (
        <View style={{ flex: 1 }}>
          <InventoryStagesView
            items={items}
            isDarkMode={isDarkMode}
            variant={
              controller.isShowingSupplierSummary
                ? 'summary'
                : controller.isSupplierSpecific
                  ? 'selection'
                  : 'stages'
            }
            onSelectSupplier={
              controller.isShowingSupplierSummary ? controller.setActiveStage : undefined
            }
            onStartStage={
              controller.isShowingStages
                ? async (supplierName) => {
                    await onStartSupplierStage(supplierName);
                    controller.setActiveStage(supplierName);
                  }
                : undefined
            }
          />
        </View>
      ) : (
        <>
          {!controller.activeStage && (
            <InventoryOperationFilterBar
              isDarkMode={isDarkMode}
              scopeType={scopeType}
              onAddManualItem={onAddManualItem}
            />
          )}

          <FlatList
            data={controller.activeItems}
            keyExtractor={(i) => i.id}
            renderItem={({ item }) => (
              <InventoryOperationItemCard
                item={item}
                isDarkMode={isDarkMode}
                scopeType={scopeType}
                onUpdateCount={(it, count) => onUpdateCount(it.id, count)}
                onOpenProductSearch={onOpenProductSearch}
                onFocusItem={() => {
                  const idx = controller.activeItems.findIndex((i) => i.id === item.id);
                  if (idx >= 0) controller.setFocusIndex(idx);
                }}
              />
            )}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={{ color: muted, textAlign: 'center' }}>Nenhum item encontrado.</Text>
              </View>
            }
          />
        </>
      )}

      {(!controller.isSupplierSpecific || Boolean(controller.activeStage)) && (
        <InventoryOperationFooter
          isDarkMode={isDarkMode}
          activeStage={controller.activeStage}
          supplierSpecific={controller.isSupplierSpecific}
          supplierSelected={Boolean(controller.activeStage)}
          hasIncompleteProduct={controller.hasIncompleteProduct}
          onBack={
            controller.activeStage ? () => controller.setActiveStage(null) : onCancel || (() => {})
          }
          onReview={onReview}
        />
      )}

      <Modal
        visible={controller.showScanner}
        animationType="slide"
        onRequestClose={closeScannerWithFlush}
      >
        <InventoryScannerScreen
          isDarkMode={isDarkMode}
          countedCount={controller.countedQuantityTotal}
          onClose={closeScannerWithFlush}
          onScan={controller.handleScan}
          continuous
          title={controller.activeStage ? 'Etapa iniciada' : scopeType === 'product' ? inventoryName : ''}
          subtitle={
            controller.activeStage
              ? `Fornecedor: ${controller.activeStage}`
              : scopeType === 'product'
                ? 'Variações do produto'
                : undefined
          }
          inventoryLayout
          description={
            scopeType === 'general'
              ? 'Scanner geral: aceita todos os itens deste inventário, com ou sem fornecedor.'
              : scopeType === 'full' && controller.activeStage
                ? `Somente produtos de ${controller.activeStage}. Para outro fornecedor, volte à lista e inicie a etapa correspondente.`
                : 'Aponte para o QR Code da etiqueta'
          }
        />
      </Modal>

      <InventoryOperationConfirmModal
        visible={controller.showCancelStageConfirm}
        isDarkMode={isDarkMode}
        mutedColor={muted}
        title="Cancelar etapa?"
        description={`A contagem de ${controller.activeStage || 'este fornecedor'} será apagada e a etapa voltará para não iniciada. As outras etapas serão preservadas.`}
        errorMessage={controller.cancelStageError}
        cancelLabel="Voltar"
        confirmLabel="Cancelar etapa"
        confirmPendingLabel="Salvando…"
        isPending={controller.isCancellingStage}
        onRequestClose={() => {
          if (!controller.isCancellingStage) controller.setShowCancelStageConfirm(false);
        }}
        onConfirm={() => void controller.confirmCancelStage()}
      />

      <InventoryOperationConfirmModal
        visible={controller.showCancelInventoryConfirm}
        isDarkMode={isDarkMode}
        mutedColor={muted}
        title="Cancelar inventário?"
        description="Toda a contagem será descartada e você voltará à lista de tipos de inventário."
        errorMessage={controller.cancelInventoryError}
        cancelLabel="Continuar contando"
        confirmLabel="Cancelar inventário"
        confirmPendingLabel="Cancelando…"
        isPending={controller.isCancellingInventory}
        onRequestClose={() => {
          if (!controller.isCancellingInventory) controller.setShowCancelInventoryConfirm(false);
        }}
        onConfirm={() => void controller.confirmCancelInventory()}
      />

      <InventoryFocusMode
        visible={controller.focusIndex !== null}
        items={controller.activeItems}
        initialItemIndex={controller.focusIndex || 0}
        totalItemsCount={controller.activeItems.length}
        countedItemsCount={controller.countedItems.length}
        isDarkMode={isDarkMode}
        onClose={() => controller.setFocusIndex(null)}
        onUpdateCount={onUpdateCount}
      />
    </KeyboardAvoidingView>
  );
};
