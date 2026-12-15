import type React from 'react';
import type { MobileProductSaveAcknowledgement } from '../../../../../../shared-utils/mobileProductSaveAcknowledgement';
import type { MobileProductDraftSaveEntry } from '../../domain/mobileProductDraftSaveQueue';
import type { createMobileProductDraftSaveQueue } from '../../domain/mobileProductDraftSaveQueue';
import { hasRequiredProductName } from '../../../../../../shared-utils/productNameRequirement';

export interface UseMobileProductDraftAutoSaveParams {
  visible: boolean;
  saving: boolean;
  product?: any | null;
  formData: any;
  setFormDataRaw: React.Dispatch<React.SetStateAction<any>>;
  enableDraftAutoSave: boolean;
  onAutoSave?: (data: any) => Promise<MobileProductSaveAcknowledgement>;
  onClose: () => void;
  autoSaveError: string;
  setAutoSaveStatus: React.Dispatch<React.SetStateAction<'idle' | 'saving' | 'saved' | 'error'>>;
  setAutoSaveError: React.Dispatch<React.SetStateAction<string>>;
  draftFormEnqueueAndRun: (
    nextValues: any,
    onValid: (data: any) => Promise<boolean> | boolean,
    onInvalid?: (errors: any) => void
  ) => Promise<boolean>;
  presentValidationErrors: (errors: any, isDraft: boolean, navigateOnError: boolean) => void;
  dirtyRef: React.MutableRefObject<boolean>;
  saveOperationIdRef: React.MutableRefObject<string | null>;
  saveRequestedAtRef: React.MutableRefObject<string | null>;
  clientProductIdRef: React.MutableRefObject<string | null>;
  clientProductCodeRef: React.MutableRefObject<string | null>;
  serverProductIdRef: React.MutableRefObject<string | null>;
  serverProductVersionRef: React.MutableRefObject<string | null>;
  formDataRef: React.MutableRefObject<any>;
  formRevisionRef: React.MutableRefObject<number>;
  persistedRevisionRef: React.MutableRefObject<number>;
  autoSaveTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  autoSavePausedRef: React.MutableRefObject<boolean>;
  autoSaveRunnerRef: React.MutableRefObject<
    (entry: MobileProductDraftSaveEntry<any>) => Promise<boolean>
  >;
  autoSaveQueueRef: React.MutableRefObject<
    ReturnType<typeof createMobileProductDraftSaveQueue<any>> | null
  >;
  unconfirmedAutoSaveRef: React.MutableRefObject<{
    entry: MobileProductDraftSaveEntry<any>;
    payload: any;
  } | null>;
}

export const createMobileProductOperationUuid = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });

export const isVersionedSaveAcknowledgement = (
  value: unknown
): value is MobileProductSaveAcknowledgement =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'productId' in value &&
      typeof value.productId === 'string' &&
      'updatedAt' in value &&
      typeof value.updatedAt === 'string' &&
      Number.isFinite(Date.parse(value.updatedAt))
  );

/** Determina se o estado atual do formulário móvel é elegível para autosave de rascunho. */
export function canAutoSaveMobileProductDraft(params: {
  snapshot: any;
  product?: any | null;
  enableDraftAutoSave: boolean;
  hasOnAutoSave: boolean;
}): boolean {
  const { snapshot, product, enableDraftAutoSave, hasOnAutoSave } = params;
  const isNewProduct = !product?.id;
  const isExistingDraft = Boolean(
    snapshot?.isDraft || product?.is_draft || product?.isDraft || product?.status === 'draft'
  );
  const enteredName = snapshot?.name || snapshot?.title || snapshot?.marketplaceTitle;
  return (
    hasOnAutoSave &&
    enableDraftAutoSave &&
    (isNewProduct || isExistingDraft) &&
    hasRequiredProductName(enteredName)
  );
}
