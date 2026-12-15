import React from 'react';
import { View, Text } from 'react-native';
import type { PurchaseItemsSectionProps } from '../purchaseItemsSection.types';
import { formatMoney } from '../../../hooks/usePurchaseForm';
import type { MobilePurchaseItemCostBreakdown } from '../../../hooks/useMobilePurchaseItems';
import { receiptItemsSectionStyles as styles } from '../receiptItemsSection.styles';

interface MetricCardProps {
  label: string;
  value: string;
  colors: PurchaseItemsSectionProps['colors'];
  valueColor?: string;
  highlightDark?: boolean;
  highlighted?: boolean;
}

const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  colors,
  valueColor,
  highlightDark = false,
  highlighted = false,
}) => (
  <View
    style={[
      styles.metricCard,
      highlighted
        ? {
            backgroundColor: highlightDark ? '#064e3b' : '#ecfdf5',
            borderColor: highlightDark ? '#047857' : '#a7f3d0',
          }
        : { backgroundColor: colors.bg, borderColor: colors.border },
    ]}
  >
    <Text
      style={[
        styles.metricLabel,
        {
          color: highlighted ? (highlightDark ? '#a7f3d0' : '#047857') : colors.muted,
        },
      ]}
    >
      {label}
    </Text>
    <Text
      style={[
        styles.metricValue,
        {
          color:
            valueColor ||
            (highlighted ? (highlightDark ? '#a7f3d0' : '#047857') : colors.text),
        },
      ]}
    >
      {value}
    </Text>
  </View>
);

interface ReceiptItemMetricsProps {
  colors: PurchaseItemsSectionProps['colors'];
  isDarkMode: boolean;
  receiptMode: boolean;
  showReceiptCostComposition: boolean;
  receiptFreightUnit: number;
  receiptOtherExpensesUnit: number;
  itemCosts: MobilePurchaseItemCostBreakdown | null;
  itemTotal: number;
}

export const ReceiptCostCompositionGrid: React.FC<
  Pick<
    ReceiptItemMetricsProps,
    'colors' | 'receiptMode' | 'showReceiptCostComposition' | 'receiptFreightUnit' | 'receiptOtherExpensesUnit'
  >
> = ({
  colors,
  receiptMode,
  showReceiptCostComposition,
  receiptFreightUnit,
  receiptOtherExpensesUnit,
}) => {
  if (!receiptMode || !showReceiptCostComposition) return null;
  return (
    <>
      <Text style={[styles.label, { color: colors.muted }]}>Composição do custo</Text>
      <View style={styles.metricsGrid}>
        <MetricCard
          label="Frete por unidade"
          value={formatMoney(receiptFreightUnit)}
          colors={colors}
        />
        <MetricCard
          label="Outras despesas por unidade"
          value={formatMoney(receiptOtherExpensesUnit)}
          colors={colors}
        />
      </View>
    </>
  );
};

export const PurchaseOrderCostCompositionGrid: React.FC<
  Pick<ReceiptItemMetricsProps, 'colors' | 'isDarkMode' | 'itemCosts' | 'itemTotal'>
> = ({ colors, isDarkMode, itemCosts, itemTotal }) => {
  if (!itemCosts) return null;
  return (
    <>
      <Text style={[styles.label, { color: colors.muted }]}>Composição e total</Text>
      <View style={styles.metricsGrid}>
        <MetricCard
          label="IPI por unidade"
          value={formatMoney(itemCosts.ipiValue)}
          colors={colors}
        />
        <MetricCard
          label="Frete por unidade"
          value={formatMoney(itemCosts.freightValue)}
          colors={colors}
        />
        <MetricCard
          label="Custo unitário final"
          value={formatMoney(itemCosts.unitCost)}
          colors={colors}
          valueColor="#059669"
        />
        <MetricCard
          label="Total do item"
          value={formatMoney(itemTotal)}
          colors={colors}
          highlighted
          highlightDark={isDarkMode}
        />
      </View>
    </>
  );
};
