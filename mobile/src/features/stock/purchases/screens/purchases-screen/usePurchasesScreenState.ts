import { useRef, useState } from 'react';
import { Alert, useWindowDimensions, type View } from 'react-native';
import { useAuth } from '../../../../../contexts/AuthContext';
import { usePurchases } from '../../hooks/usePurchases';
import {
  cancelMobilePurchase,
  deleteCancelledMobilePurchase,
  discardMobilePurchaseDraft,
  type MobilePurchase,
  type PurchaseStatus,
  updateMobilePurchase,
} from '../../mobilePurchaseService';

export type PurchaseConfirmationState = {
  action: 'cancel' | 'delete' | 'discardDraft';
  purchase: MobilePurchase;
} | null;

export type PurchaseMenuAction =
  | 'resume'
  | 'discardDraft'
  | 'edit'
  | 'returnPending'
  | 'details'
  | 'delete';

/** Gerencia filtros, permissões, confirmação destrutiva e menus de ação da tela de Compras. */
export function usePurchasesScreenState(isDarkMode: boolean) {
  const { canUsePermission } = useAuth();
  const { width } = useWindowDimensions();
  const menuAnchor = useRef<View>(null);
  const [search, setSearch] = useState('');
  const [supplierId, setSupplierId] = useState<string | undefined>();
  const [supplierName, setSupplierName] = useState('Todos os fornecedores');
  const [supplierModal, setSupplierModal] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [selected, setSelected] = useState<MobilePurchase | null>(null);
  const [purchaseConfirmation, setPurchaseConfirmation] =
    useState<PurchaseConfirmationState>(null);
  const [purchaseMenuPurchase, setPurchaseMenuPurchase] = useState<MobilePurchase | null>(null);
  const [statusMenuPurchase, setStatusMenuPurchase] = useState<MobilePurchase | null>(null);
  const [isConfirmingPurchaseAction, setIsConfirmingPurchaseAction] = useState(false);
  const [purchaseConfirmationError, setPurchaseConfirmationError] = useState('');
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [headerMenuPosition, setHeaderMenuPosition] = useState({ top: 0, right: 16 });

  const { purchases, loading, loadingMore, error, hasMore, loadMore, reload } = usePurchases({
    supplierId,
    search,
  });
  const canDeleteCancelled = canUsePermission('deleteStockPurchases', ['manager', 'stockist']);
  const canDiscardDrafts = canDeleteCancelled;
  const canEditPurchase = (purchase: MobilePurchase) =>
    ['pending', 'ordered'].includes(purchase.status) && !purchase.stockProcessed;

  const colors = {
    bg: isDarkMode ? '#0f172a' : '#f8fafc',
    surface: isDarkMode ? '#1e293b' : '#fff',
    border: isDarkMode ? '#334155' : '#e2e8f0',
    text: isDarkMode ? '#f8fafc' : '#0f172a',
    muted: isDarkMode ? '#94a3b8' : '#64748b',
  };

  const openHeaderMenu = () => {
    menuAnchor.current?.measureInWindow((x, y, anchorWidth, height) => {
      setHeaderMenuPosition({ top: y + height + 4, right: Math.max(8, width - x - anchorWidth) });
      setIsHeaderMenuOpen(true);
    });
  };

  const handleStatusChange = async (
    status: PurchaseStatus,
    target: MobilePurchase | null = selected
  ) => {
    if (!target || status === 'draft') return;
    if (status === 'pending' && target.status !== 'ordered') return;
    if (status === 'cancelled') {
      setPurchaseConfirmationError('');
      setPurchaseConfirmation({ action: 'cancel', purchase: target });
      return;
    }
    try {
      await updateMobilePurchase(target.id, { status });
      setDetailsVisible(false);
      setSelected(null);
      await reload();
    } catch (cause: any) {
      Alert.alert('Não foi possível alterar o status', cause?.message || 'Tente novamente.');
    }
  };

  const closePurchaseConfirmation = () => {
    if (isConfirmingPurchaseAction) return;
    setPurchaseConfirmation(null);
    setPurchaseConfirmationError('');
  };

  const confirmPurchaseAction = async () => {
    const confirmation = purchaseConfirmation;
    if (
      !confirmation ||
      isConfirmingPurchaseAction ||
      (confirmation.action === 'delete' &&
        (confirmation.purchase.status !== 'cancelled' || !canDeleteCancelled)) ||
      (confirmation.action === 'discardDraft' &&
        (confirmation.purchase.status !== 'draft' || !canDiscardDrafts)) ||
      (confirmation.action === 'cancel' && confirmation.purchase.status === 'cancelled')
    ) {
      return;
    }
    setIsConfirmingPurchaseAction(true);
    setPurchaseConfirmationError('');
    try {
      if (confirmation.action === 'discardDraft') {
        await discardMobilePurchaseDraft(confirmation.purchase);
      } else if (confirmation.action === 'delete') {
        await deleteCancelledMobilePurchase(confirmation.purchase);
      } else {
        await cancelMobilePurchase(confirmation.purchase);
      }
      setPurchaseConfirmation(null);
      setDetailsVisible(false);
      setSelected((current) => (current?.id === confirmation.purchase.id ? null : current));
      void reload();
    } catch (cause: any) {
      const fallback =
        confirmation.action === 'discardDraft'
          ? 'Não foi possível descartar o rascunho. Tente novamente.'
          : confirmation.action === 'delete'
            ? 'Não foi possível apagar o pedido. Tente novamente.'
            : 'Não foi possível cancelar o pedido. Tente novamente.';
      setPurchaseConfirmationError(cause?.message || fallback);
    } finally {
      setIsConfirmingPurchaseAction(false);
    }
  };

  const handlePurchaseMenuAction = (action: PurchaseMenuAction) => {
    const purchase = purchaseMenuPurchase;
    if (!purchase) return;
    setPurchaseMenuPurchase(null);

    if (action === 'resume' && purchase.status === 'draft') {
      setSelected(purchase);
      setDetailsVisible(false);
      setFormVisible(true);
    } else if (action === 'discardDraft' && purchase.status === 'draft' && canDiscardDrafts) {
      setPurchaseConfirmationError('');
      setPurchaseConfirmation({ action: 'discardDraft', purchase });
    } else if (action === 'edit' && canEditPurchase(purchase)) {
      setSelected(purchase);
      setDetailsVisible(false);
      setFormVisible(true);
    } else if (action === 'returnPending' && purchase.status === 'ordered') {
      void handleStatusChange('pending', purchase);
    } else if (action === 'details') {
      setSelected(purchase);
      setDetailsVisible(true);
    } else if (action === 'delete' && purchase.status === 'cancelled' && canDeleteCancelled) {
      setPurchaseConfirmationError('');
      setPurchaseConfirmation({ action: 'delete', purchase });
    }
  };

  const statusOptions: readonly PurchaseStatus[] =
    statusMenuPurchase?.status === 'pending'
      ? ['pending', 'ordered', 'fulfilled', 'cancelled']
      : ['ordered', 'fulfilled', 'cancelled'];

  const selectPurchaseStatus = (status: PurchaseStatus) => {
    const target = statusMenuPurchase;
    setStatusMenuPurchase(null);
    if (!target || target.status === status) return;
    void handleStatusChange(status, target);
  };

  return {
    menuAnchor,
    search,
    setSearch,
    supplierId,
    setSupplierId,
    supplierName,
    setSupplierName,
    supplierModal,
    setSupplierModal,
    formVisible,
    setFormVisible,
    detailsVisible,
    setDetailsVisible,
    selected,
    setSelected,
    purchaseConfirmation,
    purchaseMenuPurchase,
    setPurchaseMenuPurchase,
    statusMenuPurchase,
    setStatusMenuPurchase,
    isConfirmingPurchaseAction,
    purchaseConfirmationError,
    isHeaderMenuOpen,
    setIsHeaderMenuOpen,
    headerMenuPosition,
    purchases,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    reload,
    canDeleteCancelled,
    canDiscardDrafts,
    canEditPurchase,
    colors,
    openHeaderMenu,
    handleStatusChange,
    closePurchaseConfirmation,
    confirmPurchaseAction,
    handlePurchaseMenuAction,
    openPurchaseMenu: (purchase: MobilePurchase) => setPurchaseMenuPurchase(purchase),
    openStatusMenu: (purchase: MobilePurchase) => {
      if (purchase.status !== 'draft') setStatusMenuPurchase(purchase);
    },
    statusOptions,
    selectPurchaseStatus,
  };
}
