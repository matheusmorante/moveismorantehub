import { ChevronLeft, Grid3X3, X } from 'lucide-react-native';
import type React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { styles } from './productFormScreen.styles';

interface ProductFormHeaderProps {
  dark: boolean;
  isExistingProduct: boolean;
  productCode: React.ReactNode;
  showChannelsButton: boolean;
  allChannelsReady: boolean;
  channelsModalOpen: boolean;
  onRequestClose: () => void;
  onOpenChannelsModal: () => void;
}

export const ProductFormHeader: React.FC<ProductFormHeaderProps> = ({
  dark,
  isExistingProduct,
  productCode,
  showChannelsButton,
  allChannelsReady,
  channelsModalOpen,
  onRequestClose,
  onOpenChannelsModal,
}) => (
  <View style={[styles.header, dark && styles.darkHeader]}>
    <TouchableOpacity
      onPress={onRequestClose}
      style={[styles.backBtn, dark && styles.darkBtn]}
      accessibilityRole="button"
      accessibilityLabel="Voltar ou fechar formulário de produto"
    >
      <ChevronLeft size={20} color={dark ? '#94a3b8' : '#475569'} />
    </TouchableOpacity>
    <View style={styles.headerCenter}>
      <Text style={[styles.headerTitle, dark && styles.lightText]} numberOfLines={1}>
        {isExistingProduct ? 'Editar Produto' : 'Cadastro de Produto'}
      </Text>
      <View style={styles.headerMeta}>
        {productCode ? <Text style={styles.headerCode}>{productCode}</Text> : null}
        {showChannelsButton && (
          <TouchableOpacity
            onPress={onOpenChannelsModal}
            style={[
              styles.statusBadge,
              allChannelsReady ? styles.catalogStatusPublished : styles.erpStatusPending,
              { flexDirection: 'row', alignItems: 'center', gap: 4 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Canais: abrir requisitos de ERP e Catálogo Digital"
            accessibilityState={{ expanded: channelsModalOpen }}
          >
            <Grid3X3 size={11} color={allChannelsReady ? '#047857' : '#b45309'} />
            <Text
              style={[
                styles.statusBadgeText,
                allChannelsReady ? styles.catalogStatusTextPublished : styles.erpStatusTextPending,
              ]}
            >
              Canais
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
    {!isExistingProduct && (
      <TouchableOpacity
        onPress={onRequestClose}
        style={[styles.closeBtn, dark && styles.darkBtn]}
        accessibilityRole="button"
        accessibilityLabel="Fechar formulário de produto"
      >
        <X size={18} color={dark ? '#94a3b8' : '#475569'} />
      </TouchableOpacity>
    )}
  </View>
);
