import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, List, Map } from 'lucide-react-native';
import { todayDeliveriesStyles as styles } from './todayDeliveriesStyles';

interface TodayDeliveriesTopBarProps {
  topInset: number;
  isDarkMode: boolean;
  totalStops: number;
  viewMode: 'map' | 'list';
  onChangeViewMode: (mode: 'map' | 'list') => void;
  onBack?: () => void;
}

/** Barra superior da tela de Entregas de Hoje com título, contagem de paradas e alternância Mapa/Lista. */
export const TodayDeliveriesTopBar: React.FC<TodayDeliveriesTopBarProps> = ({
  topInset,
  isDarkMode,
  totalStops,
  viewMode,
  onChangeViewMode,
  onBack,
}) => (
  <View style={[styles.topBar, { paddingTop: topInset }, isDarkMode && styles.topBarDark]}>
    <View style={styles.topRow}>
      {onBack && (
        <TouchableOpacity
          onPress={onBack}
          style={[styles.iconBtn, isDarkMode && styles.iconBtnDark]}
        >
          <ArrowLeft size={18} color={isDarkMode ? '#cbd5e1' : '#475569'} />
        </TouchableOpacity>
      )}

      <View style={{ flex: 1 }}>
        <Text style={[styles.screenTitle, isDarkMode && styles.textLight]}>
          Entregas de Hoje
        </Text>
        <Text style={[styles.screenSubtitle, isDarkMode && styles.textMuted]}>
          {totalStops} {totalStops === 1 ? 'parada programada' : 'paradas programadas'}
        </Text>
      </View>
    </View>

    <View style={[styles.toggleContainer, isDarkMode && styles.toggleContainerDark]}>
      <TouchableOpacity
        style={[styles.toggleBtn, viewMode === 'map' && styles.toggleBtnActive]}
        onPress={() => onChangeViewMode('map')}
        activeOpacity={0.8}
      >
        <Map
          size={14}
          color={viewMode === 'map' ? '#2563eb' : isDarkMode ? '#94a3b8' : '#64748b'}
        />
        <Text style={[styles.toggleBtnText, viewMode === 'map' && styles.toggleBtnTextActive]}>
          Mapa
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.toggleBtn, viewMode === 'list' && styles.toggleBtnActive]}
        onPress={() => onChangeViewMode('list')}
        activeOpacity={0.8}
      >
        <List
          size={14}
          color={viewMode === 'list' ? '#2563eb' : isDarkMode ? '#94a3b8' : '#64748b'}
        />
        <Text style={[styles.toggleBtnText, viewMode === 'list' && styles.toggleBtnTextActive]}>
          Lista ({totalStops})
        </Text>
      </TouchableOpacity>
    </View>
  </View>
);
