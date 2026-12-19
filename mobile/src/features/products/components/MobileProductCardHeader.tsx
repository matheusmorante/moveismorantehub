import {
  ChevronDown,
  ChevronRight,
  Eye,
  MoreVertical,
  Pencil,
  Play,
  RotateCcw,
} from 'lucide-react-native';
import type React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { flattenFormErrors } from '../../../hooks/useZodForm';
import { MergedBadge } from './MergedBadge';
import { styles } from './MobileProductCard.styles';

interface MobileProductCardHeaderProps {
  product: any;
  dark: boolean;
  displaySku: string;
  displayTitle: string;
  hasExpandableVars: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  variationsCount: number;
  isDraft: boolean;
  isMerged: boolean;
  singleVariation: any;
  showTrash: boolean;
  isLabelOnlyProfile: boolean;
  canEdit: boolean;
  canDeleteFromMenu: boolean;
  canViewDetails: boolean;
  isSingleVariationCard: boolean;
  canShowVariationMenu: boolean;
  restoreForm: any;
  onRestore?: (id: string) => void;
  onEdit: (product: any) => void;
  onViewDetails?: (product: any) => void;
  onShowOrders?: (product: any) => void;
  onOpenVariationMenu: () => void;
  onOpenMenu: () => void;
}

export const MobileProductCardHeader: React.FC<MobileProductCardHeaderProps> = ({
  product,
  dark,
  displaySku,
  displayTitle,
  hasExpandableVars,
  expanded,
  onToggleExpand,
  variationsCount,
  isDraft,
  isMerged,
  singleVariation,
  showTrash,
  isLabelOnlyProfile,
  canEdit,
  canDeleteFromMenu,
  canViewDetails,
  isSingleVariationCard,
  canShowVariationMenu,
  restoreForm,
  onRestore,
  onEdit,
  onViewDetails,
  onShowOrders,
  onOpenVariationMenu,
  onOpenMenu,
}) => (
  <View style={styles.topRow}>
    <View style={styles.codeRow}>
      {hasExpandableVars && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onToggleExpand}
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? 'Ocultar' : 'Mostrar'} variações de ${
            product.name || 'produto'
          } (${variationsCount})`}
          accessibilityState={{ expanded }}
          accessibilityHint="Expande ou recolhe as variações deste produto."
          style={[styles.varToggleBtn, dark && styles.darkVarToggleBtn]}
        >
          {expanded ? (
            <ChevronDown size={14} color={dark ? '#93c5fd' : '#2563eb'} />
          ) : (
            <ChevronRight size={14} color={dark ? '#93c5fd' : '#2563eb'} />
          )}
          <Text style={[styles.varToggleText, dark && styles.darkVarToggleText]}>
            Variações ({variationsCount})
          </Text>
        </TouchableOpacity>
      )}

      <Text style={[styles.codeBadge, dark && styles.darkCodeBadge]}>{displaySku}</Text>

      {isDraft && (
        <View style={styles.draftBadge}>
          <Text style={styles.draftBadgeText}>Rascunho</Text>
        </View>
      )}

      {isMerged && (
        <MergedBadge
          targetVariationId={
            singleVariation?.merged_to_variation_id || singleVariation?.mergedToVariationId
          }
          dark={dark}
          size="xs"
        />
      )}
    </View>

    <View style={styles.headerActions}>
      {showTrash && !isLabelOnlyProfile && onRestore && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={(e) => {
            e.stopPropagation();
            void restoreForm.validateAndRun(
              { productId: String(product?.id ?? ''), action: 'restore' },
              ({ productId }: { productId: string }) => onRestore(productId),
              (errors: any) => {
                const message = Object.values(flattenFormErrors(errors))[0];
                Alert.alert(
                  'Não foi possível restaurar o produto',
                  message || 'Confira os dados do produto e tente novamente.'
                );
              }
            );
          }}
          accessibilityRole="button"
          accessibilityLabel={`Restaurar ${product.name || 'produto'}`}
          style={[styles.actionIconBtn, dark && styles.darkBtn]}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <RotateCcw size={15} color={dark ? '#86efac' : '#16a34a'} />
        </TouchableOpacity>
      )}
      {canEdit && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={(e) => {
            e.stopPropagation();
            onEdit(product);
          }}
          accessibilityRole="button"
          accessibilityLabel={
            isDraft ? 'Retomar cadastro' : `Editar ${product.name || 'produto'}`
          }
          style={[styles.actionIconBtn, dark && styles.darkBtn]}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          {isDraft ? (
            <Play size={14} color={dark ? '#60a5fa' : '#2563eb'} />
          ) : (
            <Pencil size={14} color={dark ? '#cbd5e1' : '#64748b'} />
          )}
        </TouchableOpacity>
      )}

      {!canEdit && !isLabelOnlyProfile && canViewDetails && onViewDetails && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={(e) => {
            e.stopPropagation();
            onViewDetails(product);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Ver detalhes de ${product.name || 'produto'}`}
          style={[styles.actionIconBtn, dark && styles.darkBtn]}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Eye size={15} color={dark ? '#93c5fd' : '#2563eb'} />
        </TouchableOpacity>
      )}

      {isSingleVariationCard ? (
        canShowVariationMenu ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={(e) => {
              e.stopPropagation();
              onOpenVariationMenu();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Ações da variação ${displayTitle}`}
            style={styles.menuActionIconBtn}
            hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
          >
            <MoreVertical size={15} color={dark ? '#cbd5e1' : '#64748b'} />
          </TouchableOpacity>
        ) : null
      ) : (
        !isLabelOnlyProfile &&
        (canEdit || canDeleteFromMenu || onShowOrders) && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={(e) => {
              e.stopPropagation();
              onOpenMenu();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Opções de ${product.name || 'produto'}`}
            style={styles.menuActionIconBtn}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <MoreVertical size={15} color={dark ? '#cbd5e1' : '#64748b'} />
          </TouchableOpacity>
        )
      )}
    </View>
  </View>
);
