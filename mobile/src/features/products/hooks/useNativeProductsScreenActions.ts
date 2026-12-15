import { useCallback, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { WEB_URL } from '../../../services/supabaseClient';
import {
  runMobileProductDeleteAction,
  runMobileProductRestoreAction,
} from '../domain/mobileProductCardRules';
import { loadFullProductForForm } from '../screens/loadFullProductForForm';
import { prepareMobileProductDuplicationDraft } from '../screens/prepareMobileProductDuplicationDraft';

interface UseNativeProductsScreenActionsParams {
  canEditProducts: boolean;
  canCreateComposition: boolean;
  canDeleteProducts: boolean;
  canDeleteProductsFromCardActions: boolean;
  isLabelOnlyProfile: boolean;
  showTrash: boolean;
  showTestProducts: boolean;
  refresh: () => Promise<void> | void;
  handleRestoreFromTrash: (id: string) => any;
  handleDelete: (id: string, isDraft?: boolean) => any;
  handleMoveToTrash: (id: string) => any;
  handleSave: (data: any) => Promise<string | void>;
  handleAutoSave: (data: any) => Promise<any>;
}

/**
 * Manages modal overlays, edit/duplicate loading, save-result flow, and deletion actions on NativeProductsScreen.
 */
export function useNativeProductsScreenActions({
  canEditProducts,
  canCreateComposition,
  canDeleteProducts,
  canDeleteProductsFromCardActions,
  isLabelOnlyProfile,
  showTrash,
  showTestProducts,
  refresh,
  handleRestoreFromTrash,
  handleDelete,
  handleMoveToTrash,
  handleSave,
  handleAutoSave,
}: UseNativeProductsScreenActionsParams) {
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [newProductInitialData, setNewProductInitialData] = useState<Record<string, any> | undefined>(
    undefined
  );
  const [showFormModal, setShowFormModal] = useState(false);
  const [ordersProduct, setOrdersProduct] = useState<any | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<any | null>(null);
  const [loadingProductForEdit, setLoadingProductForEdit] = useState(false);
  const [variationToMove, setVariationToMove] = useState<{ variation: any; parentProduct: any } | null>(null);
  const [variationToMerge, setVariationToMerge] = useState<{ variation: any; parentProduct: any } | null>(null);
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
        const fullProduct = await loadFullProductForForm(productId, showTestProducts, 'edicao');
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
    [showTestProducts]
  );

  const handleProductFormFinalized = useCallback(
    ({ productId }: { productId: string }) => openSaveResultForProduct(productId),
    [openSaveResultForProduct]
  );

  const handleSaveResultClose = useCallback(() => {
    setSaveResultState(null);
    void refresh();
  }, [refresh]);

  const handleProductFormSave = useCallback(
    (productData: any) => {
      autoSavedProductFormRef.current = false;
      return handleSave(productData);
    },
    [handleSave]
  );

  const handleProductFormAutoSave = useCallback(
    (productData: any) => {
      autoSavedProductFormRef.current = true;
      return handleAutoSave(productData);
    },
    [handleAutoSave]
  );

  const handleProductFormClose = useCallback(() => {
    if (autoSavedProductFormRef.current) {
      autoSavedProductFormRef.current = false;
      void refresh();
    }
    setShowFormModal(false);
    setEditingProduct(null);
    setNewProductInitialData(undefined);
  }, [refresh]);

  const handleRestoreProductFromTrash = useCallback(
    (productId: string) => {
      runMobileProductRestoreAction({
        canDeleteProducts,
        productId,
        onRestore: handleRestoreFromTrash,
        onPermissionDenied: () =>
          Alert.alert('Permissão insuficiente', 'Seu perfil não permite reativar produtos.'),
      });
    },
    [canDeleteProducts, handleRestoreFromTrash]
  );

  const handleDeleteProduct = useCallback(
    (productId: string, isDraft = false) =>
      runMobileProductDeleteAction({
        canDeleteProducts: canDeleteProductsFromCardActions && !showTrash && !isLabelOnlyProfile,
        productId,
        isDraft,
        onDelete: handleDelete,
        onPermissionDenied: () =>
          Alert.alert(
            'Permissão insuficiente',
            isDraft
              ? 'Seu perfil não permite descartar rascunhos.'
              : 'Seu perfil não permite excluir ou desativar produtos.'
          ),
      }),
    [canDeleteProductsFromCardActions, isLabelOnlyProfile, handleDelete, showTrash]
  );

  const handleMoveProductToTrash = useCallback(
    (productId: string) =>
      runMobileProductDeleteAction({
        canDeleteProducts: canDeleteProductsFromCardActions && !showTrash && !isLabelOnlyProfile,
        productId,
        isDraft: false,
        onDelete: handleMoveToTrash,
        onPermissionDenied: () =>
          Alert.alert('Permissão insuficiente', 'Seu perfil não permite mover produtos para a lixeira.'),
      }),
    [canDeleteProductsFromCardActions, isLabelOnlyProfile, handleMoveToTrash, showTrash]
  );

  const handleOpenNew = () => {
    if (!canEditProducts) return;
    autoSavedProductFormRef.current = false;
    setEditingProduct(null);
    setNewProductInitialData(undefined);
    setShowFormModal(true);
  };

  const handleOpenNewComposition = () => {
    if (!canCreateComposition) return;
    autoSavedProductFormRef.current = false;
    setEditingProduct(null);
    setNewProductInitialData({ itemType: 'composition' });
    setShowFormModal(true);
  };

  const handleOpenEdit = async (prod: any) => {
    if (!canEditProducts) return;
    autoSavedProductFormRef.current = false;
    setLoadingProductForEdit(true);
    try {
      const fullProduct = await loadFullProductForForm(String(prod.id), showTestProducts, 'edicao');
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
      Alert.alert('Não foi possível abrir o produto', error?.message || 'Atualize a lista e tente novamente.');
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
        showTestProducts,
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

  return {
    editingProduct,
    newProductInitialData,
    showFormModal,
    ordersProduct,
    setOrdersProduct,
    detailsProduct,
    setDetailsProduct,
    loadingProductForEdit,
    variationToMove,
    setVariationToMove,
    variationToMerge,
    setVariationToMerge,
    saveResultState,
    setSaveResultState,
    openSaveResultForProduct,
    handleProductFormFinalized,
    handleSaveResultClose,
    handleProductFormSave,
    handleProductFormAutoSave,
    handleProductFormClose,
    handleRestoreProductFromTrash,
    handleDeleteProduct,
    handleMoveProductToTrash,
    handleOpenNew,
    handleOpenNewComposition,
    handleOpenEdit,
    handleDuplicate,
    handleOpenMetaCatalogInErp,
    handleOpenWhatsAppMarketplace,
  };
}
