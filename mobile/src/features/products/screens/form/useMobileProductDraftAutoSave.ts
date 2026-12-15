import { useCallback, useEffect } from 'react';
import { createMobileProductDraftSaveQueue } from '../../domain/mobileProductDraftSaveQueue';
import {
  canAutoSaveMobileProductDraft,
  createMobileProductOperationUuid,
  type UseMobileProductDraftAutoSaveParams,
} from './mobileDraftAutoSaveHelpers';
import { useMobileProductAutoSaveRunner } from './useMobileProductAutoSaveRunner';
import { useMobileProductCloseHandlers } from './useMobileProductCloseHandlers';

export { createMobileProductOperationUuid };

/**
 * Orquestra fila sequencial de autosave de rascunho no aplicativo móvel,
 * debounce de 500 ms e flush ao fechar.
 */
export function useMobileProductDraftAutoSave(params: UseMobileProductDraftAutoSaveParams) {
  const {
    visible,
    saving,
    product,
    formData,
    enableDraftAutoSave,
    onAutoSave,
    onClose,
    autoSaveError,
    setAutoSaveStatus,
    setAutoSaveError,
    dirtyRef,
    serverProductIdRef,
    formDataRef,
    formRevisionRef,
    persistedRevisionRef,
    autoSaveTimerRef,
    autoSavePausedRef,
    autoSaveRunnerRef,
    autoSaveQueueRef,
    unconfirmedAutoSaveRef,
  } = params;

  const canAutoSaveDraft = useCallback(
    (snapshot: any) =>
      canAutoSaveMobileProductDraft({
        snapshot,
        product,
        enableDraftAutoSave,
        hasOnAutoSave: Boolean(onAutoSave),
      }),
    [enableDraftAutoSave, onAutoSave, product]
  );

  const { prepareSavePayload, runDraftAutoSave } = useMobileProductAutoSaveRunner(params);

  autoSaveRunnerRef.current = runDraftAutoSave;
  if (!autoSaveQueueRef.current) {
    autoSaveQueueRef.current = createMobileProductDraftSaveQueue((entry) =>
      autoSaveRunnerRef.current(entry)
    );
  }

  useEffect(() => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = null;
    if (
      !visible ||
      saving ||
      autoSavePausedRef.current ||
      formRevisionRef.current <= persistedRevisionRef.current ||
      !canAutoSaveDraft(formData)
    ) {
      return;
    }

    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      const snapshot = formDataRef.current;
      const revision = formRevisionRef.current;
      if (revision > persistedRevisionRef.current && canAutoSaveDraft(snapshot)) {
        void autoSaveQueueRef.current
          ?.enqueue({ snapshot, revision })
          .catch((error: any) => {
            setAutoSaveStatus('error');
            setAutoSaveError(
              error?.message || 'Não foi possível salvar o rascunho automaticamente.'
            );
          });
      }
    }, 500);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    };
  }, [
    autoSavePausedRef,
    autoSaveQueueRef,
    autoSaveTimerRef,
    canAutoSaveDraft,
    formData,
    formDataRef,
    formRevisionRef,
    persistedRevisionRef,
    saving,
    setAutoSaveError,
    setAutoSaveStatus,
    visible,
  ]);

  const flushDraftAutoSave = useCallback(async () => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = null;

    while (formRevisionRef.current > persistedRevisionRef.current) {
      const snapshot = formDataRef.current;
      const revision = formRevisionRef.current;
      if (!canAutoSaveDraft(snapshot) || !autoSaveQueueRef.current) return false;
      const saved = await autoSaveQueueRef.current.enqueue({ snapshot, revision });
      if (!saved) return false;
    }
    return true;
  }, [
    autoSaveQueueRef,
    autoSaveTimerRef,
    canAutoSaveDraft,
    formDataRef,
    formRevisionRef,
    persistedRevisionRef,
  ]);

  const { handleRequestClose } = useMobileProductCloseHandlers({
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
  });

  return {
    canAutoSaveDraft,
    prepareSavePayload,
    flushDraftAutoSave,
    handleRequestClose,
  };
}
