import { ChevronRight } from 'lucide-react-native';
import type React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type {
  ChannelRequirementCheck,
  ProductChannelsReadinessSummary,
} from '../../../../../../shared-utils/productChannelsReadinessRules';
import {
  resolveMobileProductReadinessTab,
  type MobileProductFormTabId,
} from '../../domain/mobileProductFormErrorNavigation';
import { styles as modalStyles } from '../../modals/managers/mobileProductSaveResultModal.styles';
import { styles as formStyles } from '../productFormScreen.styles';

const MobileChannelRequirementRow: React.FC<{
  item: ChannelRequirementCheck;
  dark: boolean;
  enabledTabIds: MobileProductFormTabId[];
  onSelectTab: (tab: MobileProductFormTabId) => void;
}> = ({ item, dark, enabledTabIds, onSelectTab }) => {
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
            item.ready ? formStyles.readinessStatusIconTextReady : formStyles.readinessStatusIconTextPending,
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
    return <View style={formStyles.readinessItem}>{contents}</View>;
  }

  return (
    <TouchableOpacity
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

interface MobileChannelsReadinessSectionsProps {
  summary: ProductChannelsReadinessSummary;
  productStatus?: string | null;
  dark: boolean;
  isTwoColumn: boolean;
  enabledTabIds: MobileProductFormTabId[];
  onSelectTab: (tab: MobileProductFormTabId) => void;
}

/**
 * Renders per-variation or global ERP and Digital Catalog readiness cards in mobile Canais modal.
 */
export const MobileChannelsReadinessSections: React.FC<MobileChannelsReadinessSectionsProps> = ({
  summary,
  productStatus,
  dark,
  isTwoColumn,
  enabledTabIds,
  onSelectTab,
}) => {
  const erpReadyCount = summary.variations.filter((v) => v.erpReady).length;
  const catalogReadyCount = summary.variations.filter((v) => v.catalogReady).length;

  if (summary.isMultiVariation) {
    return (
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
                      <Text style={variation.erpReady ? modalStyles.pillBlueText : modalStyles.pillAmberText}>
                        {variation.erpReady ? 'Pronto' : 'Pendente'}
                      </Text>
                    </View>
                  </View>
                  {variation.erpItems.map((item) => (
                    <MobileChannelRequirementRow
                      key={`${variation.key}-erp-${item.id}`}
                      item={item}
                      dark={dark}
                      enabledTabIds={enabledTabIds}
                      onSelectTab={onSelectTab}
                    />
                  ))}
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
                        variation.catalogReady ? modalStyles.pillGreen : modalStyles.pillGray,
                      ]}
                    >
                      <Text style={variation.catalogReady ? modalStyles.pillGreenText : modalStyles.pillGrayText}>
                        {variation.catalogReady ? 'Pronto' : 'Pendente'}
                      </Text>
                    </View>
                  </View>
                  {variation.catalogItems.map((item) => (
                    <MobileChannelRequirementRow
                      key={`${variation.key}-cat-${item.id}`}
                      item={item}
                      dark={dark}
                      enabledTabIds={enabledTabIds}
                      onSelectTab={onSelectTab}
                    />
                  ))}
                </View>
              )}
            </View>
          ))}
        </View>
      </>
    );
  }

  return (
    <View
      style={[
        modalStyles.grid,
        isTwoColumn && summary.showErpChannel && summary.showCatalogChannel && modalStyles.gridTwoColumn,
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
            <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>ERP Interno</Text>
            <View style={[modalStyles.pill, summary.erpReady ? modalStyles.pillBlue : modalStyles.pillAmber]}>
              <Text style={summary.erpReady ? modalStyles.pillBlueText : modalStyles.pillAmberText}>
                {summary.erpStatusLabel}
              </Text>
            </View>
          </View>
          {summary.erpItems.map((item) => (
            <MobileChannelRequirementRow
              key={`simple-erp-${item.id}`}
              item={item}
              dark={dark}
              enabledTabIds={enabledTabIds}
              onSelectTab={onSelectTab}
            />
          ))}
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
            <Text style={[modalStyles.channelTitle, dark && modalStyles.textDark]}>Catálogo Digital</Text>
            <View
              style={[
                modalStyles.pill,
                summary.catalogReady || productStatus === 'published'
                  ? modalStyles.pillGreen
                  : modalStyles.pillGray,
              ]}
            >
              <Text
                style={
                  summary.catalogReady || productStatus === 'published'
                    ? modalStyles.pillGreenText
                    : modalStyles.pillGrayText
                }
              >
                {summary.catalogStatusLabel}
              </Text>
            </View>
          </View>
          {summary.catalogItems.map((item) => (
            <MobileChannelRequirementRow
              key={`simple-cat-${item.id}`}
              item={item}
              dark={dark}
              enabledTabIds={enabledTabIds}
              onSelectTab={onSelectTab}
            />
          ))}
        </View>
      )}
    </View>
  );
};
