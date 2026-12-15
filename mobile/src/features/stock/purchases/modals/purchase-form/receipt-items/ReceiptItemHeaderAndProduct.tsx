import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Check, Search, ChevronDown } from 'lucide-react-native';
import type { MobilePurchaseItem } from '../../../mobilePurchaseService';
import type { PurchaseItemsSectionProps } from '../purchaseItemsSection.types';
import { receiptItemsSectionStyles as styles } from '../receiptItemsSection.styles';

interface ReceiptItemHeaderAndProductProps {
  item: MobilePurchaseItem;
  index: number;
  hasProduct: boolean;
  summaryProduct: string;
  summaryTotalCost: string;
  isExpanded: boolean;
  isDarkMode: boolean;
  readOnly: boolean;
  simplifiedReceiptMode: boolean;
  colors: PurchaseItemsSectionProps['colors'];
  onToggleExpand: () => void;
  onOpenProductPicker: (index: number) => void;
}

export const ReceiptItemSummaryHeader: React.FC<
  Pick<
    ReceiptItemHeaderAndProductProps,
    | 'item'
    | 'summaryProduct'
    | 'summaryTotalCost'
    | 'isExpanded'
    | 'simplifiedReceiptMode'
    | 'colors'
    | 'onToggleExpand'
  >
> = ({
  item,
  summaryProduct,
  summaryTotalCost,
  isExpanded,
  simplifiedReceiptMode,
  colors,
  onToggleExpand,
}) => (
  <View style={styles.itemHeader}>
    <TouchableOpacity
      style={[
        styles.itemSummary,
        isExpanded ? styles.itemSummaryExpanded : styles.itemSummaryCollapsed,
      ]}
      onPress={onToggleExpand}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={
        isExpanded
          ? `Recolher item ${summaryProduct}`
          : `Expandir ${summaryProduct}, quantidade ${item.quantity} un, custo total ${summaryTotalCost}`
      }
      accessibilityState={{ expanded: isExpanded }}
    >
      {!isExpanded && (
        <Text style={[styles.itemName, { color: colors.text }]}>{summaryProduct}</Text>
      )}
      {!isExpanded && (
        <View style={styles.itemSummaryMetaRow}>
          <Text style={[styles.itemSummaryMeta, { color: colors.muted }]} numberOfLines={1}>
            {item.quantity} un
          </Text>
          <Text style={[styles.itemSummaryTotal, { color: colors.text }]} numberOfLines={1}>
            {simplifiedReceiptMode ? summaryTotalCost : `Total ${summaryTotalCost}`}
          </Text>
          <ChevronDown size={24} color={colors.muted} />
        </View>
      )}
      {isExpanded && (
        <View style={styles.collapseAction}>
          <Text style={[styles.collapseActionText, { color: colors.muted }]}>
            Recolher item
          </Text>
          <ChevronDown
            size={24}
            color={colors.muted}
            style={{ transform: [{ rotate: '180deg' }] }}
          />
        </View>
      )}
    </TouchableOpacity>
  </View>
);

export const ReceiptItemProductSelector: React.FC<
  Pick<
    ReceiptItemHeaderAndProductProps,
    'item' | 'index' | 'hasProduct' | 'summaryProduct' | 'isDarkMode' | 'readOnly' | 'colors' | 'onOpenProductPicker'
  >
> = ({
  item,
  index,
  hasProduct,
  summaryProduct,
  isDarkMode,
  readOnly,
  colors,
  onOpenProductPicker,
}) => {
  if (readOnly) {
    return (
      <View style={[styles.productInfo, { backgroundColor: colors.bg }]}>
        <Text style={[styles.productInfoText, { color: colors.text }]}>{summaryProduct}</Text>
      </View>
    );
  }
  if (hasProduct) {
    return (
      <TouchableOpacity
        style={[
          styles.productSearchTrigger,
          styles.productSearchTriggerSelected,
          {
            backgroundColor: colors.bg,
            borderBottomColor: isDarkMode ? '#4ade80' : '#10b981',
          },
        ]}
        onPress={() => onOpenProductPicker(index)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Alterar produto: ${item.description}`}
      >
        <Text
          style={[
            styles.productSearchTriggerText,
            {
              color: colors.text,
              flex: 1,
              minWidth: 0,
              flexShrink: 1,
              fontWeight: '900',
            },
          ]}
        >
          {item.description}
        </Text>
        <Check size={16} color={isDarkMode ? '#4ade80' : '#15803d'} />
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      style={[
        styles.productSearchTrigger,
        {
          backgroundColor: colors.bg,
          borderColor: '#2563eb',
        },
      ]}
      onPress={() => onOpenProductPicker(index)}
      activeOpacity={0.7}
    >
      <Search size={16} color="#2563eb" />
      <Text style={styles.productSearchTriggerText}>Buscar produto...</Text>
    </TouchableOpacity>
  );
};
