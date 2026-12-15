import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Plus } from 'lucide-react-native';
import { usePurchaseItemReduceMotion } from './PurchaseOrderItems';
import type { PurchaseItemsSectionProps } from './purchaseItemsSection.types';
import { receiptItemsSectionStyles as styles } from './receiptItemsSection.styles';
import { ReceiptItemCard } from './receipt-items/ReceiptItemCard';

export const ReceiptItemsSection: React.FC<PurchaseItemsSectionProps> = ({
  items,
  discountPercent = '0',
  ipiPercent = '0',
  freightPercent = '0',
  onOpenProductPicker,
  onAddItemRow,
  onUpdateItem,
  onRemoveItem,
  colors,
  allowAdd = true,
  showEmptyAddButton = true,
  responsiveFieldRows = false,
  allowRemove = true,
  addDisabled = false,
  isDarkMode = false,
  receiptMode = false,
  simplifiedReceiptMode = false,
  showReceiptCostComposition = false,
  readOnly = false,
  selectedItemIndex = null,
}) => {
  const [expandedItemIndex, setExpandedItemIndex] = useState<number | null>(selectedItemIndex);
  const reduceMotion = usePurchaseItemReduceMotion();
  const previousItemCount = useRef(items.length);
  const canAdd = allowAdd && !readOnly;
  const canRemove = allowRemove && !readOnly;

  useEffect(() => {
    if (items.length === 0) {
      setExpandedItemIndex(null);
    } else if (items.length < previousItemCount.current) {
      setExpandedItemIndex((current) =>
        current !== null && current >= items.length ? items.length - 1 : current
      );
    }
    previousItemCount.current = items.length;
  }, [items.length]);

  const handleAddItemRow = () => {
    onAddItemRow();
  };

  const handleRemoveItem = (index: number) => {
    setExpandedItemIndex((current) => {
      if (current === null || current === index) return null;
      return current > index ? current - 1 : current;
    });
    onRemoveItem(index);
  };

  return (
    <View
      style={[
        styles.section,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Itens ({items.length})
        </Text>
        {canAdd && (
          <TouchableOpacity
            style={[styles.addButton, addDisabled && { opacity: 0.5 }]}
            onPress={handleAddItemRow}
            disabled={addDisabled}
          >
            <Plus size={16} color="#fff" />
            <Text style={styles.addButtonText}>Adicionar item</Text>
          </TouchableOpacity>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            Nenhum item adicionado ao pedido.
          </Text>
          {canAdd && addDisabled ? (
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              Selecione o fornecedor acima para liberar a inclusão de itens.
            </Text>
          ) : null}
          {canAdd && showEmptyAddButton && (
            <TouchableOpacity
              style={[styles.emptyAddButton, addDisabled && { opacity: 0.5 }]}
              onPress={handleAddItemRow}
              disabled={addDisabled}
            >
              <Plus size={15} color="#2563eb" />
              <Text style={styles.emptyAddButtonText}>Adicionar primeiro item</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        items.map((item, index) => (
          <ReceiptItemCard
            key={`${item.productId}-${item.variationId || index}`}
            item={item}
            index={index}
            isExpanded={expandedItemIndex === index}
            reduceMotion={reduceMotion}
            colors={colors}
            discountPercent={discountPercent}
            ipiPercent={ipiPercent}
            freightPercent={freightPercent}
            responsiveFieldRows={responsiveFieldRows}
            canRemove={canRemove}
            isDarkMode={isDarkMode}
            receiptMode={receiptMode}
            simplifiedReceiptMode={simplifiedReceiptMode}
            showReceiptCostComposition={showReceiptCostComposition}
            readOnly={readOnly}
            onToggleExpand={() =>
              setExpandedItemIndex(expandedItemIndex === index ? null : index)
            }
            onExpand={() => setExpandedItemIndex(index)}
            onOpenProductPicker={onOpenProductPicker}
            onUpdateItem={onUpdateItem}
            onRemoveItem={handleRemoveItem}
          />
        ))
      )}

      {/* Botão para adicionar mais itens quando a lista já tem elementos */}
      {items.length > 0 && canAdd && (
        <TouchableOpacity
          style={[
            styles.bottomAddButton,
            { borderColor: colors.border },
            addDisabled && { opacity: 0.5 },
          ]}
          onPress={onAddItemRow}
          disabled={addDisabled}
        >
          <Plus size={16} color="#2563eb" />
          <Text style={styles.bottomAddButtonText}>Adicionar outro item</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};
