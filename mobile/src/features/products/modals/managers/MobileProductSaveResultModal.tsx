import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Check, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useZodForm, flattenFormErrors } from '../../../../hooks/useZodForm';
import { savedProductFormSchema } from '../../../../../../shared-utils/productDomainValidation';
import { isNonConventionalProduct } from '../../../../../../shared-utils/productActivationValidation';
import { getProductCatalogMutationFailureNotice } from '../../../../../../shared-utils/productCatalogPermission';
import { checkProductErpLegibility } from '../../../../../../shared-utils/productErpLegibility';
import {
  checkEcomLegibility,
  getProductCategoryIds,
  type CatalogCharacteristicRequirement,
  type EcomLegibilityResult,
} from '../../../../../../shared-utils/catalogPublication/catalogPublicationValidation';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import {
  applyProductCatalogStatusChange,
  applyProductErpActiveChange,
  applyVariationCatalogStatusChange,
  applyVariationErpActiveChange,
  buildSavedProductSchemaInput,
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariationKey,
  getSaveResultVariations,
  isMultiVariationSaveResultProduct,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  matchesSaveResultVariation,
  type SaveResultProductLike,
} from '../../../../../../shared-utils/productSaveResultRules';
import { fetchMobileProductTechnicalFields } from '../../services/categories/mobileProductTechnicalService';
import {
  toggleMobileProductActive,
  toggleMobileProductCatalog,
} from '../../services/products/mobileProductStatusMutationService';
import { MobileProductSaveResultSimpleChannels } from './MobileProductSaveResultSimpleChannels';
import { MobileProductSaveResultVariationCard } from './MobileProductSaveResultVariationCard';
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
  const [currentProduct, setCurrentProduct] = useState<SaveResultProductLike | null>(product);
  const [updatingActionKey, setUpdatingActionKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [catalogReadiness, setCatalogReadiness] = useState<{
    productId: string;
    status: 'checking' | 'ready' | 'error';
    result?: EcomLegibilityResult;
    requirements?: CatalogCharacteristicRequirement[];
  }>({ productId: '', status: 'checking' });

  const actionInFlight = useRef(false);
  const mounted = useRef(true);
  const form = useZodForm(
    savedProductFormSchema,
    buildSavedProductSchemaInput(currentProduct || { id: '', name: '' })
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    setCurrentProduct(product);
    setActionError('');
  }, [product]);

  useEffect(() => {
    if (!visible || !product || !canPublishToCatalog) return;
    let cancelled = false;
    const productId = String(product.id || '');
    setCatalogReadiness({ productId, status: 'checking' });
    void (async () => {
      try {
        const requirements = await withTimeout(
          fetchMobileProductTechnicalFields({
            categoryIds: getProductCategoryIds(product),
            requireCategoryLinks: true,
            includeOptionValues: false,
          }),
          15_000,
          null,
          'produto:verificar-requisitos-do-catalogo'
        );
        if (!requirements) throw new Error('Requisitos de categoria indisponíveis.');
        const result = checkEcomLegibility(product, requirements);
        if (!cancelled && mounted.current) {
          setCatalogReadiness({ productId, status: 'ready', result, requirements });
        }
      } catch {
        if (!cancelled && mounted.current) {
          setCatalogReadiness({ productId, status: 'error' });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, product, canPublishToCatalog]);

  if (!visible) return null;

  const isMultiVariation = isMultiVariationSaveResultProduct(currentProduct);
  const usableVariations = getSaveResultVariations(currentProduct);
  const isFullscreen = width < 600 || height < 520;
  const isTwoColumn = width >= 680;
  const modalWidth = isMultiVariation
    ? width >= 960
      ? 920
      : Math.max(540, width - 48)
    : Math.min(width - 48, 580);

  const isNonConventional = isNonConventionalProduct(currentProduct);
  const isERPActive = !isNonConventional && currentProduct?.active !== false;
  const isCatalogPublished = currentProduct?.status === 'published';
  const currentCatalogReadiness =
    catalogReadiness.productId === String(currentProduct?.id || '')
      ? catalogReadiness
      : { productId: String(currentProduct?.id || ''), status: 'checking' as const };
  const catalogCheck =
    currentCatalogReadiness.status === 'ready' ? currentCatalogReadiness.result : undefined;
  const canPublishNow = Boolean(catalogCheck?.isLegible);
  const isBusy = Boolean(updatingActionKey);

  const runValidatedMutation = async (
    actionKey: string,
    optimisticProduct: SaveResultProductLike,
    mutation: () => Promise<void>,
    onError: (err: unknown) => string
  ) => {
    if (!currentProduct?.id || actionInFlight.current) return;
    actionInFlight.current = true;
    setUpdatingActionKey(actionKey);
    setActionError('');
    try {
      await form.validateAndRun(
        buildSavedProductSchemaInput(optimisticProduct),
        async () => {
          await mutation();
          if (!mounted.current) return;
          setCurrentProduct(optimisticProduct);
          onProductChanged?.(optimisticProduct);
        },
        (errors) => {
          const message = Object.values(flattenFormErrors(errors))[0] || 'Confira os dados do produto.';
          setActionError(message);
        }
      );
    } catch (err) {
      if (mounted.current) {
        setActionError(onError(err));
      }
    } finally {
      actionInFlight.current = false;
      if (mounted.current) {
        setUpdatingActionKey(null);
      }
    }
  };

  const handleToggleSimpleErp = async () => {
    if (!currentProduct?.id || isNonConventional) return;
    const nextActive = !isERPActive;
    const nextProduct = applyProductErpActiveChange(currentProduct, nextActive);
    await runValidatedMutation(
      'erp',
      nextProduct,
      async () => {
        const persistedActive = await toggleMobileProductActive(
          String(currentProduct.id),
          isERPActive,
          false
        );
        if (persistedActive !== nextActive) {
          throw new Error('O estado no ERP não pôde ser confirmado.');
        }
      },
      (err) => (err instanceof Error ? err.message : 'Erro ao atualizar o status no ERP.')
    );
  };

  const handleToggleSimpleCatalog = async () => {
    if (!currentProduct?.id || !canPublishToCatalog) return;
    if (!isCatalogPublished && !canPublishNow) {
      Alert.alert(
        'Requisitos pendentes',
        'Complete todos os requisitos obrigatórios antes de publicar no Catálogo Digital.'
      );
      return;
    }
    const nextStatus = isCatalogPublished ? 'hidden' : 'published';
    const nextProduct = applyProductCatalogStatusChange(currentProduct, nextStatus);
    await runValidatedMutation(
      'catalog',
      nextProduct,
      async () => {
        await toggleMobileProductCatalog(
          String(currentProduct.id),
          isCatalogPublished ? 'published' : 'hidden',
          false,
          undefined,
          true
        );
      },
      (err) => getProductCatalogMutationFailureNotice(err).message
    );
  };

  const handleToggleVariationErp = async (variationKey: string, currentActive: boolean) => {
    if (!currentProduct?.id || isNonConventional) return;
    const targetVariation = usableVariations.find((v, idx) =>
      matchesSaveResultVariation(v, variationKey, idx)
    );
    if (!targetVariation?.id) return;
    const nextActive = !currentActive;
    const nextProduct = applyVariationErpActiveChange(currentProduct, variationKey, nextActive);
    await runValidatedMutation(
      `erp:${variationKey}`,
      nextProduct,
      async () => {
        await toggleMobileProductActive(
          String(currentProduct.id),
          currentActive,
          !targetVariation.isVirtual,
          String(targetVariation.id),
          Boolean(targetVariation.isVirtual)
        );
      },
      (err) => (err instanceof Error ? err.message : 'Erro ao atualizar variação no ERP.')
    );
  };

  const handleToggleVariationCatalog = async (
    variationKey: string,
    currentPublished: boolean
  ) => {
    if (!currentProduct?.id || !canPublishToCatalog) return;
    const targetVariation = usableVariations.find((v, idx) =>
      matchesSaveResultVariation(v, variationKey, idx)
    );
    if (!targetVariation?.id) return;
    const nextStatus = currentPublished ? 'hidden' : 'published';

    if (nextStatus === 'published') {
      if (currentCatalogReadiness.status !== 'ready') {
        Alert.alert('Aguarde', 'Verificando os requisitos da categoria para publicação.');
        return;
      }
      const readiness = evaluateSaveResultVariationCatalogReadiness(
        currentProduct,
        targetVariation,
        currentCatalogReadiness.requirements || [],
        { categoryRequirementsVerified: true }
      );
      if (!readiness.isValid) {
        Alert.alert(
          'Pendências no Catálogo',
          readiness.errorMessage || 'Complete os requisitos desta variação antes de publicar.'
        );
        return;
      }
    }

    const nextProduct = applyVariationCatalogStatusChange(currentProduct, variationKey, nextStatus);
    await runValidatedMutation(
      `catalog:${variationKey}`,
      nextProduct,
      async () => {
        await toggleMobileProductCatalog(
          String(currentProduct.id),
          currentPublished ? 'published' : 'hidden',
          !targetVariation.isVirtual,
          targetVariation.isVirtual ? undefined : String(targetVariation.id),
          true
        );
      },
      (err) => getProductCatalogMutationFailureNotice(err).message
    );
  };

  const handleFinish = async () => {
    if (isBusy) return;
    if (!currentProduct?.id) {
      onClose();
      return;
    }
    await form.validateAndRun(
      buildSavedProductSchemaInput(currentProduct),
      async () => {
        onClose();
      },
      (errors) => {
        setActionError(
          Object.values(flattenFormErrors(errors))[0] || 'Confira os dados salvos.'
        );
      }
    );
  };

  const erpActiveCount = usableVariations.filter((variation) =>
    isSaveResultVariationErpActive(currentProduct, variation)
  ).length;
  const catalogPublishedCount = usableVariations.filter((variation) =>
    isSaveResultVariationCatalogPublished(variation)
  ).length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isFullscreen ? 'slide' : 'fade'}
      onRequestClose={() => {
        if (!isBusy) onClose();
      }}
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
              ? [
                  styles.sheetFullscreen,
                  { paddingTop: insets.top, paddingBottom: insets.bottom },
                ]
              : [
                  styles.sheetCentered,
                  { width: modalWidth, maxHeight: Math.round(height * 0.9) },
                ],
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

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
          >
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
              <>
                {isMultiVariation ? (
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
                          catalogReadinessStatus={currentCatalogReadiness.status}
                          catalogRequirements={currentCatalogReadiness.requirements || []}
                          updatingActionKey={updatingActionKey}
                          disabled={isBusy}
                          halfWidth={isTwoColumn}
                          onToggleErp={handleToggleVariationErp}
                          onToggleCatalog={handleToggleVariationCatalog}
                        />
                      ))}
                    </View>
                  </>
                ) : (
                  <MobileProductSaveResultSimpleChannels
                    dark={dark}
                    isTwoColumn={isTwoColumn}
                    isNonConventional={isNonConventional}
                    isERPActive={isERPActive}
                    isCatalogPublished={isCatalogPublished}
                    canPublishToCatalog={canPublishToCatalog}
                    erpCheck={checkProductErpLegibility(currentProduct)}
                    catalogReadinessStatus={currentCatalogReadiness.status}
                    catalogCheck={catalogCheck}
                    updatingActionKey={updatingActionKey}
                    disabled={isBusy}
                    onToggleErp={handleToggleSimpleErp}
                    onToggleCatalog={handleToggleSimpleCatalog}
                  />
                )}
              </>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, dark && styles.footerDark]}>
            {Boolean(actionError) && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText} accessibilityRole="alert">
                  {actionError}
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
              onPress={handleFinish}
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
