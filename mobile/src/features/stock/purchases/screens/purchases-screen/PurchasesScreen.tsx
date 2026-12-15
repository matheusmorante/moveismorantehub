import React from 'react';
import { ActivityIndicator, FlatList, RefreshControl, TouchableOpacity, View } from 'react-native';
import { MoreVertical } from 'lucide-react-native';
import { formatPurchaseNumber } from '../../../../../../../shared-utils/purchaseNumber';
import { PurchaseFormModal } from '../../modals/PurchaseFormModal';
import { PurchaseDetailsModal } from '../../modals/PurchaseDetailsModal';
import { PurchaseConfirmationModal } from '../../modals/PurchaseConfirmationModal';
import { styles } from './purchasesScreen.styles';
import { PurchaseCard } from './PurchaseCard';
import { PurchasesListStates } from './PurchasesListStates';
import { PurchasesScreenHeader } from './PurchasesScreenHeader';
import { PurchaseSupplierFilterModal } from './PurchaseSupplierFilterModal';
import { PurchaseStatusMenu } from './PurchaseStatusMenu';
import { PurchaseActionsMenuModal } from './PurchaseActionsMenuModal';
import { usePurchasesScreenState } from './usePurchasesScreenState';

interface Props {
  isDarkMode: boolean;
  onBack: () => void;
  renderHeader: (rightAction?: React.ReactNode) => React.ReactElement;
}

export const PurchasesScreen: React.FC<Props> = ({ isDarkMode, renderHeader }) => {
  const state = usePurchasesScreenState(isDarkMode);
  const {
    menuAnchor,
    search,
    setSearch,
    supplierId,
    setSupplierId,
    supplierName,
    setSupplierName,
    supplierModal,
    setSupplierModal,
    formVisible,
    setFormVisible,
    detailsVisible,
    setDetailsVisible,
    selected,
    setSelected,
    purchaseConfirmation,
    purchaseMenuPurchase,
    setPurchaseMenuPurchase,
    statusMenuPurchase,
    setStatusMenuPurchase,
    isConfirmingPurchaseAction,
    purchaseConfirmationError,
    isHeaderMenuOpen,
    setIsHeaderMenuOpen,
    headerMenuPosition,
    purchases,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    reload,
    canDeleteCancelled,
    canDiscardDrafts,
    canEditPurchase,
    colors,
    openHeaderMenu,
    handleStatusChange,
    closePurchaseConfirmation,
    confirmPurchaseAction,
    handlePurchaseMenuAction,
    openPurchaseMenu,
    openStatusMenu,
    statusOptions,
    selectPurchaseStatus,
  } = state;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <FlatList
        data={purchases}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View>
            {renderHeader(
              <View ref={menuAnchor} collapsable={false}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Mais ações de pedidos de compra"
                  accessibilityState={{ expanded: isHeaderMenuOpen }}
                  hitSlop={8}
                  style={styles.headerMenuButton}
                  onPress={openHeaderMenu}
                >
                  <MoreVertical size={20} color={colors.muted} />
                </TouchableOpacity>
              </View>
            )}
            <PurchasesScreenHeader
              colors={colors}
              search={search}
              onSearchChange={setSearch}
              supplierId={supplierId}
              supplierName={supplierName}
              onOpenSupplierModal={() => setSupplierModal(true)}
              onClearSupplier={() => {
                setSupplierId(undefined);
                setSupplierName('Todos os fornecedores');
              }}
            />
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={loading && purchases.length > 0}
            onRefresh={() => void reload()}
            tintColor="#2563eb"
          />
        }
        contentContainerStyle={styles.listContent}
        onEndReached={() => {
          if (hasMore) loadMore();
        }}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <PurchasesListStates
            loading={loading}
            error={error}
            hasFilter={Boolean(supplierId || search)}
            colors={colors}
            isDarkMode={isDarkMode}
            onRetry={() => void reload()}
          />
        }
        renderItem={({ item }) => (
          <PurchaseCard
            item={item}
            colors={colors}
            onPress={() => {
              setSelected(item);
              if (item.status === 'draft') {
                setDetailsVisible(false);
                setFormVisible(true);
              } else {
                setDetailsVisible(true);
              }
            }}
            onOpenMenu={() => openPurchaseMenu(item)}
            onOpenStatusMenu={() => openStatusMenu(item)}
          />
        )}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator size="small" color="#2563eb" style={{ padding: 16 }} />
          ) : null
        }
      />

      <PurchaseActionsMenuModal
        isDarkMode={isDarkMode}
        colors={colors}
        isHeaderMenuOpen={isHeaderMenuOpen}
        headerMenuPosition={headerMenuPosition}
        onCloseHeaderMenu={() => setIsHeaderMenuOpen(false)}
        onCreatePurchase={() => {
          setIsHeaderMenuOpen(false);
          setSelected(null);
          setFormVisible(true);
        }}
        purchaseMenuPurchase={purchaseMenuPurchase}
        onClosePurchaseMenu={() => setPurchaseMenuPurchase(null)}
        onPurchaseMenuAction={handlePurchaseMenuAction}
        canDiscardDrafts={canDiscardDrafts}
        canEditPurchase={canEditPurchase}
        canDeleteCancelled={canDeleteCancelled}
      />

      <PurchaseStatusMenu
        purchase={statusMenuPurchase}
        isDarkMode={isDarkMode}
        colors={colors}
        options={statusOptions}
        onClose={() => setStatusMenuPurchase(null)}
        onSelectStatus={selectPurchaseStatus}
      />
      <PurchaseFormModal
        visible={formVisible}
        isDarkMode={isDarkMode}
        purchase={selected}
        onClose={() => setFormVisible(false)}
        onSaved={() => void reload()}
      />
      <PurchaseDetailsModal
        visible={detailsVisible}
        isDarkMode={isDarkMode}
        purchase={selected}
        onClose={() => setDetailsVisible(false)}
        onEdit={() => {
          if (!selected || !canEditPurchase(selected)) return;
          setDetailsVisible(false);
          setFormVisible(true);
        }}
        onStatusChange={(status) => void handleStatusChange(status)}
      />
      <PurchaseSupplierFilterModal
        visible={supplierModal}
        colors={colors}
        onClose={() => setSupplierModal(false)}
        onSelectSupplier={(supplier) => {
          setSupplierId(supplier.id);
          setSupplierName(supplier.name);
          setSupplierModal(false);
        }}
      />
      <PurchaseConfirmationModal
        visible={Boolean(purchaseConfirmation)}
        isDarkMode={isDarkMode}
        title={purchaseConfirmation?.action === 'discardDraft'
          ? 'Descartar rascunho?'
          : purchaseConfirmation?.action === 'delete'
            ? 'Apagar pedido?'
            : 'Cancelar pedido?'}
        eyebrow={purchaseConfirmation?.action !== 'cancel' ? 'Ação permanente' : 'Confirme a ação'}
        description={purchaseConfirmation?.action === 'discardDraft'
          ? 'O pedido em rascunho será apagado.'
          : purchaseConfirmation?.action === 'delete'
            ? 'O pedido cancelado será removido. Os recebimentos já registrados serão mantidos, mas deixarão de ficar vinculados a ele.'
            : 'O pedido será marcado como cancelado. Se o estoque já foi processado, os movimentos vinculados serão estornados antes do cancelamento.'}
        orderReference={purchaseConfirmation
          ? `#${formatPurchaseNumber(purchaseConfirmation.purchase.purchaseNumber) || purchaseConfirmation.purchase.id.slice(0, 8).toUpperCase()}`
          : ''}
        confirmLabel={purchaseConfirmation?.action === 'discardDraft'
          ? 'Descartar rascunho'
          : purchaseConfirmation?.action === 'delete'
            ? 'Apagar pedido'
            : 'Cancelar pedido'}
        loadingLabel={purchaseConfirmation?.action === 'discardDraft'
          ? 'Descartando...'
          : purchaseConfirmation?.action === 'delete'
            ? 'Apagando...'
            : 'Cancelando...'}
        tone={purchaseConfirmation?.action !== 'cancel' ? 'danger' : 'warning'}
        isLoading={isConfirmingPurchaseAction}
        errorMessage={purchaseConfirmationError}
        onCancel={closePurchaseConfirmation}
        onConfirm={() => void confirmPurchaseAction()}
      />
    </View>
  );
};
