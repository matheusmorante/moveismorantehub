import React, { useRef, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Calendar, ChevronDown, MoreVertical } from 'lucide-react-native';
import { useStockMoves } from '../hooks/useStockMoves';
import { styles } from './stockMovesStyles';
import type { StockProductSelection } from '../domain/stockMoveTypes';
import { StockMove } from '../../types/stock.types';
import { StockMoveCard, StockProductSearchFilter, StockBalanceBadge } from '../components';
import { StockPeriodModal } from '../modals';
import { FixedPageSlots } from '../../../../components/shared/FixedPageSlots';
import { ManualStockAdjustmentModal } from '../modals/ManualStockAdjustmentModal';
import { useAuth } from '../../../../contexts/AuthContext';

interface Props {
  isDarkMode: boolean;
  onBack: () => void;
  renderHeader: (rightAction?: React.ReactNode) => React.ReactElement;
}

type StockMoveListItem =
  | { type: 'MODULE_HEADER' | 'PAGE_HEADER' | 'EMPTY'; id: string }
  | { type: 'ERROR'; id: string; message: string }
  | { type: 'ITEM'; id: string; data: StockMove };

export const StockMovesScreen: React.FC<Props> = ({
  isDarkMode,
  onBack,
  renderHeader,
}) => {
  const { canUsePermission } = useAuth();
  const canManageStock = canUsePermission('manualStockMovement', ['manager', 'stockist']);
  const {
    moves,
    loading,
    error,
    isOnline,
    page,
    totalPages,
    goToPage,
    setProductId,
    setVariationId,
    currentStock,
    setCurrentStock,
    changePeriod,
    reload,
  } = useStockMoves();

  const listRef = useRef<FlatList<StockMoveListItem>>(null);

  // Estados de Período
  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('Este Mês');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Estado do Produto Selecionado
  const [selectedProductName, setSelectedProductName] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [showManualAdjustment, setShowManualAdjustment] = useState(false);
  const handleSelectProduct = (product: StockProductSelection) => {
    setProductId(product.id);
    setVariationId(product.variation_id);
    setSelectedProductName(product.variationName || product.name || 'Variação não identificada');
    if (product.stock !== undefined && product.stock !== null) {
      setCurrentStock(Number(product.stock));
    }
  };

  const handleClearProduct = () => {
    setProductId(undefined);
    setVariationId(undefined);
    setSelectedProductName('');
    setCurrentStock(null);
  };

  const handlePageChange = (nextPage: number) => {
    goToPage(nextPage - 1);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const PageHeader = () => (
    <View style={[styles.pageHeaderWrapper, isDarkMode && styles.pageHeaderWrapperDark]}>
      <View style={styles.pageHeader}>
        <TouchableOpacity
          style={[styles.periodBtn, isDarkMode && styles.periodBtnDark]}
          onPress={() => setShowPeriodModal(true)}
        >
          <View style={styles.periodBtnLeft}>
            <Calendar size={16} color={isDarkMode ? '#60a5fa' : '#3b82f6'} />
            <Text style={[styles.periodLabel, isDarkMode && styles.textMutedDark]}>Período:</Text>
          </View>
          <View style={[styles.periodValueWrapper, isDarkMode && styles.periodValueWrapperDark]}>
            <Text style={[styles.periodValue, isDarkMode && styles.textDark]}>
              {selectedPeriod}
            </Text>
            <ChevronDown size={14} color={isDarkMode ? '#94a3b8' : '#64748b'} />
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.filtersContainer}>
        <StockProductSearchFilter
          isDarkMode={isDarkMode}
          selectedProductName={selectedProductName}
          onSelectProduct={handleSelectProduct}
          onClearProduct={handleClearProduct}
        />
        {Boolean(selectedProductName) &&
          (!isOnline || loading || error ? (
            <View style={[styles.balanceNotice, isDarkMode && styles.balanceNoticeDark]}>
              <Text style={[styles.balanceNoticeText, isDarkMode && styles.balanceNoticeTextDark]}>
                {!isOnline
                  ? 'Saldo não atualizado sem conexão.'
                  : loading
                    ? 'Atualizando saldo...'
                    : 'Saldo não atualizado.'}
              </Text>
            </View>
          ) : (
            <StockBalanceBadge currentStock={currentStock} isDarkMode={isDarkMode} />
          ))}
      </View>
    </View>
  );

  const actionsMenu = canManageStock ? (
    <View style={{ position: 'relative', zIndex: 20 }}>
      <TouchableOpacity
        onPress={() => setShowActionsMenu((open) => !open)}
        accessibilityRole="button"
        accessibilityLabel="Mais opções de movimentações"
        accessibilityHint="Abre as ações disponíveis para movimentações"
        accessibilityState={{ expanded: showActionsMenu }}
        style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9' }}
      >
        <MoreVertical size={19} color={isDarkMode ? '#cbd5e1' : '#475569'} />
      </TouchableOpacity>
      {showActionsMenu ? (
        <View style={{ position: 'absolute', right: 0, top: 42, width: 210, zIndex: 30, borderRadius: 12, borderWidth: 1, borderColor: isDarkMode ? '#334155' : '#e2e8f0', backgroundColor: isDarkMode ? '#0f172a' : '#ffffff', padding: 5, elevation: 8 }}>
          <TouchableOpacity
            onPress={() => {
              if (!isOnline) return;
              setShowActionsMenu(false);
              setShowManualAdjustment(true);
            }}
            disabled={!isOnline}
            accessibilityRole="button"
            accessibilityLabel="Novo ajuste manual"
            accessibilityState={{ disabled: !isOnline }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, paddingVertical: 11, opacity: isOnline ? 1 : 0.5 }}
          >
            <Text style={{ color: isDarkMode ? '#93c5fd' : '#2563eb', fontSize: 16, fontWeight: '900' }}>±</Text>
            <Text style={{ color: isDarkMode ? '#e2e8f0' : '#334155', fontSize: 13, fontWeight: '700' }}>Novo ajuste manual</Text>
          </TouchableOpacity>
          {!isOnline ? <Text style={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 10, paddingHorizontal: 10, paddingBottom: 8 }}>Disponível quando houver conexão.</Text> : null}
        </View>
      ) : null}
    </View>
  ) : null;

  const data: StockMoveListItem[] = [
    { type: 'MODULE_HEADER', id: 'MODULE_HEADER' },
    { type: 'PAGE_HEADER', id: 'PAGE_HEADER' },
  ];
  if (error) data.push({ type: 'ERROR', id: 'ERROR', message: error });
  if (!error && !loading && moves.length === 0) data.push({ type: 'EMPTY', id: 'EMPTY' });
  data.push(...moves.map((move) => ({ type: 'ITEM' as const, id: move.id, data: move })));

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={(item) => item.id}
        stickyHeaderIndices={[0]}
        renderItem={({ item }) => {
          if (item.type === 'MODULE_HEADER') return renderHeader(actionsMenu);
          if (item.type === 'PAGE_HEADER') return <PageHeader />;
          if (item.type === 'ERROR')
            return (
              <View style={[styles.emptyState, isDarkMode && styles.emptyStateDark]}>
                <Text style={styles.errorTitle}>
                  {!isOnline
                    ? 'Movimentações indisponíveis sem conexão'
                    : 'Não foi possível carregar as movimentações'}
                </Text>
                <Text style={styles.errorMessage}>{item.message}</Text>
              </View>
            );
          if (item.type === 'EMPTY')
            return (
              <View style={[styles.emptyState, isDarkMode && styles.emptyStateDark]}>
                <Text style={[styles.emptyTitle, isDarkMode && styles.textDark]}>
                  Nenhuma movimentação encontrada
                </Text>
                <Text style={styles.emptyMessage}>
                  Não foram localizadas movimentações para os filtros selecionados.
                </Text>
              </View>
            );
          if (item.type !== 'ITEM') return null;
          return (
            <View style={styles.cardContainer}>
              <StockMoveCard
                move={item.data}
                isDarkMode={isDarkMode}
              />
            </View>
          );
        }}
        ListFooterComponent={isOnline ? (
          <View style={[styles.paginationContainer, isDarkMode && styles.paginationContainerDark]}>
            {loading ? (
              <ActivityIndicator size="small" color="#2563eb" />
            ) : (
              <View style={styles.paginationRow}>
                <FixedPageSlots
                  label="Paginação de movimentações de estoque"
                  currentPage={page + 1}
                  totalPages={Math.max(1, totalPages)}
                  onPageChange={handlePageChange}
                  dark={isDarkMode}
                />
              </View>
            )}
          </View>
        ) : null}
      />

      <StockPeriodModal
        visible={showPeriodModal}
        isDarkMode={isDarkMode}
        selectedPeriod={selectedPeriod}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onSelectPeriod={(p) => {
          setSelectedPeriod(p);
          changePeriod(p);
        }}
        onChangeCustomStartDate={setCustomStartDate}
        onChangeCustomEndDate={setCustomEndDate}
        onApplyCustomPeriod={(range) => {
          changePeriod('Personalizado', range);
        }}
        onClose={() => setShowPeriodModal(false)}
      />

      <ManualStockAdjustmentModal
        visible={showManualAdjustment}
        isDarkMode={isDarkMode}
        onClose={() => setShowManualAdjustment(false)}
        onSaved={() => reload()}
      />

    </View>
  );
};
