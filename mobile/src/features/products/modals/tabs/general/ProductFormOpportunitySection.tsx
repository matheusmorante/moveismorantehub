import type React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import type { MobileOpportunity } from '../../../services/catalog/mobileOpportunityService';
import { resolveMobileOpportunitySealSource } from './opportunitySealAsset';
import { styles } from './productFormBasicTab.styles';

interface ProductFormOpportunitySectionProps {
  readonly itemType?: string;
  readonly productKind?: string;
  readonly selectedOpportunity?: MobileOpportunity;
  readonly isDisabled: boolean;
  readonly dark: boolean;
  readonly onOpenSelector: () => void;
}

/**
 * Renders the merchandising opportunity selector and the linked seal preview in the mobile product form.
 */
export const ProductFormOpportunitySection: React.FC<ProductFormOpportunitySectionProps> = ({
  itemType,
  productKind,
  selectedOpportunity,
  isDisabled,
  dark,
  onOpenSelector,
}) => {
  const placeholderText =
    !productKind && itemType !== 'service'
      ? 'Selecione primeiro a origem do estoque'
      : selectedOpportunity
        ? selectedOpportunity.name
        : 'Nenhuma (Produto Convencional)';
  const selectedSeal = resolveMobileOpportunitySealSource(selectedOpportunity);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <View style={styles.labelBadgeRow}>
          <Text style={[styles.label, dark && styles.lightLabel]}>OPORTUNIDADE</Text>
          <View style={styles.catalogBadge}>
            <Text style={styles.catalogBadgeText}>CATÁLOGO</Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        onPress={() => {
          if (!isDisabled) onOpenSelector();
        }}
        disabled={isDisabled}
        style={[styles.selectBox, dark && styles.darkInput, isDisabled && styles.selectBoxDisabled]}
        accessibilityRole="button"
        accessibilityLabel="Selecionar Oportunidade"
        accessibilityState={{ disabled: isDisabled }}
      >
        <Text style={[styles.selectBoxText, dark && styles.lightText]} numberOfLines={1}>
          {placeholderText}
        </Text>
        {!isDisabled && <ChevronDown size={16} color="#94a3b8" />}
      </TouchableOpacity>

      {selectedOpportunity && selectedSeal ? (
        <View style={styles.opportunityPreviewRow}>
          <Image
            source={selectedSeal.source}
            style={styles.opportunityPreviewImage}
            resizeMode="contain"
            accessibilityLabel={`Selo ${selectedSeal.alt}`}
          />
          <Text
            style={[styles.opportunityPreviewText, dark && styles.opportunityPreviewTextDark]}
          >
            Selo vinculado: {selectedOpportunity.name}
          </Text>
        </View>
      ) : null}
    </View>
  );
};
