import { ChevronRight, X } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useState } from 'react';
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
import {
  buildProductChannelsReadinessSummary,
  type ChannelRequirementCheck,
} from '../../../../../shared-utils/productChannelsReadinessRules';
import {
  getProductCategoryIds,
  type CatalogCharacteristicRequirement,
} from '../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';
import { fetchMobileProductTechnicalFields } from '../services/categories/mobileProductTechnicalService';
import {
  resolveMobileProductReadinessTab,
  type MobileProductFormTabId,
} from '../domain/mobileProductFormErrorNavigation';
import { styles as modalStyles } from '../modals/managers/mobileProductSaveResultModal.styles';
import { styles as formStyles } from './productFormScreen.styles';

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

const renderRequirementRow = (
  item: ChannelRequirementCheck,
  dark: boolean,
  enabledTabIds: MobileProductFormTabId[],
  onSelectTab: (tab: MobileProductFormTabId) => void,
  keyPrefix = ''
) => {
  const targetTab = resolveMobileProductReadinessTab(
    item.id,
    item.mobileTab as MobileProductFormTabId,
    enabledTabIds
  );

  const contents = (
    <>
      <View
        style={[
          formStyles.readinessStatusIcon,
          item.ready ? formStyles.readinessStatusIconReady : formStyles.readinessStatusIconPending,
        ]}
      >
        <Text
          style={[
            formStyles.readinessStatusIconText,
            item.ready
              ? formStyles.readinessStatusIconTextReady
              : formStyles.readinessStatusIconTextPending,
          ]}
        >
          {item.ready ? '✓' : '!'}
        </Text>
      </View>
      <Text
        style={[
          formStyles.readinessItemLabel,
          item.ready ? formStyles.readinessItemLabelReady : formStyles.readinessItemLabelPending,
          dark && formStyles.readinessItemLabelDark,
        ]}
      >
        {item.label}
      </Text>
      <Text
        style={[
          formStyles.readinessItemStatus,
          item.ready ? formStyles.readinessItemStatusReady : formStyles.readinessItemStatusPending,
        ]}
      >
        {item.ready ? 'OK' : 'Pendente'}
      </Text>
      {targetTab ? <ChevronRight size={14} color="#94a3b8" /> : null}
    </>
  );

  if (!targetTab) {
    return (
      <View key={`${keyPrefix}${item.id}`} style={formStyles.readinessItem}>
        {contents}
      </View>
    );
  }

  return (
    <TouchableOpacity
      key={`${keyPrefix}${item.id}`}
      onPress={() => onSelectTab(targetTab)}
      style={formStyles.readinessItem}
      accessibilityRole="button"
      accessibilityLabel={`${item.ready ? 'Concluído' : 'Pendente'}: ${item.label}`}
      accessibilityHint={`Abre a aba ${targetTab}`}
    >
      {contents}
    </TouchableOpacity>
  );
};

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
  const [requirementsState, setRequirementsState] = useState<{
    categoryKey: string;
    status: 'idle' | 'loading' | 'ready' | 'error';
    requirements: CatalogCharacteristicRequirement[];
  }>({
    categoryKey: '',
    status: 'idle',
    requirements: [],
  });

  const categoryIds = getProductCategoryIds(formData || {});
  const categoryKey = categoryIds.slice().sort().join('|');

  useEffect(() => {
    if (!visible || isStockistOnly || hideCatalogPublicationStatus || !categoryKey) return;
    let cancelled = false;
    const targetCategoryIds = categoryKey.split('|').filter(Boolean);
    setRequirementsState((prev) =>
      prev.categoryKey === categoryKey && prev.status === 'ready'
        ? prev
        : { categoryKey, status: 'loading', requirements: [] }
    );
    void (async () => {
      try {
        const requirements = await withTimeout(
          fetchMobileProductTechnicalFields({
            categoryIds: targetCategoryIds,
            requireCategoryLinks: true,
            includeOptionValues: false,
          }),
          15_000,
          null,
          'produto:requisitos-canais-form-mobile'
        );
        if (!cancelled) {
          setRequirementsState({
            categoryKey,
            status: requirements ? 'ready' : 'error',
            requirements: requirements || [],
          });
        }
      } catch {
        if (!cancelled) {
          setRequirementsState({ categoryKey, status: 'error', requirements: [] });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, isStockistOnly, hideCatalogPublicationStatus, categoryKey]);

  if (!visible) return null;

  const hasLoadedCategoryReqs =
    Boolean(categoryKey) &&
    requirementsState.categoryKey === categoryKey &&
    requirementsState.status === 'ready';

  const summary = buildProductChannelsReadinessSummary(formData, {
    isService,
    isStockistOnly,
    hideCatalogPublicationStatus,
    categoryRequirements: hasLoadedCategoryReqs ? requirementsState.requirements : [],
    categoryRequirementsVerified: !categoryKey || requirementsState.status !== 'error',
  });

  const enabledTabIds = enabledTabs.map((tab) => tab.id);
  const isFullscreen = width < 600 || height < 520;
  const isTwoColumn = width >= 680;
  const modalWidth = summary.isMultiVariation
    ? width >= 960
      ? 920
      : Math.max(540, width - 48)
    : Math.min(width - 48, 680);

  const erpReadyCount = summary.variations.filter((v) => v.erpReady).length;
  const catalogReadyCount = summary.variations.filter((v) => v.catalogReady).length;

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
              ? [
                  modalStyles.sheetFullscreen,
                  { paddingTop: insets.top, paddingBottom: insets.bottom },
                ]
              : [
                  modalStyles.sheetCentered,
                  { width: modalWidth, maxHeight: Math.round(height * 0.9) },
                ],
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
            {requirementsState.status === 'loading' && (
              <View style={modalStyles.statusRow}>
                <ActivityIndicator size="small" color="#2563eb" />
                <Text style={modalStyles.statusText}>Validando características da categoria...</Text>
              </View>
            )}

            {summary.isMultiVariation ? (
              <>
                <View style={[modalStyles.summaryBanner, dark && modalStyles.summaryBannerDark]}>
                  <View style={modalStyles.pillsRow}>
                    {summary.showErpChannel && (
                      <View style={[modalStyles.pill, modalStyles.pillBlue]}>
                        <Text style={modalStyles.pillBlueText}>
                          ERP: {erpReadyCount}/{summary.variations.length} prontas
                        </Text>
                      </View>
                    )}
                    {summary.showCatalogChannel && (
                      <View style={[modalStyles.pill, modalStyles.pillGreen]}>
                        <Text style={modalStyles.pillGreenText}>
                          Catálogo: {catalogReadyCount}/{summary.variations.length} prontas
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={[modalStyles.grid, isTwoColumn && modalStyles.gridTwoColumn]}>
                  {summary.variations.map((variation) => (
                    <View
                      key={variation.key}
                      style={[
                        modalStyles.card,
                        dark && modalStyles.cardDark,
                        isTwoColumn && modalStyles.gridItemHalf,
                      ]}
                    >
                      <View style={[modalStyles.cardHeader, dark && modalStyles.cardHeaderDark]}>
                        <Text style={[modalStyles.cardTitle, dark && modalStyles.textDark]}>
                          {variation.label}
                        </Text>
                        {variation.sku ? (
                          <Text style={[modalStyles.cardMeta, dark && modalStyles.mutedDark]}>
                            SKU: {variation.sku}
                          </Text>
                        ) : null}
                      </View>

                      {summary.showErpChannel && (
                        <View style={[modalStyles.channelBox, dark && modalStyles.channelBoxDark]}>
                          <View style={modalStyles.channelHeaderRow}>
                            <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>
                              ERP Interno
                            </Text>
                            <View
                              style={[
                                modalStyles.pill,
                                variation.erpReady ? modalStyles.pillBlue : modalStyles.pillAmber,
                              ]}
                            >
                              <Text
                                style={
                                  variation.erpReady
                                    ? modalStyles.pillBlueText
                                    : modalStyles.pillAmberText
                                }
                              >
                                {variation.erpReady ? 'Pronto' : 'Pendente'}
                              </Text>
                            </View>
                          </View>
                          {variation.erpItems.map((item) =>
                            renderRequirementRow(
                              item,
                              dark,
                              enabledTabIds,
                              onSelectTab,
                              `${variation.key}-erp-`
                            )
                          )}
                        </View>
                      )}

                      {summary.showCatalogChannel && (
                        <View style={[modalStyles.channelBox, dark && modalStyles.channelBoxDark]}>
                          <View style={modalStyles.channelHeaderRow}>
                            <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>
                              Catálogo Digital
                            </Text>
                            <View
                              style={[
                                modalStyles.pill,
                                variation.catalogReady
                                  ? modalStyles.pillGreen
                                  : modalStyles.pillGray,
                              ]}
                            >
                              <Text
                                style={
                                  variation.catalogReady
                                    ? modalStyles.pillGreenText
                                    : modalStyles.pillGrayText
                                }
                              >
                                {variation.catalogReady ? 'Pronto' : 'Pendente'}
                              </Text>
                            </View>
                          </View>
                          {variation.catalogItems.map((item) =>
                            renderRequirementRow(
                              item,
                              dark,
                              enabledTabIds,
                              onSelectTab,
                              `${variation.key}-cat-`
                            )
                          )}
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <View
                style={[
                  modalStyles.grid,
                  isTwoColumn &&
                    summary.showErpChannel &&
                    summary.showCatalogChannel &&
                    modalStyles.gridTwoColumn,
                ]}
              >
                {summary.showErpChannel && (
                  <View
                    style={[
                      modalStyles.card,
                      dark && modalStyles.cardDark,
                      isTwoColumn && summary.showCatalogChannel && modalStyles.gridItemHalf,
                    ]}
                  >
                    <View style={modalStyles.channelHeaderRow}>
                      <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>
                        ERP Interno
                      </Text>
                      <View
                        style={[
                          modalStyles.pill,
                          summary.erpReady ? modalStyles.pillBlue : modalStyles.pillAmber,
                        ]}
                      >
                        <Text
                          style={
                            summary.erpReady ? modalStyles.pillBlueText : modalStyles.pillAmberText
                          }
                        >
                          {summary.erpStatusLabel}
                        </Text>
                      </View>
                    </View>
                    {summary.erpItems.map((item) =>
                      renderRequirementRow(item, dark, enabledTabIds, onSelectTab, 'simple-erp-')
                    )}
                  </View>
                )}

                {summary.showCatalogChannel && (
                  <View
                    style={[
                      modalStyles.card,
                      dark && modalStyles.cardDark,
                      isTwoColumn && summary.showErpChannel && modalStyles.gridItemHalf,
                    ]}
                  >
                    <View style={modalStyles.channelHeaderRow}>
                      <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>
                        Catálogo Digital
                      </Text>
                      <View
                        style={[
                          modalStyles.pill,
                          summary.catalogReady || formData.status === 'published'
                            ? modalStyles.pillGreen
                            : modalStyles.pillGray,
                        ]}
                      >
                        <Text
                          style={
                            summary.catalogReady || formData.status === 'published'
                              ? modalStyles.pillGreenText
                              : modalStyles.pillGrayText
                          }
                        >
                          {summary.catalogStatusLabel}
                        </Text>
                      </View>
                    </View>
                    {summary.catalogItems.map((item) =>
                      renderRequirementRow(item, dark, enabledTabIds, onSelectTab, 'simple-cat-')
                    )}
                  </View>
                )}
              </View>
            )}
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
