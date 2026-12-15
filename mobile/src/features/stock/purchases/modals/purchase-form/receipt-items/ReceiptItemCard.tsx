import React from 'react';
import { View, Text, TouchableOpacity, Pressable } from 'react-native';
import { FormTextInput } from '../../../../../../components/shared/FormTextInput';
import { CurrencyInput } from '../../../../../../components/shared/CurrencyInput';
import type { MobilePurchaseItem } from '../../../mobilePurchaseService';
import { formatMoney, parseNumber } from '../../../hooks/usePurchaseForm';
import { AnimatedPurchaseItemDetails } from '../PurchaseOrderItems';
import type { PurchaseItemsSectionProps } from '../purchaseItemsSection.types';
import { receiptItemsSectionStyles as styles } from '../receiptItemsSection.styles';
import { computeReceiptItemSummary } from './receiptItemHelpers';
import {
  PurchaseOrderCostCompositionGrid,
  ReceiptCostCompositionGrid,
} from './ReceiptItemMetrics';
import {
  ReceiptItemProductSelector,
  ReceiptItemSummaryHeader,
} from './ReceiptItemHeaderAndProduct';

interface ReceiptItemCardProps {
  item: MobilePurchaseItem;
  index: number;
  isExpanded: boolean;
  reduceMotion: boolean;
  colors: PurchaseItemsSectionProps['colors'];
  discountPercent: string;
  ipiPercent: string;
  freightPercent: string;
  responsiveFieldRows: boolean;
  canRemove: boolean;
  isDarkMode: boolean;
  receiptMode: boolean;
  simplifiedReceiptMode: boolean;
  showReceiptCostComposition: boolean;
  readOnly: boolean;
  onToggleExpand: () => void;
  onExpand: () => void;
  onOpenProductPicker: (index: number) => void;
  onUpdateItem: (index: number, partial: Partial<MobilePurchaseItem>) => void;
  onRemoveItem: (index: number) => void;
}

export const ReceiptItemCard: React.FC<ReceiptItemCardProps> = ({
  item,
  index,
  isExpanded,
  reduceMotion,
  colors,
  discountPercent,
  ipiPercent,
  freightPercent,
  responsiveFieldRows,
  canRemove,
  isDarkMode,
  receiptMode,
  simplifiedReceiptMode,
  showReceiptCostComposition,
  readOnly,
  onToggleExpand,
  onExpand,
  onOpenProductPicker,
  onUpdateItem,
  onRemoveItem,
}) => {
  const {
    hasProduct,
    summaryProduct,
    itemCosts,
    receiptFreightUnit,
    receiptOtherExpensesUnit,
    itemTotal,
    summaryTotalCost,
  } = computeReceiptItemSummary(
    item,
    receiptMode,
    discountPercent,
    ipiPercent,
    freightPercent
  );

  return (
    <Pressable
      accessible={false}
      onPress={!isExpanded ? onExpand : undefined}
      style={[
        styles.item,
        {
          borderColor: hasProduct ? colors.border : '#2563eb',
          backgroundColor: colors.surface,
        },
      ]}
    >
      <ReceiptItemSummaryHeader
        item={item}
        summaryProduct={summaryProduct}
        summaryTotalCost={summaryTotalCost}
        isExpanded={isExpanded}
        simplifiedReceiptMode={simplifiedReceiptMode}
        colors={colors}
        onToggleExpand={onToggleExpand}
      />

      <AnimatedPurchaseItemDetails expanded={isExpanded} reduceMotion={reduceMotion}>
        <>
          <ReceiptItemProductSelector
            item={item}
            index={index}
            hasProduct={hasProduct}
            summaryProduct={summaryProduct}
            isDarkMode={isDarkMode}
            readOnly={readOnly}
            colors={colors}
            onOpenProductPicker={onOpenProductPicker}
          />

          {/* Quantidade e Custo Unitário diretamente no item */}
          <View style={[styles.row, responsiveFieldRows && styles.responsiveRow]}>
            <View style={[styles.half, responsiveFieldRows && styles.responsiveHalf]}>
              <Text style={[styles.label, { color: colors.muted }]}>Quantidade</Text>
              {readOnly ? (
                <View style={[styles.informationalValue, { backgroundColor: colors.bg }]}>
                  <Text style={[styles.informationalValueText, { color: colors.text }]}>
                    {item.quantity}
                  </Text>
                </View>
              ) : (
                <FormTextInput
                  value={String(item.quantity ?? '')}
                  accessibilityLabel={`Quantidade de ${item.description || 'item'}`}
                  onChangeText={(value) => onUpdateItem(index, { quantity: parseNumber(value) })}
                  keyboardType="decimal-pad"
                  placeholder="1"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      borderColor: colors.border,
                      backgroundColor: colors.bg,
                    },
                  ]}
                />
              )}
            </View>

            <View style={[styles.half, responsiveFieldRows && styles.responsiveHalf]}>
              <Text style={[styles.label, { color: colors.muted }]}>
                {receiptMode ? 'Custo unitário' : 'Custo base por unidade'}
              </Text>
              {readOnly ? (
                <View style={[styles.informationalValue, { backgroundColor: colors.bg }]}>
                  <Text style={[styles.informationalValueText, { color: colors.text }]}>
                    {formatMoney(Number(item.baseCost ?? item.unitCost ?? 0))}
                  </Text>
                </View>
              ) : (
                <CurrencyInput
                  value={Number(item.baseCost) || null}
                  accessibilityLabel={`${receiptMode ? 'Custo unitário' : 'Custo base por unidade'} de ${item.description || 'item'}`}
                  onChangeValue={(value) =>
                    onUpdateItem(index, { baseCost: value || 0, unitCost: value || 0 })
                  }
                  placeholder="0,00"
                  style={[styles.input, { borderColor: colors.border, backgroundColor: colors.bg }]}
                  color={colors.text}
                />
              )}
            </View>
          </View>

          <ReceiptCostCompositionGrid
            colors={colors}
            receiptMode={receiptMode}
            showReceiptCostComposition={showReceiptCostComposition}
            receiptFreightUnit={receiptFreightUnit}
            receiptOtherExpensesUnit={receiptOtherExpensesUnit}
          />

          {!receiptMode && !simplifiedReceiptMode && (
            <View style={styles.full}>
              <Text style={[styles.label, { color: colors.muted }]}>Desconto por unidade</Text>
              {readOnly ? (
                <View style={[styles.informationalValue, { backgroundColor: colors.bg }]}>
                  <Text style={[styles.informationalValueText, { color: colors.text }]}>
                    {formatMoney(Number(item.discountUnit || 0))}
                  </Text>
                </View>
              ) : (
                <CurrencyInput
                  value={Number(item.discountUnit || 0)}
                  onChangeValue={(value) =>
                    onUpdateItem(index, { discountUnit: Math.max(0, value || 0) })
                  }
                  placeholder="0,00"
                  accessibilityLabel={`Desconto por unidade de ${item.description || 'item'}`}
                  style={[styles.input, { borderColor: colors.border, backgroundColor: colors.bg }]}
                  color={colors.text}
                />
              )}
            </View>
          )}

          {itemCosts ? (
            <PurchaseOrderCostCompositionGrid
              colors={colors}
              isDarkMode={isDarkMode}
              itemCosts={itemCosts}
              itemTotal={itemTotal}
            />
          ) : receiptMode ? (
            <View style={styles.receiptItemFooter}>
              {canRemove && isExpanded && (
                <TouchableOpacity
                  onPress={(event) => {
                    event.stopPropagation();
                    onRemoveItem(index);
                  }}
                  style={styles.removeItemButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${item.description || 'item'}`}
                >
                  <Text style={styles.removeItemText}>Remover item</Text>
                </TouchableOpacity>
              )}
              <Text style={[styles.receiptItemTotal, { marginTop: 0, flexShrink: 1 }]}>
                {simplifiedReceiptMode ? 'Custo total' : 'Subtotal'}: {formatMoney(itemTotal)}
              </Text>
            </View>
          ) : (
            <Text style={styles.receiptItemTotal}>
              {simplifiedReceiptMode ? 'Custo total' : 'Subtotal'}: {formatMoney(itemTotal)}
            </Text>
          )}
        </>
      </AnimatedPurchaseItemDetails>
    </Pressable>
  );
};
