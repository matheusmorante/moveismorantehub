import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { financialMonthKey, financialMonthLabel } from '../../../../../../shared-utils/financialMonths';

interface Props {
  selectedYear: number;
  selectedMonth: number;
  previousMonth: string | null;
  nextMonth: string | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onMonthChange: (year: number, month: number) => void;
  isDarkMode?: boolean;
}

export const MonthCarouselSelector: React.FC<Props> = ({
  selectedYear, selectedMonth, previousMonth, nextMonth, loading, error, onRetry, onMonthChange, isDarkMode = false,
}) => {
  const select = (month: string) => {
    const [year, number] = month.split('-').map(Number);
    onMonthChange(year, number);
  };
  const displayLabel = (month: string) => financialMonthLabel(month).replace(' ', '\n');
  const disabled = loading || error;
  const iconColor = isDarkMode ? '#94a3b8' : '#64748b';

  return (
    <View style={[styles.wrapper, isDarkMode && styles.containerDark]}>
      <View style={styles.container}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mês anterior" disabled={!previousMonth || disabled} onPress={() => previousMonth && select(previousMonth)} style={[styles.arrow, (!previousMonth || disabled) && styles.disabled]}>
          <ChevronLeft size={18} color={iconColor} />
        </TouchableOpacity>
        <View style={styles.side}>
          {previousMonth && <TouchableOpacity accessibilityRole="button" accessibilityLabel={financialMonthLabel(previousMonth)} disabled={disabled} onPress={() => select(previousMonth)}><Text numberOfLines={2} style={[styles.sideText, isDarkMode && styles.sideTextDark]}>{displayLabel(previousMonth)}</Text></TouchableOpacity>}
        </View>
        <View style={[styles.centerBadge, isDarkMode && styles.centerBadgeDark]}>
          <Text style={[styles.centerText, isDarkMode && styles.centerTextDark]} numberOfLines={2}>{displayLabel(financialMonthKey(selectedYear, selectedMonth))}</Text>
        </View>
        <View style={styles.side}>
          {nextMonth && <TouchableOpacity accessibilityRole="button" accessibilityLabel={financialMonthLabel(nextMonth)} disabled={disabled} onPress={() => select(nextMonth)}><Text numberOfLines={2} style={[styles.sideText, isDarkMode && styles.sideTextDark]}>{displayLabel(nextMonth)}</Text></TouchableOpacity>}
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximo mês" disabled={!nextMonth || disabled} onPress={() => nextMonth && select(nextMonth)} style={[styles.arrow, (!nextMonth || disabled) && styles.disabled]}>
          <ChevronRight size={18} color={iconColor} />
        </TouchableOpacity>
      </View>
      {error && <TouchableOpacity accessibilityRole="button" onPress={onRetry}><Text style={styles.error}>Não foi possível carregar os meses. Toque para tentar novamente.</Text></TouchableOpacity>}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, marginHorizontal: 12, marginVertical: 8 },
  containerDark: { backgroundColor: '#0f172a', borderColor: '#334155' },
  container: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  arrow: { padding: 6 },
  disabled: { opacity: 0.3 },
  side: { flex: 1, minWidth: 0, alignItems: 'center' },
  sideText: { fontSize: 11, fontWeight: '500', color: '#64748b', textAlign: 'center', textTransform: 'lowercase' },
  sideTextDark: { color: '#94a3b8' },
  centerBadge: { flex: 1, minWidth: 0, backgroundColor: '#f1f5f9', paddingHorizontal: 4, paddingVertical: 8, borderRadius: 8 },
  centerBadgeDark: { backgroundColor: '#1e293b' },
  centerText: { color: '#0f172a', fontSize: 12, fontWeight: '700', textAlign: 'center', textTransform: 'lowercase' },
  centerTextDark: { color: '#f8fafc' },
  error: { color: '#be123c', fontSize: 12, paddingHorizontal: 12, paddingBottom: 8 },
});
