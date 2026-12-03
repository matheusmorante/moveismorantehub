import type React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import type {
  CatalogCharacteristicRequirement,
} from '../../../../../../shared-utils/catalogPublication/types';
import {
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariationKey,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  resolveSaveResultVariationLabel,
  resolveSaveResultVariationPrice,
  type SaveResultProductLike,
  type SaveResultVariationLike,
} from '../../../../../../shared-utils/productSaveResultRules';
import { styles } from './mobileProductSaveResultModal.styles';

interface Props {
  product: SaveResultProductLike;
  variation: SaveResultVariationLike;
  index: number;
  dark: boolean;
  isNonConventional: boolean;
  canPublishToCatalog: boolean;
  catalogReadinessStatus: 'checking' | 'ready' | 'error';
  catalogRequirements: readonly CatalogCharacteristicRequirement[];
  updatingActionKey: string | null;
  disabled: boolean;
  halfWidth?: boolean;
  onToggleErp: (variationKey: string, currentActive: boolean) => void;
  onToggleCatalog: (variationKey: string, currentPublished: boolean) => void;
}

const formatBrl = (value: number): string =>
  `R$ ${value.toFixed(2).replace('.', ',')}`;

export const MobileProductSaveResultVariationCard: React.FC<Props> = ({
  product,
  variation,
  index,
  dark,
  isNonConventional,
  canPublishToCatalog,
  catalogReadinessStatus,
  catalogRequirements,
  updatingActionKey,
  disabled,
  halfWidth = false,
  onToggleErp,
  onToggleCatalog,
}) => {
  const variationKey = getSaveResultVariationKey(variation, index);
  const label = resolveSaveResultVariationLabel(product, variation, index);
  const price = resolveSaveResultVariationPrice(product, variation);
  const isErpActive = isSaveResultVariationErpActive(product, variation);
  const isCatalogPublished = isSaveResultVariationCatalogPublished(variation);
  const isUpdatingErp = updatingActionKey === `erp:${variationKey}`;
  const isUpdatingCatalog = updatingActionKey === `catalog:${variationKey}`;
  const isBusy = disabled || Boolean(updatingActionKey);

  const readiness = canPublishToCatalog
    ? evaluateSaveResultVariationCatalogReadiness(product, variation, catalogRequirements, {
        categoryRequirementsVerified: catalogReadinessStatus === 'ready',
      })
    : { isValid: false, missingItems: [] as string[] };

  const visibleMissing = readiness.missingItems.slice(0, 3);
  const extraMissingCount = Math.max(0, readiness.missingItems.length - visibleMissing.length);

  return (
    <View
      style={[
        styles.card,
        dark && styles.cardDark,
        halfWidth && styles.gridItemHalf,
      ]}
    >
      <View style={[styles.cardHeader, dark && styles.cardHeaderDark]}>
        <Text style={[styles.cardTitle, dark && styles.textDark]} numberOfLines={2}>
          {label}
        </Text>
        <Text style={[styles.cardMeta, dark && styles.mutedDark]}>
          {variation.sku ? `SKU: ${variation.sku} · ` : ''}
          {formatBrl(price)}
        </Text>
      </View>

      <View style={[styles.channelBox, dark && styles.channelBoxDark]}>
        <View style={styles.channelHeaderRow}>
          <Text style={[styles.channelTitle, dark && styles.textDark]}>ERP Interno</Text>
          <View
            style={[
              styles.pill,
              isNonConventional
                ? styles.pillAmber
                : isErpActive
                  ? styles.pillBlue
                  : styles.pillGray,
            ]}
          >
            <Text
              style={
                isNonConventional
                  ? styles.pillAmberText
                  : isErpActive
                    ? styles.pillBlueText
                    : styles.pillGrayText
              }
            >
              {isNonConventional ? 'Salvados/Usados' : isErpActive ? 'Ativo' : 'Desativado'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={
            isNonConventional
              ? `Ativar no ERP (${label}): Desativado para produtos com origem Salvados ou Usados`
              : `${isErpActive ? 'Desativar no ERP' : 'Ativar no ERP'} - ${label}`
          }
          accessibilityState={{ disabled: isNonConventional || isBusy }}
          disabled={isNonConventional || isBusy}
          onPress={() => onToggleErp(variationKey, isErpActive)}
          style={[
            styles.actionButton,
            isNonConventional
              ? styles.btnMuted
              : isErpActive
                ? styles.btnRedOutline
                : styles.btnBlue,
            (isNonConventional || isBusy) && styles.actionButtonDisabled,
          ]}
        >
          {isUpdatingErp ? (
            <ActivityIndicator size="small" color={isErpActive ? '#be123c' : '#ffffff'} />
          ) : null}
          <Text
            style={
              isNonConventional
                ? styles.btnMutedText
                : isErpActive
                  ? styles.btnDangerText
                  : styles.btnWhiteText
            }
          >
            {isNonConventional
              ? 'Indisponível para esta origem'
              : isErpActive
                ? 'Desativar no ERP'
                : 'Ativar no ERP'}
          </Text>
        </TouchableOpacity>
      </View>

      {canPublishToCatalog && (
        <View style={[styles.channelBox, dark && styles.channelBoxDark]}>
          <View style={styles.channelHeaderRow}>
            <Text style={[styles.channelTitle, dark && styles.textDark]}>Catálogo Digital</Text>
            <View
              style={[styles.pill, isCatalogPublished ? styles.pillGreen : styles.pillGray]}
            >
              <Text style={isCatalogPublished ? styles.pillGreenText : styles.pillGrayText}>
                {isCatalogPublished ? 'Publicado' : 'Oculto'}
              </Text>
            </View>
          </View>

          {catalogReadinessStatus === 'checking' && !isCatalogPublished && (
            <Text style={[styles.checklistItem, dark && styles.mutedDark]}>
              Verificando requisitos da categoria...
            </Text>
          )}

          {catalogReadinessStatus !== 'checking' &&
            !isCatalogPublished &&
            !readiness.isValid && (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>Pendências para publicar:</Text>
                {visibleMissing.map((item) => (
                  <Text key={item} style={styles.warningText}>
                    • {item}
                  </Text>
                ))}
                {extraMissingCount > 0 && (
                  <Text style={styles.warningText}>+ {extraMissingCount} pendência(s)</Text>
                )}
              </View>
            )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${
              isCatalogPublished ? 'Ocultar do Catálogo' : 'Publicar no Catálogo'
            } - ${label}`}
            accessibilityState={{
              disabled:
                isBusy ||
                (!isCatalogPublished &&
                  (catalogReadinessStatus === 'checking' || !readiness.isValid)),
            }}
            disabled={
              isBusy ||
              (!isCatalogPublished &&
                (catalogReadinessStatus === 'checking' || !readiness.isValid))
            }
            onPress={() => onToggleCatalog(variationKey, isCatalogPublished)}
            style={[
              styles.actionButton,
              isCatalogPublished
                ? styles.btnAmberOutline
                : readiness.isValid
                  ? styles.btnGreen
                  : styles.btnMuted,
              (isBusy ||
                (!isCatalogPublished &&
                  (catalogReadinessStatus === 'checking' || !readiness.isValid))) &&
                styles.actionButtonDisabled,
            ]}
          >
            {isUpdatingCatalog ? (
              <ActivityIndicator size="small" color={isCatalogPublished ? '#92400e' : '#ffffff'} />
            ) : null}
            <Text
              style={
                isCatalogPublished
                  ? styles.btnAmberText
                  : readiness.isValid
                    ? styles.btnWhiteText
                    : styles.btnMutedText
              }
            >
              {isCatalogPublished ? 'Ocultar do Catálogo' : 'Publicar no Catálogo'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};
