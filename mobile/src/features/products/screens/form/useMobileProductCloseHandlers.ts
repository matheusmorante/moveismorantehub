import type React from 'react';
import { useCallback } from 'react';
import { Alert } from 'react-native';
import { hasRequiredProductName } from '../../../../../../shared-utils/productNameRequirement';
import type { MobileProductDraftSaveEntry } from '../../domain/mobileProductDraftSaveQueue';

interface UseMobileProductCloseHandlersParams {
  saving: boolean;
  product?: any | null;
  autoSaveError: string;
  canAutoSaveDraft: (snapshot: any) => boolean;
  flushDraftAutoSave: () => Promise<boolean>;
  dirtyRef: React.MutableRefObject<boolean>;
  formDataRef: React.MutableRefObject<any>;
  formRevisionRef: React.MutableRefObject<number>;
  persistedRevisionRef: React.MutableRefObject<number>;
  serverProductIdRef: React.MutableRefObject<string | null>;
  unconfirmedAutoSaveRef: React.MutableRefObject<{
    entry: MobileProductDraftSaveEntry<any>;
    payload: any;
  } | null>;
  onClose: () => void;
}

/**
 * Gerencia o fechamento seguro do formulário móvel de produto, garantindo flush de rascunho
 * ou confirmação de descarte quando existirem alterações não confirmadas.
 */
export function useMobileProductCloseHandlers({
  saving,
  product,
  autoSaveError,
  canAutoSaveDraft,
  flushDraftAutoSave,
  dirtyRef,
  formDataRef,
  formRevisionRef,
  persistedRevisionRef,
  serverProductIdRef,
  unconfirmedAutoSaveRef,
  onClose,
}: UseMobileProductCloseHandlersParams) {
  const closeAfterDraftAutoSave = useCallback(async () => {
    const saved = await flushDraftAutoSave();
    if (saved && formRevisionRef.current <= persistedRevisionRef.current) {
      dirtyRef.current = false;
      onClose();
      return;
    }

    Alert.alert(
      'Rascunho não confirmado',
      autoSaveError ||
        'Não foi possível confirmar o salvamento. Tente novamente ou descarte as alterações.',
      [
        { text: 'Continuar editando', style: 'cancel' },
        { text: 'Tentar novamente', onPress: () => void closeAfterDraftAutoSave() },
        { text: 'Descartar', style: 'destructive', onPress: onClose },
      ]
    );
  }, [autoSaveError, dirtyRef, flushDraftAutoSave, formRevisionRef, onClose, persistedRevisionRef]);

  const handleRequestClose = useCallback(() => {
    if (saving) return;
    if (!dirtyRef.current) {
      onClose();
      return;
    }
    const snapshot = formDataRef.current;
    if (
      !product?.id &&
      !serverProductIdRef.current &&
      !unconfirmedAutoSaveRef.current &&
      !hasRequiredProductName(snapshot.name || snapshot.title || snapshot.marketplaceTitle)
    ) {
      dirtyRef.current = false;
      onClose();
      return;
    }
    if (canAutoSaveDraft(snapshot)) {
      void closeAfterDraftAutoSave();
      return;
    }
    Alert.alert('Descartar alterações?', 'Existem alterações não salvas neste produto.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: onClose },
    ]);
  }, [
    canAutoSaveDraft,
    closeAfterDraftAutoSave,
    dirtyRef,
    formDataRef,
    onClose,
    product,
    saving,
    serverProductIdRef,
    unconfirmedAutoSaveRef,
  ]);

  return { handleRequestClose };
}
