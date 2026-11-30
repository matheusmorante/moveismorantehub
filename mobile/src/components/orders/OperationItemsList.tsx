import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  OPERATION_ITEM_COLUMN_GAP,
  OPERATION_ITEM_COLUMN_WIDTH,
  operationItemAssembly,
  type OperationCardItems,
} from '../../../../shared-utils/orders/operationCardItems';
import { MobileDrill } from '../shared/MobileDrill';

export function OperationItemsList({
  content,
  title = 'Itens do pedido',
  dark = false,
  showHeader = true,
  showLegend = true,
  showAssemblyIndicators = true,
}: {
  content: OperationCardItems;
  title?: string;
  dark?: boolean;
  showHeader?: boolean;
  showLegend?: boolean;
  showAssemblyIndicators?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const { rows, units, legend } = content;
  if (!rows.length) return null;

  const gap = OPERATION_ITEM_COLUMN_GAP;
  const columns = Math.max(
    1,
    Math.min(rows.length, Math.floor((width + gap) / (OPERATION_ITEM_COLUMN_WIDTH + gap))),
  );
  const columnWidth = columns > 1 ? Math.floor((width - (columns - 1) * gap) / columns) : '100%' as const;
  const primary = dark ? styles.primaryDark : styles.primary;
  const secondary = dark ? styles.secondaryDark : styles.secondary;
  const unitsLabel = `${units} ${units === 1 ? 'unidade' : 'unidades'}`;

  return (
    <View style={[styles.panel, dark && styles.panelDark]}>
      {showHeader && (
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, primary]}>{title}</Text>
          <Text style={[styles.units, secondary]}>{unitsLabel}</Text>
        </View>
      )}

      <View
        style={styles.grid}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        {rows.map((row) => {
          const { label, color } = operationItemAssembly[row.assembly];
          return (
            <View
              key={row.key}
              accessible
              accessibilityLabel={[`${row.quantity}× ${row.description}`, row.details, label].filter(Boolean).join('. ')}
              style={[styles.row, { width: columnWidth }]}
            >
              {showAssemblyIndicators && (
                <View style={[styles.bar, { backgroundColor: color }]} />
              )}
              <Text style={[styles.quantity, primary]}>{row.quantity}×</Text>
              <View style={styles.itemText}>
                <Text style={[styles.description, primary]}>{row.description}</Text>
                {!!row.details && <Text style={[styles.details, secondary]}>{row.details}</Text>}
              </View>
              {showAssemblyIndicators && row.assembly !== 'none' && (
                <View style={styles.itemIcon}><MobileDrill size={14} color={color} /></View>
              )}
            </View>
          );
        })}
      </View>

      {showLegend && (
        <View style={[styles.legend, dark && styles.legendDark]}>
          {legend.map((kind) => {
            const { label, color } = operationItemAssembly[kind];
            return (
              <View key={kind} style={styles.legendEntry}>
                {kind === 'none'
                  ? <View style={[styles.dot, { backgroundColor: color }]} />
                  : <MobileDrill size={13} color={color} />}
                <Text style={[styles.legendText, secondary]}>{label}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { marginVertical: 6, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff', borderRadius: 14, padding: 10 },
  panelDark: { borderColor: '#334155', backgroundColor: '#0f172a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 4, marginBottom: 8 },
  title: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  units: { fontSize: 12, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: OPERATION_ITEM_COLUMN_GAP, rowGap: 6 },
  row: { position: 'relative', flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 10, paddingVertical: 3 },
  bar: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 4, borderRadius: 2 },
  quantity: { fontSize: 13, lineHeight: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  itemText: { flex: 1, minWidth: 0 },
  description: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  details: { fontSize: 12, lineHeight: 17 },
  itemIcon: { marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderColor: '#e2e8f0', paddingTop: 9, marginTop: 10 },
  legendDark: { borderColor: '#334155' },
  legendEntry: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendText: { fontSize: 11, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  primary: { color: '#0f172a' },
  primaryDark: { color: '#f1f5f9' },
  secondary: { color: '#475569' },
  secondaryDark: { color: '#cbd5e1' },
});
