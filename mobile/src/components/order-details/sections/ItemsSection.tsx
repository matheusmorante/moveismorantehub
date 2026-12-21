import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { DollarSign, FileText, PackageCheck } from 'lucide-react-native';
import { SectionCard, SectionHeader } from './SectionCard';
import { MobileDrill } from '../../shared/MobileDrill';
import {
  resolveOrderItemHandling,
  splitThirdPartyAssemblerLabel,
} from '../../../../../shared-utils/orderItemPresentation';
import {
  operationItemAssembly,
  presentOperationCardItems,
} from '../../../../../shared-utils/orders/operationCardItems';

interface ItemsSectionProps {
  items: any[];
  total?: number;
  itemsSummary?: any;
  shippingValue?: number;
  dark?: boolean;
  handlingOptions?: any[];
  fallbackHandling?: unknown;
  isReturn?: boolean;
  assemblyKind?: keyof typeof operationItemAssembly;
}

export function ItemsSection({
  items,
  total,
  itemsSummary,
  shippingValue = 0,
  dark,
  handlingOptions = [],
  fallbackHandling,
  isReturn = false,
  assemblyKind,
}: ItemsSectionProps) {
  const { width } = useWindowDimensions();
  const isNarrow = width < 640;
  const operationItems = presentOperationCardItems(items || [], {
    handlingOptions,
    fallbackHandling,
    isReturn,
    assemblyKind,
  });
  const calculatedItemsSubtotal = (items || []).reduce((acc: number, item: any) => {
    const qty = Number(item.quantity || item.qty || 1);
    const unitPrice = Number(item.unitPrice || item.price || item.total || 0);
    return acc + unitPrice * qty;
  }, 0);

  const totalDiscount = Number(itemsSummary?.totalFixedDiscount || 0);
  const subtotal = Number(itemsSummary?.itemsSubtotal) || calculatedItemsSubtotal;
  const shipping = Number(shippingValue || 0);

  return (
    <>
      <SectionCard dark={dark}>
        <View style={styles.itemsHeader}>
          <SectionHeader
            dark={dark}
            icon={<FileText size={18} color="#7c3aed" />}
            title={`ITENS DO PEDIDO (${items?.length || 0})`}
          />
          <Text style={[styles.units, dark && styles.unitsDark]}>
            {operationItems.units} {operationItems.units === 1 ? 'unidade' : 'unidades'}
          </Text>
        </View>
        <View style={styles.itemsListContainer}>
          {(items || []).map((item: any, index: number) => {
            const row = operationItems.rows[index];
            const assembly = operationItemAssembly[row?.assembly || 'none'];
            const handlingType = resolveOrderItemHandling(item);
            const handlingLabelParts = splitThirdPartyAssemblerLabel(handlingType);
            const qty = Number(item.quantity || item.qty || 1);
            const unitPrice = Number(item.unitPrice || 0);
            const unitDiscount = Number(item.unitDiscount || 0);
            const discountType = item.discountType || 'fixed';

            let discountValue = 0;
            if (unitDiscount > 0 && unitPrice > 0) {
              discountValue =
                discountType === 'fixed' ? unitDiscount : (unitPrice * unitDiscount) / 100;
            }

            const finalTotalPrice = Number(item.total || item.price || item.unitPrice || 0);
            const finalUnitPrice = finalTotalPrice / qty;
            const hasDiscount =
              discountValue > 0 || (unitPrice > 0 && unitPrice > finalUnitPrice + 0.01);

            const displayFinalPrice = finalTotalPrice;
            const displayOriginalPrice = hasDiscount ? unitPrice * qty : finalTotalPrice;

            return (
              <View
                key={index}
                style={[
                  styles.itemCard,
                  isNarrow && styles.itemCardNarrow,
                  dark && styles.itemCardDark,
                ]}
              >
                <View style={[styles.assemblyBar, { backgroundColor: assembly.color }]} />
                <View style={styles.itemInfo}>
                  <View style={styles.primaryRow}>
                    <Text style={[styles.quantity, dark && styles.light]}>{qty}×</Text>
                    <View style={styles.itemDescription}>
                      <Text style={[styles.productName, dark && styles.light]}>
                        {row?.description || item.description}
                      </Text>
                      {!!row?.details && (
                        <Text style={[styles.itemDetails, dark && styles.itemDetailsDark]}>
                          {row.details}
                        </Text>
                      )}
                    </View>
                  </View>
                  {handlingType && (
                    <View style={styles.itemLabels}>
                      <View style={styles.handlingInline}>
                        <PackageCheck size={13} color={assembly.color} />
                        <Text style={[styles.handlingText, dark && styles.handlingTextDark]}>
                          {handlingLabelParts.before}
                          {handlingLabelParts.emphasized ? (
                            <Text style={styles.thirdPartyAssembler}>{handlingLabelParts.emphasized}</Text>
                          ) : null}
                          {handlingLabelParts.after}
                        </Text>
                      </View>
                    </View>
                  )}
                  {row?.assembly !== 'none' && row && (
                    <View style={styles.assemblyIcon}>
                      <MobileDrill size={14} color={assembly.color} />
                    </View>
                  )}
                </View>

                <View style={[styles.priceContainer, isNarrow && styles.priceContainerNarrow]}>
                  {hasDiscount && displayOriginalPrice > displayFinalPrice && (
                    <Text style={[styles.originalPrice, dark && styles.originalPriceDark]}>
                      R${' '}
                      {displayOriginalPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </Text>
                  )}
                  {displayFinalPrice > 0 && (
                    <Text style={styles.price}>
                      R$ {displayFinalPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
        <View style={[styles.legend, dark && styles.legendDark]}>
          {operationItems.legend.map((kind) => {
            const { label, color } = operationItemAssembly[kind];
            return (
              <View key={kind} style={styles.legendEntry}>
                {kind === 'none' ? (
                  <View style={[styles.legendDot, { backgroundColor: color }]} />
                ) : (
                  <MobileDrill size={13} color={color} />
                )}
                <Text style={[styles.legendText, dark && styles.legendTextDark]}>{label}</Text>
              </View>
            );
          })}
        </View>
      </SectionCard>

      {/* Resumo Financeiro Completo (idêntico ao ERP) */}
      <View style={[styles.financialCard, dark && styles.financialCardDark]}>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, dark && styles.summaryLabelDark]}>SUBTOTAL ITENS</Text>
          <Text style={[styles.summaryValue, dark && styles.light]}>
            R$ {subtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
        </View>

        {totalDiscount > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.discountLabel}>DESCONTO</Text>
            <Text style={styles.discountValue}>
              - R$ {totalDiscount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        )}

        {shipping > 0 && (
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, dark && styles.summaryLabelDark]}>FRETE / ENTREGA</Text>
            <Text style={[styles.summaryValue, dark && styles.light]}>
              R$ {shipping.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        )}

        <View style={[styles.divider, dark && styles.dividerDark]} />

        <View style={styles.totalRow}>
          <View style={styles.inline}>
            <DollarSign size={20} color="#2563eb" />
            <Text style={[styles.totalTitle, dark && styles.light]}>TOTAL DO PEDIDO</Text>
          </View>
          <Text style={styles.total}>
            R${' '}
            {Number(total || 0).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  light: { color: '#f8fafc' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  itemsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  units: { fontSize: 12, color: '#475569', fontVariant: ['tabular-nums'] },
  unitsDark: { color: '#cbd5e1' },
  itemsListContainer: { gap: 8, marginTop: 4 },
  itemCard: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingLeft: 22,
    paddingRight: 14,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemCardNarrow: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  itemCardDark: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
  },
  assemblyBar: { position: 'absolute', top: 8, bottom: 8, left: 8, width: 4, borderRadius: 2 },
  itemInfo: { flex: 1, minWidth: 0, gap: 5, position: 'relative', paddingRight: 20 },
  itemDescription: { flex: 1, minWidth: 0 },
  assemblyIcon: { position: 'absolute', top: 0, right: 0 },
  primaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    minWidth: 0,
  },
  quantity: {
    flexShrink: 0,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '900',
    color: '#334155',
  },
  productName: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemDetails: { fontSize: 12, lineHeight: 17, color: '#475569' },
  itemDetailsDark: { color: '#cbd5e1' },
  itemLabels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  handlingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    gap: 4,
  },
  handlingText: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 10,
    lineHeight: 14,
    color: '#64748b',
  },
  thirdPartyAssembler: { fontWeight: '900' },
  handlingTextDark: { color: '#94a3b8' },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
    paddingTop: 9,
    marginTop: 10,
  },
  legendDark: { borderColor: '#334155' },
  legendEntry: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendText: { fontSize: 11, flexShrink: 1, color: '#475569' },
  legendTextDark: { color: '#cbd5e1' },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  priceContainer: { alignItems: 'flex-end', justifyContent: 'center', gap: 1 },
  priceContainerNarrow: { alignItems: 'flex-start' },
  price: { fontSize: 13, fontWeight: '900', color: '#16a34a' },
  financialCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  financialCardDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  summaryLabelDark: {
    color: '#94a3b8',
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },
  discountLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: '#16a34a',
    letterSpacing: 0.5,
  },
  discountValue: {
    fontSize: 12,
    fontWeight: '900',
    color: '#16a34a',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 4,
  },
  dividerDark: {
    backgroundColor: '#334155',
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 },
  totalTitle: { fontSize: 13, fontWeight: '900', color: '#0f172a' },
  total: { fontSize: 18, fontWeight: '900', color: '#2563eb' },
  originalPrice: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  originalPriceDark: { color: '#64748b' },
});
