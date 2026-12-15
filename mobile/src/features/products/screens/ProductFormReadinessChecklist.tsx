import { X } from 'lucide-react-native';
import type React from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildProductChannelsReadinessSummary } from '../../../../../shared-utils/productChannelsReadinessRules';
import type { MobileProductFormTabId } from '../domain/mobileProductFormErrorNavigation';
import { styles as modalStyles } from '../modals/managers/mobileProductSaveResultModal.styles';
import { MobileChannelsReadinessSections } from './readiness/MobileChannelsReadinessSections';
import { useMobileChannelsReadinessRequirements } from './readiness/useMobileChannelsReadinessRequirements';

export interface ProductFormReadinessItem {
  id: string;
  label: string;
  ready: boolean;
  tab?: MobileProductFormTabId;
}

interface ProductFormReadinessChecklistProps {
  visible: boolean;
  formData: Record<string, any>;
  isService: boolean;
  isStockistOnly: boolean;
  hideCatalogPublicationStatus: boolean;
  dark: boolean;
  enabledTabs: ReadonlyArray<{ id: MobileProductFormTabId }>;
  onClose: () => void;
  onSelectTab: (tab: MobileProductFormTabId) => void;
}

/** Responsive mobile modal presenting ERP Interno & Digital Catalog readiness. */
export const ProductFormReadinessChecklist: React.FC<ProductFormReadinessChecklistProps> = ({
  visible,
  formData,
  isService,
  isStockistOnly,
  hideCatalogPublicationStatus,
  dark,
  enabledTabs,
  onClose,
  onSelectTab,
}) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reqs = useMobileChannelsReadinessRequirements(
    visible,
    isStockistOnly,
    hideCatalogPublicationStatus,
    formData
  );

  if (!visible) return null;

  const summary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
    hideCatalogPublicationStatus,
    categoryRequirements: reqs.requirements,
    categoryRequirementsVerified: reqs.categoryRequirementsVerified,
  });

  const enabledTabIds = enabledTabs.map((tab) => tab.id);
  const isFullscreen = width < 600 || height < 520;
  const isTwoColumn = width >= 680;
  const modalWidth = summary.isMultiVariation
    ? width >= 960
      ? 920
      : Math.max(540, width - 48)
    : Math.min(width - 48, 680);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isFullscreen ? 'slide' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        style={[
          modalStyles.overlay,
          isFullscreen
            ? { padding: 0, justifyContent: 'flex-start', alignItems: 'stretch' }
            : {
                paddingHorizontal: 24,
                paddingVertical: Math.max(insets.top, insets.bottom, 24),
                justifyContent: 'center',
                alignItems: 'center',
              },
        ]}
      >
        <View
          testID="mobile-channels-readiness-sheet"
          style={[
            modalStyles.sheet,
            dark && modalStyles.sheetDark,
            isFullscreen
              ? [modalStyles.sheetFullscreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]
              : [modalStyles.sheetCentered, { width: modalWidth, maxHeight: Math.round(height * 0.9) }],
          ]}
        >
          <View style={[modalStyles.header, dark && modalStyles.headerDark]}>
            <View style={modalStyles.headerCopy}>
              <Text style={[modalStyles.title, dark && modalStyles.textDark]}>
                Canais do Produto
              </Text>
              <Text style={[modalStyles.subtitle, dark && modalStyles.mutedDark]}>
                {summary.isMultiVariation
                  ? 'Requisitos por variação para ERP Interno e Catálogo Digital. Toque em um item para ir à aba.'
                  : 'Requisitos para ERP Interno e Catálogo Digital. Toque em um item para ir à aba.'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar modal de canais"
              style={[modalStyles.closeButton, dark && modalStyles.closeButtonDark]}
            >
              <X size={18} color={dark ? '#cbd5e1' : '#475569'} />
            </TouchableOpacity>
          </View>

          <ScrollView style={modalStyles.scrollView} contentContainerStyle={modalStyles.scrollContent}>
            {reqs.requirementsStatus === 'loading' && (
              <View style={modalStyles.statusRow}>
                <ActivityIndicator size="small" color="#2563eb" />
                <Text style={modalStyles.statusText}>Validando características da categoria...</Text>
              </View>
            )}
            <MobileChannelsReadinessSections
              summary={summary}
              productStatus={formData.status}
              dark={dark}
              isTwoColumn={isTwoColumn}
              enabledTabIds={enabledTabIds}
              onSelectTab={onSelectTab}
            />
          </ScrollView>

          <View style={[modalStyles.footer, dark && modalStyles.footerDark]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              onPress={onClose}
              style={[modalStyles.finishButton, dark && modalStyles.finishButtonDark]}
            >
              <Text style={[modalStyles.finishButtonText, dark && modalStyles.finishButtonTextDark]}>
                Fechar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
