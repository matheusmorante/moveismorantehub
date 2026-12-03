import type React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import type { EcomLegibilityResult } from '../../../../../../shared-utils/catalogPublication/types';
import type { ProductErpLegibilityResult } from '../../../../../../shared-utils/productErpLegibility';
import { styles } from './mobileProductSaveResultModal.styles';

interface Props {
  dark: boolean;
  isTwoColumn: boolean;
  isNonConventional: boolean;
  isERPActive: boolean;
  isCatalogPublished: boolean;
  canPublishToCatalog: boolean;
  erpCheck: ProductErpLegibilityResult;
  catalogReadinessStatus: 'checking' | 'ready' | 'error';
  catalogCheck?: EcomLegibilityResult;
  updatingActionKey: string | null;
  disabled: boolean;
  onToggleErp: () => void;
  onToggleCatalog: () => void;
}

const renderCheckLine = (label: string, valid: boolean, dark: boolean) => (
  <Text key={label} style={[styles.checklistItem, dark && styles.mutedDark]}>
    {valid ? '✓' : '○'} {label}
  </Text>
);

export const MobileProductSaveResultSimpleChannels: React.FC<Props> = ({
  dark,
  isTwoColumn,
  isNonConventional,
  isERPActive,
  isCatalogPublished,
  canPublishToCatalog,
  erpCheck,
  catalogReadinessStatus,
  catalogCheck,
  updatingActionKey,
  disabled,
  onToggleErp,
  onToggleCatalog,
}) => {
  const halfWidth = isTwoColumn && canPublishToCatalog;
  const isBusy = disabled || Boolean(updatingActionKey);
  const canPublishNow = Boolean(catalogCheck?.isLegible);

  return (
    <View style={[styles.grid, halfWidth && styles.gridTwoColumn]}>
      <View style={[styles.card, dark && styles.cardDark, halfWidth && styles.gridItemHalf]}>
        <View style={[styles.cardHeader, dark && styles.cardHeaderDark]}>
          <View style={styles.channelHeaderRow}>
            <Text style={[styles.channelTitle, dark && styles.textDark]}>ERP Interno</Text>
            <View
              style={[
                styles.pill,
                isNonConventional
                  ? styles.pillAmber
                  : isERPActive
                    ? styles.pillBlue
                    : styles.pillGray,
              ]}
            >
              <Text
                style={
                  isNonConventional
                    ? styles.pillAmberText
                    : isERPActive
                      ? styles.pillBlueText
                      : styles.pillGrayText
                }
              >
                {isNonConventional ? 'Salvados/Usados' : isERPActive ? 'Ativo' : 'Desativado'}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ gap: 4 }}>
          {renderCheckLine('Nome do Produto', erpCheck.checks.description, dark)}
          {renderCheckLine('Preço de Venda', erpCheck.checks.unitPrice, dark)}
          {renderCheckLine('Categoria', erpCheck.checks.categories, dark)}
          {renderCheckLine('Fornecedor', erpCheck.checks.supplier, dark)}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={
            isNonConventional
              ? 'Ativar no ERP: Desativado para produtos com origem Salvados ou Usados'
              : isERPActive
                ? 'Desativar no ERP'
                : 'Ativar no ERP'
          }
          accessibilityState={{ disabled: isNonConventional || isBusy }}
          disabled={isNonConventional || isBusy}
          onPress={onToggleErp}
          style={[
            styles.actionButton,
            isNonConventional
              ? styles.btnMuted
              : isERPActive
                ? styles.btnRedOutline
                : styles.btnBlue,
            (isNonConventional || isBusy) && styles.actionButtonDisabled,
          ]}
        >
          {updatingActionKey === 'erp' ? (
            <ActivityIndicator size="small" color={isERPActive ? '#be123c' : '#ffffff'} />
          ) : null}
          <Text
            style={
              isNonConventional
                ? styles.btnMutedText
                : isERPActive
                  ? styles.btnDangerText
                  : styles.btnWhiteText
            }
          >
            {isNonConventional
              ? 'Indisponível (Salvados/Usados)'
              : isERPActive
                ? 'Desativar no ERP'
                : 'Ativar no ERP'}
          </Text>
        </TouchableOpacity>
      </View>

      {canPublishToCatalog && (
        <View style={[styles.card, dark && styles.cardDark, halfWidth && styles.gridItemHalf]}>
          <View style={[styles.cardHeader, dark && styles.cardHeaderDark]}>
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
          </View>

          {catalogReadinessStatus === 'checking' ? (
            <Text style={[styles.checklistItem, dark && styles.mutedDark]}>
              Verificando características obrigatórias...
            </Text>
          ) : catalogCheck ? (
            <View style={{ gap: 4 }}>
              {renderCheckLine('Nome e Descrição', catalogCheck.checks.description, dark)}
              {renderCheckLine('Fotos', catalogCheck.checks.images, dark)}
              {renderCheckLine('Dimensões', catalogCheck.checks.dimensions, dark)}
              {renderCheckLine(
                'Características obrigatórias',
                catalogCheck.checks.categoryCharacteristics,
                dark
              )}
            </View>
          ) : (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>
                Não foi possível confirmar os requisitos da categoria.
              </Text>
            </View>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              isCatalogPublished ? 'Despublicar do Catálogo' : 'Publicar no Catálogo'
            }
            accessibilityState={{
              disabled: isBusy || (!isCatalogPublished && !canPublishNow),
            }}
            disabled={isBusy || (!isCatalogPublished && !canPublishNow)}
            onPress={onToggleCatalog}
            style={[
              styles.actionButton,
              isCatalogPublished
                ? styles.btnAmberOutline
                : canPublishNow
                  ? styles.btnGreen
                  : styles.btnMuted,
              (isBusy || (!isCatalogPublished && !canPublishNow)) &&
                styles.actionButtonDisabled,
            ]}
          >
            {updatingActionKey === 'catalog' ? (
              <ActivityIndicator
                size="small"
                color={isCatalogPublished ? '#92400e' : '#ffffff'}
              />
            ) : null}
            <Text
              style={
                isCatalogPublished
                  ? styles.btnAmberText
                  : canPublishNow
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
