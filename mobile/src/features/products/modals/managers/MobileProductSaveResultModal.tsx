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
import { Check, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkProductErpLegibility } from '../../../../../../shared-utils/productErpLegibility';
import {
  getSaveResultVariationKey,
  isMultiVariationSaveResultProduct,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  type SaveResultProductLike,
} from '../../../../../../shared-utils/productSaveResultRules';
import { MobileProductSaveResultSimpleChannels } from './MobileProductSaveResultSimpleChannels';
import { MobileProductSaveResultVariationCard } from './MobileProductSaveResultVariationCard';
import { useMobileProductSaveResultActions } from './useMobileProductSaveResultActions';
import { styles } from './mobileProductSaveResultModal.styles';

export interface MobileProductSaveResultModalProps {
  visible: boolean;
  product: SaveResultProductLike | null;
  loading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  dark: boolean;
  canPublishToCatalog: boolean;
  onProductChanged?: (product: SaveResultProductLike) => void;
  onClose: () => void;
}

/** Responsive post-save modal for activating ERP and publishing Digital Catalog channels on mobile. */
export const MobileProductSaveResultModal: React.FC<MobileProductSaveResultModalProps> = ({
  visible,
  product,
  loading = false,
  loadError = null,
  onRetryLoad,
  dark,
  canPublishToCatalog,
  onProductChanged,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const actions = useMobileProductSaveResultActions({
    visible,
    product,
    canPublishToCatalog,
    onProductChanged,
    onClose,
  });

  if (!visible) return null;

  const { currentProduct, usableVariations, isNonConventional, isBusy } = actions;
  const isMultiVariation = isMultiVariationSaveResultProduct(currentProduct);
  const isFullscreen = width < 600 || height < 520;
  const isTwoColumn = width >= 680;
  const modalWidth = isMultiVariation
    ? width >= 960
      ? 920
      : Math.max(540, width - 48)
    : Math.min(width - 48, 580);

  const erpActiveCount = usableVariations.filter((v) =>
    isSaveResultVariationErpActive(currentProduct, v)
  ).length;
  const catalogPublishedCount = usableVariations.filter((v) =>
    isSaveResultVariationCatalogPublished(v)
  ).length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isFullscreen ? 'slide' : 'fade'}
      onRequestClose={() => { if (!isBusy) onClose(); }}
    >
      <View
        style={[
          styles.overlay,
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
          testID="mobile-save-result-sheet"
          style={[
            styles.sheet,
            dark && styles.sheetDark,
            isFullscreen
              ? [styles.sheetFullscreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]
              : [styles.sheetCentered, { width: modalWidth, maxHeight: Math.round(height * 0.9) }],
          ]}
        >
          <View style={[styles.header, dark && styles.headerDark]}>
            <View style={styles.headerIdentity}>
              <View style={[styles.successBadge, dark && styles.successBadgeDark]}>
                <Check size={18} color={dark ? '#34d399' : '#059669'} />
              </View>
              <View style={styles.headerCopy}>
                <Text style={[styles.title, dark && styles.textDark]} numberOfLines={1}>
                  Produto Cadastrado com Sucesso!
                </Text>
                <Text style={[styles.subtitle, dark && styles.mutedDark]} numberOfLines={2}>
                  {isMultiVariation
                    ? canPublishToCatalog
                      ? 'Ative no ERP e publique no Catálogo por variação:'
                      : 'Ajuste a ativação no ERP por variação:'
                    : canPublishToCatalog
                      ? 'Confira os requisitos e ajuste os canais de publicação:'
                      : 'Confira os requisitos do ERP e ajuste o status:'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Fechar resumo do cadastro"
              disabled={isBusy}
              onPress={onClose}
              style={[styles.closeButton, dark && styles.closeButtonDark]}
            >
              <X size={18} color={dark ? '#cbd5e1' : '#475569'} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={[styles.loadingText, dark && styles.mutedDark]}>
                  Carregando variações e requisitos do cadastro salvo...
                </Text>
              </View>
            ) : loadError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{loadError}</Text>
                {onRetryLoad && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Tentar carregar resumo novamente"
                    onPress={onRetryLoad}
                    style={[styles.actionButton, styles.btnBlue]}
                  >
                    <Text style={styles.btnWhiteText}>Tentar novamente</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : currentProduct ? (
              isMultiVariation ? (
                <>
                  <View style={[styles.summaryBanner, dark && styles.summaryBannerDark]}>
                    <View style={styles.pillsRow}>
                      <View style={[styles.pill, styles.pillBlue]}>
                        <Text style={styles.pillBlueText}>
                          ERP: {erpActiveCount}/{usableVariations.length} ativas
                        </Text>
                      </View>
                      {canPublishToCatalog && (
                        <View style={[styles.pill, styles.pillGreen]}>
                          <Text style={styles.pillGreenText}>
                            Catálogo: {catalogPublishedCount}/{usableVariations.length} publicadas
                          </Text>
                        </View>
                      )}
                    </View>
                    {isNonConventional && (
                      <Text style={styles.warningText}>
                        Origem Salvados/Usados: ativação no ERP bloqueada por variação.
                      </Text>
                    )}
                  </View>

                  <View style={[styles.grid, isTwoColumn && styles.gridTwoColumn]}>
                    {usableVariations.map((variation, index) => (
                      <MobileProductSaveResultVariationCard
                        key={getSaveResultVariationKey(variation, index)}
                        product={currentProduct}
                        variation={variation}
                        index={index}
                        dark={dark}
                        isNonConventional={isNonConventional}
                        canPublishToCatalog={canPublishToCatalog}
                        catalogReadinessStatus={actions.currentCatalogReadiness.status}
                        catalogRequirements={actions.currentCatalogReadiness.requirements || []}
                        updatingActionKey={actions.updatingActionKey}
                        disabled={isBusy}
                        halfWidth={isTwoColumn}
                        onToggleErp={actions.handleToggleVariationErp}
                        onToggleCatalog={actions.handleToggleVariationCatalog}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <MobileProductSaveResultSimpleChannels
                  dark={dark}
                  isTwoColumn={isTwoColumn}
                  isNonConventional={isNonConventional}
                  isERPActive={actions.isERPActive}
                  isCatalogPublished={actions.isCatalogPublished}
                  canPublishToCatalog={canPublishToCatalog}
                  erpCheck={checkProductErpLegibility(currentProduct)}
                  catalogReadinessStatus={actions.currentCatalogReadiness.status}
                  catalogCheck={actions.catalogCheck}
                  updatingActionKey={actions.updatingActionKey}
                  disabled={isBusy}
                  onToggleErp={actions.handleToggleSimpleErp}
                  onToggleCatalog={actions.handleToggleSimpleCatalog}
                />
              )
            ) : null}
          </ScrollView>

          <View style={[styles.footer, dark && styles.footerDark]}>
            {Boolean(actions.actionError) && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText} accessibilityRole="alert">
                  {actions.actionError}
                </Text>
              </View>
            )}
            {isBusy && (
              <View style={styles.statusRow}>
                <ActivityIndicator size="small" color="#2563eb" />
                <Text style={styles.statusText}>Salvando status...</Text>
              </View>
            )}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Concluir"
              accessibilityState={{ disabled: isBusy }}
              disabled={isBusy}
              onPress={actions.handleFinish}
              style={[
                styles.finishButton,
                dark && styles.finishButtonDark,
                isBusy && styles.actionButtonDisabled,
              ]}
            >
              <Text style={[styles.finishButtonText, dark && styles.finishButtonTextDark]}>
                Concluir
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
