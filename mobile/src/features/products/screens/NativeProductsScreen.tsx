import { Package } from 'lucide-react-native';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  isProductIdentificationLabelOnlyProfile,
  isStockistOnlyProductProfile,
  shouldHideProductCatalogPublicationStatus,
} from '../../../../../shared-utils/productPermissions';
import { useAuth } from '../../../contexts/AuthContext';
import { WEB_URL } from '../../../services/supabaseClient';
import { NativeCategoriesScreen } from '../categories';
import { ProductsHeader } from '../components/ProductsHeader';
import type { ProductListMode } from '../components/header/ProductsHeaderModeSelector';
import { useMobileProducts } from '../hooks/useMobileProducts';
import { NativeMetaCatalogScreen } from './NativeMetaCatalogScreen';
import { ProductModulesMenu } from './ProductModulesMenu';
import { NativeProductListSection } from './NativeProductListSection';
import { ProductScreenOverlays } from './ProductScreenOverlays';
import {
  canShowMobileLinkedProductOrders,
  canShowMobileProductDeletionActions,
  runMobileProductDeleteAction,
  runMobileProductRestoreAction,
} from '../domain/mobileProductCardRules';
import { loadFullProductForForm } from './loadFullProductForForm';
import { prepareMobileProductDuplicationDraft } from './prepareMobileProductDuplicationDraft';
import { styles } from './nativeProductsScreen.styles';

interface Props {
  isDarkMode: boolean;
  userProfile?: any;
  mode?: ProductListMode;
}

export const NativeProductsScreen: React.FC<Props> = ({
  isDarkMode,
  mode,
}) => {
  const [screenMode, setScreenMode] = useState<ProductListMode>(mode ?? 'standard');
  const [selectedMode, setSelectedMode] = useState<ProductListMode | null>(mode ?? null);
  const [showMetaCatalog, setShowMetaCatalog] = useState(false);
  const [showAttributesModal, setShowAttributesModal] = useState(false);
  const { canUseProductPermission, canUsePermission, isAdmin, userProfile, loadingProfile } = useAuth();
  const isStockistOnly = isStockistOnlyProductProfile(userProfile);
  const canViewCatalog = canUseProductPermission('viewProducts');
  const canEditProducts = canUseProductPermission('productConfig');
  const canDeleteProducts = canUseProductPermission('deleteProducts');
  const canDeleteProductsFromCardActions = canShowMobileProductDeletionActions({
    canEditProducts,
    canDeleteProducts,
  });
  const canViewCompositions = !isStockistOnly && canUseProductPermission('viewProductCompositions');
  const canCreateComposition = canEditProducts && !isStockistOnly;
  const canViewCategories = !isStockistOnly && canUseProductPermission('viewProductCategories');
  const canViewCharacteristics = canUseProductPermission('viewProductCharacteristics');
  const canViewMetaCatalog = canUsePermission('viewMetaCatalog', ['manager']);
  const canViewWhatsAppMarketplace = canUsePermission('viewWhatsAppMarketplace', ['manager']);
  const canPrintLabels = canUseProductPermission('printProductIdentificationLabels');
  const userRoles = Array.isArray(userProfile?.roles) ? userProfile.roles : [userProfile?.role];
  const isLabelOnlyProfile = isProductIdentificationLabelOnlyProfile(userRoles);
  const hideCatalogPublicationStatus = shouldHideProductCatalogPublicationStatus(userProfile);
  const canViewDetails =
    !canEditProducts && !isLabelOnlyProfile && (canViewCatalog || canViewCompositions);
  const availableModes = useMemo(() => {
    const modes: ProductListMode[] = [];
    if (canViewCatalog) modes.push('standard');
    else if (canViewCompositions) modes.push('composition');
    if (canViewCategories) modes.push('categories');
    return modes;
  }, [canViewCatalog, canViewCategories, canViewCompositions]);
  const hasProductModules =
    availableModes.length > 0 || canViewCharacteristics || canViewMetaCatalog;
  const activeMode = availableModes.includes(screenMode)
    ? screenMode
    : (availableModes[0] ?? screenMode);
  const selectMode = (nextMode: ProductListMode) => {
    setScreenMode(nextMode);
    setSelectedMode(nextMode);
  };
  const returnToMenu = () => setSelectedMode(null);
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);
  const isProductListEnabled =
    selectedMode !== null && activeMode !== 'categories' && availableModes.includes(activeMode);
  const productsHook = useMobileProducts(
    activeMode === 'composition' ? 'composition' : 'standard',
    isProductListEnabled,
    canViewCompositions,
    isAdmin,
    !loadingProfile,
    { includeTrashEligibility: canDeleteProductsFromCardActions && !isLabelOnlyProfile },
  );
  const canViewLinkedProductOrders = canShowMobileLinkedProductOrders({
    canEditProducts,
    isLabelOnlyProfile,
    showTrash: productsHook.showTrash,
  });
  const handleRestoreProductFromTrash = useCallback(
    (productId: string) => {
      runMobileProductRestoreAction({
        canDeleteProducts,
        productId,
        onRestore: productsHook.handleRestoreFromTrash,
        onPermissionDenied: () =>
          Alert.alert('Permissão insuficiente', 'Seu perfil não permite reativar produtos.'),
      });
    },
    [canDeleteProducts, productsHook.handleRestoreFromTrash]
  );
  const handleDeleteProduct = useCallback(
    (productId: string, isDraft = false) =>
      runMobileProductDeleteAction({
        canDeleteProducts:
          canDeleteProductsFromCardActions && !productsHook.showTrash && !isLabelOnlyProfile,
        productId,
        isDraft,
        onDelete: productsHook.handleDelete,
        onPermissionDenied: () =>
          Alert.alert(
            'Permissão insuficiente',
            isDraft
              ? 'Seu perfil não permite descartar rascunhos.'
              : 'Seu perfil não permite excluir ou desativar produtos.'
          ),
      }),
    [
      canDeleteProductsFromCardActions,
      isLabelOnlyProfile,
      productsHook.handleDelete,
      productsHook.showTrash,
    ]
  );
  const handleMoveProductToTrash = useCallback(
    (productId: string) =>
      runMobileProductDeleteAction({
        canDeleteProducts:
          canDeleteProductsFromCardActions && !productsHook.showTrash && !isLabelOnlyProfile,
        productId,
        isDraft: false,
        onDelete: productsHook.handleMoveToTrash,
        onPermissionDenied: () =>
          Alert.alert(
            'Permissão insuficiente',
            'Seu perfil não permite mover produtos para a lixeira.'
          ),
      }),
    [
      canDeleteProductsFromCardActions,
      isLabelOnlyProfile,
      productsHook.handleMoveToTrash,
      productsHook.showTrash,
    ]
  );
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [newProductInitialData, setNewProductInitialData] = useState<
    Record<string, any> | undefined
  >(undefined);
  const [showFormModal, setShowFormModal] = useState(false);
  const [ordersProduct, setOrdersProduct] = useState<any | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<any | null>(null);
  const [loadingProductForEdit, setLoadingProductForEdit] = useState(false);
  const [variationToMove, setVariationToMove] = useState<{
    variation: any;
    parentProduct: any;
  } | null>(null);
  const [variationToMerge, setVariationToMerge] = useState<{
    variation: any;
    parentProduct: any;
  } | null>(null);
  const [saveResultState, setSaveResultState] = useState<{
    productId: string;
    product: any | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const autoSavedProductFormRef = useRef(false);

  const openSaveResultForProduct = useCallback(
    async (productId: string) => {
      setSaveResultState({ productId, product: null, loading: true, error: null });
      try {
        const fullProduct = await loadFullProductForForm(
          productId,
          productsHook.showTestProducts,
          'edicao'
        );
        setSaveResultState((current) =>
          current?.productId === productId
            ? { productId, product: fullProduct, loading: false, error: null }
            : current
        );
      } catch (err: any) {
        setSaveResultState((current) =>
          current?.productId === productId
            ? {
                productId,
                product: null,
                loading: false,
                error: err?.message || 'Não foi possível carregar o resumo do cadastro salvo.',
              }
            : current
        );
      }
    },
    [productsHook.showTestProducts]
  );

  const handleProductFormFinalized = useCallback(
    ({ productId }: { productId: string }) => openSaveResultForProduct(productId),
    [openSaveResultForProduct]
  );

  const handleSaveResultClose = useCallback(() => {
    setSaveResultState(null);
    void productsHook.refresh();
  }, [productsHook.refresh]);

  const handleProductFormSave = useCallback(
    (productData: any) => {
      autoSavedProductFormRef.current = false;
      return productsHook.handleSave(productData);
    },
    [productsHook.handleSave]
  );

  const handleProductFormAutoSave = useCallback(
    (productData: any) => {
      autoSavedProductFormRef.current = true;
      return productsHook.handleAutoSave(productData);
    },
    [productsHook.handleAutoSave]
  );

  const handleProductFormClose = useCallback(() => {
    if (autoSavedProductFormRef.current) {
      autoSavedProductFormRef.current = false;
      void productsHook.refresh();
    }
    setShowFormModal(false);
    setEditingProduct(null);
    setNewProductInitialData(undefined);
  }, [productsHook.refresh]);

  const topInset =
    Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0) + 8;

  useEffect(() => {
    if (activeMode !== screenMode) setScreenMode(activeMode);
  }, [activeMode, screenMode]);

  useEffect(() => {
    if (selectedMode !== null && !availableModes.includes(selectedMode)) {
      setSelectedMode(null);
    }
  }, [availableModes, selectedMode]);

  useEffect(() => {
    if (!canDeleteProducts && productsHook.showTrash) productsHook.setShowTrash(false);
  }, [canDeleteProducts, productsHook.showTrash, productsHook.setShowTrash]);

  const handlePageChange = (page: number) => {
    productsHook.setCurrentPage(page);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleOpenNew = () => {
    if (!canEditProducts) return;
    autoSavedProductFormRef.current = false;
    setEditingProduct(null);
    setNewProductInitialData(undefined);
    setShowFormModal(true);
  };

  const handleOpenEdit = async (prod: any) => {
    if (!canEditProducts) return;
    autoSavedProductFormRef.current = false;
    setLoadingProductForEdit(true);
    try {
      const fullProduct = await loadFullProductForForm(
        String(prod.id),
        productsHook.showTestProducts,
        'edicao'
      );
      const requestedVariationId = String(prod.selectedVariationId || '');
      const selectedVariationExists = Boolean(
        requestedVariationId &&
          fullProduct.allVariations?.some(
            (variation: any) => String(variation.id) === requestedVariationId
          )
      );
      setEditingProduct(
        selectedVariationExists
          ? { ...fullProduct, selectedVariationId: requestedVariationId }
          : fullProduct
      );
      setNewProductInitialData(undefined);
      setShowFormModal(true);
    } catch (error: any) {
      Alert.alert(
        'Não foi possível abrir o produto',
        error?.message || 'Atualize a lista e tente novamente.'
      );
    } finally {
      setLoadingProductForEdit(false);
    }
  };

  const handleDuplicate = async (prod: any) => {
    if (!canEditProducts) return;
    setLoadingProductForEdit(true);
    try {
      const duplicateDraft = await prepareMobileProductDuplicationDraft(
        String(prod.id),
        productsHook.showTestProducts,
        (error) => {
          console.warn('[NativeProductsScreen] Não foi possível criar cópias independentes das fotos:', error);
          Alert.alert('Fotos mantidas', 'Não foi possível copiar as fotos; as originais foram mantidas.');
        }
      );
      setEditingProduct(duplicateDraft);
      setNewProductInitialData(undefined);
      setShowFormModal(true);
    } catch (error: any) {
      Alert.alert('Não foi possível duplicar', error?.message || 'Tente novamente.');
    } finally {
      setLoadingProductForEdit(false);
    }
  };

  const handleOpenMetaCatalog = () => {
    if (!canViewMetaCatalog) return;
    setShowMetaCatalog(true);
  };

  const handleOpenMetaCatalogInErp = () => {
    Linking.openURL(`${WEB_URL}/products/meta-catalog`).catch(() => {
      Alert.alert('Não foi possível abrir o Catálogo Meta', 'Tente novamente mais tarde.');
    });
  };

  const handleOpenWhatsAppMarketplace = () => {
    Linking.openURL(`${WEB_URL}/registrations/whatsapp-marketplace`).catch(() => {
      Alert.alert('Não foi possível abrir o Marketplace WhatsApp', 'Tente novamente mais tarde.');
    });
  };

  return (
    <View style={[styles.container, isDarkMode && styles.dark, { paddingTop: topInset }]}>
      {showMetaCatalog && canViewMetaCatalog ? (
        <NativeMetaCatalogScreen
          dark={isDarkMode}
          isAdmin={isAdmin}
          onBack={() => setShowMetaCatalog(false)}
          onOpenErpPanel={handleOpenMetaCatalogInErp}
        />
      ) : !hasProductModules ? (
        <View style={styles.empty}>
          <Package size={40} color="#2563eb" />
          <Text style={[styles.emptyText, isDarkMode && styles.loading]}>
            Recursos de produtos disponíveis para este perfil
          </Text>
          {canViewWhatsAppMarketplace && (
            <TouchableOpacity
              onPress={handleOpenWhatsAppMarketplace}
              style={styles.retryButton}
              accessibilityRole="button"
            >
              <Text style={styles.retryButtonText}>Abrir Marketplace WhatsApp</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : selectedMode === null ? (
        <ProductModulesMenu
          availableModes={availableModes}
          isDarkMode={isDarkMode}
          selectMode={selectMode}
          canViewCharacteristics={canViewCharacteristics}
          canViewMetaCatalog={canViewMetaCatalog}
          onOpenCharacteristics={() => setShowAttributesModal(true)}
          onOpenMetaCatalog={handleOpenMetaCatalog}
        />
      ) : activeMode === 'categories' ? (
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          <ProductsHeader
            mode={activeMode}
            onBack={returnToMenu}
            dark={isDarkMode}
            search=""
            totalCount={0}
            onSearch={() => {}}
            onNewProduct={handleOpenNew}
            canCreateProduct={canEditProducts}
            canCreateComposition={canCreateComposition}
            canViewWhatsAppMarketplace={canViewWhatsAppMarketplace}
            onOpenWhatsAppMarketplace={handleOpenWhatsAppMarketplace}
            statusFilter="all"
            showDeactivated={false}
            onToggleDeactivated={() => {}}
          />
          <NativeCategoriesScreen dark={isDarkMode} />
        </View>
      ) : (
        <NativeProductListSection
          scrollViewRef={scrollViewRef}
          activeMode={activeMode}
          isDarkMode={isDarkMode}
          productsHook={productsHook}
          canEditProducts={canEditProducts}
          canCreateComposition={canCreateComposition}
          canViewWhatsAppMarketplace={canViewWhatsAppMarketplace}
          canDeleteProducts={canDeleteProducts}
          canDeleteProductsFromCardActions={canDeleteProductsFromCardActions}
          hideCatalogPublicationStatus={hideCatalogPublicationStatus}
          canPrintLabels={canPrintLabels}
          canViewDetails={canViewDetails}
          canViewLinkedProductOrders={canViewLinkedProductOrders}
          isLabelOnlyProfile={isLabelOnlyProfile}
          onBack={returnToMenu}
          onNewProduct={handleOpenNew}
          onNewComposition={() => {
            if (!canCreateComposition) return;
            setEditingProduct(null);
            setNewProductInitialData({ itemType: 'composition' });
            setShowFormModal(true);
          }}
          onOpenWhatsAppMarketplace={handleOpenWhatsAppMarketplace}
          onRestoreProductFromTrash={handleRestoreProductFromTrash}
          onMoveProductToTrash={handleMoveProductToTrash}
          onEditProduct={handleOpenEdit}
          onDeleteProduct={handleDeleteProduct}
          onDuplicateProduct={handleDuplicate}
          onViewDetails={setDetailsProduct}
          onShowOrders={setOrdersProduct}
          onMoveVariation={(variation, parentProduct) =>
            setVariationToMove({ variation, parentProduct })
          }
          onMergeVariation={(variation, parentProduct) =>
            setVariationToMerge({ variation, parentProduct })
          }
          onPageChange={handlePageChange}
        />
      )}

      <ProductScreenOverlays
        productForm={{
          visible: showFormModal && canEditProducts,
          product: editingProduct,
          initialData: newProductInitialData,
          dark: isDarkMode,
          onClose: handleProductFormClose,
          onSave: handleProductFormSave,
          onFinalized: handleProductFormFinalized,
          onAutoSave: handleProductFormAutoSave,
        }}
        saveResultModal={{
          visible: Boolean(saveResultState),
          product: saveResultState?.product || null,
          loading: Boolean(saveResultState?.loading),
          loadError: saveResultState?.error || null,
          onRetryLoad: saveResultState?.productId
            ? () => {
                void openSaveResultForProduct(saveResultState.productId);
              }
            : undefined,
          dark: isDarkMode,
          canPublishToCatalog:
            canEditProducts && !isStockistOnly && !hideCatalogPublicationStatus,
          onProductChanged: (updatedProduct) => {
            setSaveResultState((current) =>
              current ? { ...current, product: updatedProduct } : current
            );
          },
          onClose: handleSaveResultClose,
        }}
        loadingProductForEdit={loadingProductForEdit}
        attributesManager={{
          visible: showAttributesModal && canViewCharacteristics,
          dark: isDarkMode,
          onClose: () => setShowAttributesModal(false),
        }}
        linkedOrders={{
          visible: Boolean(ordersProduct) && canViewLinkedProductOrders,
          dark: isDarkMode,
          product: ordersProduct,
          onClose: () => setOrdersProduct(null),
        }}
        productDetails={{
          visible: Boolean(detailsProduct) && canViewDetails,
          dark: isDarkMode,
          product: detailsProduct,
          onClose: () => setDetailsProduct(null),
        }}
        moveVariation={{
          visible: Boolean(variationToMove) && canEditProducts && !isLabelOnlyProfile,
          dark: isDarkMode,
          variation: variationToMove?.variation || null,
          parentProduct: variationToMove?.parentProduct || null,
          onClose: () => setVariationToMove(null),
          onMoved: productsHook.refresh,
        }}
        mergeVariation={{
          visible: Boolean(variationToMerge) && canEditProducts && !isLabelOnlyProfile,
          dark: isDarkMode,
          variation: variationToMerge?.variation || null,
          parentProduct: variationToMerge?.parentProduct || null,
          onClose: () => setVariationToMerge(null),
          onMerged: productsHook.refresh,
        }}
      />
    </View>
  );
};
