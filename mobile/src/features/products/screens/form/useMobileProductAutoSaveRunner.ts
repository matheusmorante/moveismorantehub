import { useCallback } from 'react';
import {
  isVersionedProductSaveRpcUnavailable,
  type MobileProductSaveAcknowledgement,
} from '../../../../../../shared-utils/mobileProductSaveAcknowledgement';
import type { MobileProductDraftSaveEntry } from '../../domain/mobileProductDraftSaveQueue';
import {
  isVersionedSaveAcknowledgement,
  type UseMobileProductDraftAutoSaveParams,
} from './mobileDraftAutoSaveHelpers';
import { useMobileProductAutoSavePayload } from './useMobileProductAutoSavePayload';

type AutoSaveRunnerParams = Pick<
  UseMobileProductDraftAutoSaveParams,
  | 'product'
  | 'setFormDataRaw'
  | 'onAutoSave'
  | 'setAutoSaveStatus'
  | 'setAutoSaveError'
  | 'draftFormEnqueueAndRun'
  | 'presentValidationErrors'
  | 'dirtyRef'
  | 'saveOperationIdRef'
  | 'saveRequestedAtRef'
  | 'clientProductIdRef'
  | 'clientProductCodeRef'
  | 'serverProductIdRef'
  | 'serverProductVersionRef'
  | 'formRevisionRef'
  | 'persistedRevisionRef'
  | 'unconfirmedAutoSaveRef'
>;

/**
 * Executa a gravação idempotente do rascunho móvel com controle de versão ACK
 * e recuperação segura de tentativas pendentes.
 */
export function useMobileProductAutoSaveRunner(params: AutoSaveRunnerParams) {
  const {
    setFormDataRaw,
    onAutoSave,
    setAutoSaveStatus,
    setAutoSaveError,
    draftFormEnqueueAndRun,
    presentValidationErrors,
    dirtyRef,
    saveOperationIdRef,
    saveRequestedAtRef,
    clientProductIdRef,
    serverProductIdRef,
    serverProductVersionRef,
    formRevisionRef,
    persistedRevisionRef,
    unconfirmedAutoSaveRef,
  } = params;

  const { prepareSavePayload } = useMobileProductAutoSavePayload(params);

  const persistAutoSaveEntry = useCallback(
    async (saveEntry: MobileProductDraftSaveEntry<any>, retryPayload?: any) => {
      let attemptedPayload = retryPayload;
      const result = await draftFormEnqueueAndRun(
        {
          ...saveEntry.snapshot,
          isDraft: true,
          active: false,
          status: 'draft',
        },
        async (validated) => {
          const savePayload = retryPayload || (await prepareSavePayload(validated, true));
          attemptedPayload = savePayload;
          let response: MobileProductSaveAcknowledgement;
          try {
            response = await onAutoSave!(savePayload);
            if (!isVersionedSaveAcknowledgement(response)) {
              throw new Error('O salvamento não retornou uma versão confirmada do rascunho.');
            }
          } catch (error: any) {
            if (
              attemptedPayload &&
              !isVersionedProductSaveRpcUnavailable(error) &&
              !unconfirmedAutoSaveRef.current
            ) {
              unconfirmedAutoSaveRef.current = { entry: saveEntry, payload: attemptedPayload };
            }
            throw error;
          }

          clientProductIdRef.current = response.productId;
          serverProductIdRef.current = response.productId;
          serverProductVersionRef.current = response.updatedAt;
          persistedRevisionRef.current = Math.max(persistedRevisionRef.current, saveEntry.revision);
          if (saveOperationIdRef.current === savePayload.operationId) {
            saveOperationIdRef.current = null;
            saveRequestedAtRef.current = null;
          }
          if (unconfirmedAutoSaveRef.current?.payload.operationId === savePayload.operationId) {
            unconfirmedAutoSaveRef.current = null;
          }
          if (formRevisionRef.current <= saveEntry.revision) dirtyRef.current = false;
          setFormDataRaw((previous: any) => ({
            ...previous,
            id: response.productId,
            updated_at: response.updatedAt,
            updatedAt: response.updatedAt,
            isDraft: true,
            active: false,
            status: 'draft',
          }));
          return true;
        },
        (errors) => presentValidationErrors(errors, true, false)
      );
      return result !== false;
    },
    [
      clientProductIdRef,
      dirtyRef,
      draftFormEnqueueAndRun,
      formRevisionRef,
      onAutoSave,
      persistedRevisionRef,
      prepareSavePayload,
      presentValidationErrors,
      saveOperationIdRef,
      saveRequestedAtRef,
      serverProductIdRef,
      serverProductVersionRef,
      setFormDataRaw,
      unconfirmedAutoSaveRef,
    ]
  );

  const runDraftAutoSave = useCallback(
    async (entry: MobileProductDraftSaveEntry<any>): Promise<boolean> => {
      setAutoSaveStatus('saving');
      setAutoSaveError('');
      try {
        const unresolved = unconfirmedAutoSaveRef.current;
        if (unresolved) {
          if (!(await persistAutoSaveEntry(unresolved.entry, unresolved.payload))) {
            setAutoSaveStatus('error');
            return false;
          }
          if (entry.revision <= unresolved.entry.revision) {
            setAutoSaveStatus('saved');
            return true;
          }
        }
        if (!(await persistAutoSaveEntry(entry))) {
          setAutoSaveStatus('error');
          return false;
        }
        setAutoSaveStatus('saved');
        return true;
      } catch (error: any) {
        setAutoSaveStatus('error');
        setAutoSaveError(
          error?.message || 'Não foi possível confirmar o salvamento automático do rascunho.'
        );
        return false;
      }
    },
    [persistAutoSaveEntry, setAutoSaveError, setAutoSaveStatus, unconfirmedAutoSaveRef]
  );

  return { prepareSavePayload, runDraftAutoSave };
}
