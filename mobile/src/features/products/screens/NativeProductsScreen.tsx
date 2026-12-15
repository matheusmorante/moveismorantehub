import { Package } from 'lucide-react-native';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../../contexts/AuthContext';
import { NativeCategoriesScreen } from '../categories';
import { ProductsHeader } from '../components/ProductsHeader';
import type { ProductListMode } from '../components/header/ProductsHeaderModeSelector';
import { useMobileProducts } from '../hooks/useMobileProducts';
import { useNativeProductsScreenActions } from '../hooks/useNativeProductsScreenActions';
import { NativeMetaCatalogScreen } from './NativeMetaCatalogScreen';
import { ProductModulesMenu } from './ProductModulesMenu';
import { NativeProductListSection } from './NativeProductListSection';
import { ProductScreenOverlays } from './ProductScreenOverlays';
import { canShowMobileLinkedProductOrders } from '../domain/mobileProductCardRules';
import { resolveNativeProductsPermissions } from '../domain/nativeProductsPermissions';
import { styles } from './nativeProductsScreen.styles';

interface Props {
  isDarkMode: boolean;
  userProfile?: any;
  mode?: ProductListMode;
}

/** Root products screen orchestrating mode selection, catalog list, categories, and overlays. */
export const NativeProductsScreen: React.FC<Props> = ({ isDarkMode, mode }) => {
  const [screenMode, setScreenMode] = useState<ProductListMode>(mode ?? 'standard');
  const [selectedMode, setSelectedMode] = useState<ProductListMode | null>(mode ?? null);
  const [showMetaCatalog, setShowMetaCatalog] = useState(false);
  const [showAttributesModal, setShowAttributesModal] = useState(false);
  const { canUseProductPermission, canUsePermission, isAdmin, userProfile, loadingProfile } = useAuth();

  const perms = useMemo(
    () =>
      resolveNativeProductsPermissions({
        userProfile,
        canUseProductPermission,
        canUsePermission,
      }),
    [userProfile, canUseProductPermission, canUsePermission]
  );

  const activeMode = perms.availableModes.includes(screenMode)
    ? screenMode
    : (perms.availableModes[0] ?? screenMode);
  const selectMode = (nextMode: ProductListMode) => {
    setScreenMode(nextMode);
    setSelectedMode(nextMode);
  };
  const returnToMenu = () => setSelectedMode(null);
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView>(null);

  const isProductListEnabled =
    selectedMode !== null && activeMode !== 'categories' && perms.availableModes.includes(activeMode);
  const productsHook = useMobileProducts(
    activeMode === 'composition' ? 'composition' : 'standard',
    isProductListEnabled,
    perms.canViewCompositions,
    isAdmin,
    !loadingProfile,
    { includeTrashEligibility: perms.canDeleteProductsFromCardActions && !perms.isLabelOnlyProfile }
  );

  const canViewLinkedProductOrders = canShowMobileLinkedProductOrders({
    canEditProducts: perms.canEditProducts,
    isLabelOnlyProfile: perms.isLabelOnlyProfile,
    showTrash: productsHook.showTrash,
  });

  const actions = useNativeProductsScreenActions({
    canEditProducts: perms.canEditProducts,
    canCreateComposition: perms.canCreateComposition,
    canDeleteProducts: perms.canDeleteProducts,
    canDeleteProductsFromCardActions: perms.canDeleteProductsFromCardActions,
    isLabelOnlyProfile: perms.isLabelOnlyProfile,
    showTrash: productsHook.showTrash,
    showTestProducts: productsHook.showTestProducts,
    refresh: productsHook.refresh,
    handleRestoreFromTrash: productsHook.handleRestoreFromTrash,
    handleDelete: productsHook.handleDelete,
    handleMoveToTrash: productsHook.handleMoveToTrash,
    handleSave: productsHook.handleSave,
    handleAutoSave: productsHook.handleAutoSave,
  });

  const topInset =
    Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0) + 8;

  useEffect(() => {
    if (activeMode !== screenMode) setScreenMode(activeMode);
  }, [activeMode, screenMode]);

  useEffect(() => {
    if (selectedMode !== null && !perms.availableModes.includes(selectedMode)) {
      setSelectedMode(null);
    }
  }, [perms.availableModes, selectedMode]);

  useEffect(() => {
    if (!perms.canDeleteProducts && productsHook.showTrash) productsHook.setShowTrash(false);
  }, [perms.canDeleteProducts, productsHook.showTrash, productsHook.setShowTrash]);

  const handlePageChange = (page: number) => {
    productsHook.setCurrentPage(page);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <View style={[styles.container, isDarkMode && styles.dark, { paddingTop: topInset }]}>
      {showMetaCatalog && perms.canViewMetaCatalog ? (
        <NativeMetaCatalogScreen
          dark={isDarkMode}
          isAdmin={isAdmin}
          onBack={() => setShowMetaCatalog(false)}
          onOpenErpPanel={actions.handleOpenMetaCatalogInErp}
        />
      ) : !perms.hasProductModules ? (
        <View style={styles.empty}>
          <Package size={40} color="#2563eb" />
          <Text style={[styles.emptyText, isDarkMode && styles.loading]}>
            Recursos de produtos disponíveis para este perfil
          </Text>
          {perms.canViewWhatsAppMarketplace && (
            <TouchableOpacity
              onPress={actions.handleOpenWhatsAppMarketplace}
              style={styles.retryButton}
              accessibilityRole="button"
            >
              <Text style={styles.retryButtonText}>Abrir Marketplace WhatsApp</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : selectedMode === null ? (
        <ProductModulesMenu
          availableModes={perms.availableModes}
          isDarkMode={isDarkMode}
          selectMode={selectMode}
          canViewCharacteristics={perms.canViewCharacteristics}
          canViewMetaCatalog={perms.canViewMetaCatalog}
          onOpenCharacteristics={() => setShowAttributesModal(true)}
          onOpenMetaCatalog={() => { if (perms.canViewMetaCatalog) setShowMetaCatalog(true); }}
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
            onNewProduct={actions.handleOpenNew}
            canCreateProduct={perms.canEditProducts}
            canCreateComposition={perms.canCreateComposition}
            canViewWhatsAppMarketplace={perms.canViewWhatsAppMarketplace}
            onOpenWhatsAppMarketplace={actions.handleOpenWhatsAppMarketplace}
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
          canEditProducts={perms.canEditProducts}
          canCreateComposition={perms.canCreateComposition}
          canViewWhatsAppMarketplace={perms.canViewWhatsAppMarketplace}
          canDeleteProducts={perms.canDeleteProducts}
          canDeleteProductsFromCardActions={perms.canDeleteProductsFromCardActions}
          hideCatalogPublicationStatus={perms.hideCatalogPublicationStatus}
          canPrintLabels={perms.canPrintLabels}
          canViewDetails={perms.canViewDetails}
          canViewLinkedProductOrders={canViewLinkedProductOrders}
          isLabelOnlyProfile={perms.isLabelOnlyProfile}
          onBack={returnToMenu}
          onNewProduct={actions.handleOpenNew}
          onNewComposition={actions.handleOpenNewComposition}
          onOpenWhatsAppMarketplace={actions.handleOpenWhatsAppMarketplace}
          onRestoreProductFromTrash={actions.handleRestoreProductFromTrash}
          onMoveProductToTrash={actions.handleMoveProductToTrash}
          onEditProduct={actions.handleOpenEdit}
          onDeleteProduct={actions.handleDeleteProduct}
          onDuplicateProduct={actions.handleDuplicate}
          onViewDetails={actions.setDetailsProduct}
          onShowOrders={actions.setOrdersProduct}
          onMoveVariation={(variation, parentProduct) => actions.setVariationToMove({ variation, parentProduct })}
          onMergeVariation={(variation, parentProduct) => actions.setVariationToMerge({ variation, parentProduct })}
          onPageChange={handlePageChange}
        />
      )}

      <ProductScreenOverlays
        productForm={{
          visible: actions.showFormModal && perms.canEditProducts,
          product: actions.editingProduct,
          initialData: actions.newProductInitialData,
          dark: isDarkMode,
          onClose: actions.handleProductFormClose,
          onSave: actions.handleProductFormSave,
          onFinalized: actions.handleProductFormFinalized,
          onAutoSave: actions.handleProductFormAutoSave,
        }}
        saveResultModal={{
          visible: Boolean(actions.saveResultState),
          product: actions.saveResultState?.product || null,
          loading: Boolean(actions.saveResultState?.loading),
          loadError: actions.saveResultState?.error || null,
          onRetryLoad: actions.saveResultState?.productId
            ? () => { void actions.openSaveResultForProduct(actions.saveResultState!.productId); }
            : undefined,
          dark: isDarkMode,
          canPublishToCatalog:
            perms.canEditProducts && !perms.isStockistOnly && !perms.hideCatalogPublicationStatus,
          onProductChanged: (updatedProduct) => {
            actions.setSaveResultState((current) =>
              current ? { ...current, product: updatedProduct } : current
            );
          },
          onClose: actions.handleSaveResultClose,
        }}
        loadingProductForEdit={actions.loadingProductForEdit}
        attributesManager={{
          visible: showAttributesModal && perms.canViewCharacteristics,
          dark: isDarkMode,
          onClose: () => setShowAttributesModal(false),
        }}
        linkedOrders={{
          visible: Boolean(actions.ordersProduct) && canViewLinkedProductOrders,
          dark: isDarkMode,
          product: actions.ordersProduct,
          onClose: () => actions.setOrdersProduct(null),
        }}
        productDetails={{
          visible: Boolean(actions.detailsProduct) && perms.canViewDetails,
          dark: isDarkMode,
          product: actions.detailsProduct,
          onClose: () => actions.setDetailsProduct(null),
        }}
        moveVariation={{
          visible: Boolean(actions.variationToMove) && perms.canEditProducts && !perms.isLabelOnlyProfile,
          dark: isDarkMode,
          variation: actions.variationToMove?.variation || null,
          parentProduct: actions.variationToMove?.parentProduct || null,
          onClose: () => actions.setVariationToMove(null),
          onMoved: productsHook.refresh,
        }}
        mergeVariation={{
          visible: Boolean(actions.variationToMerge) && perms.canEditProducts && !perms.isLabelOnlyProfile,
          dark: isDarkMode,
          variation: actions.variationToMerge?.variation || null,
          parentProduct: actions.variationToMerge?.parentProduct || null,
          onClose: () => actions.setVariationToMerge(null),
          onMerged: productsHook.refresh,
        }}
      />
    </View>
  );
};
