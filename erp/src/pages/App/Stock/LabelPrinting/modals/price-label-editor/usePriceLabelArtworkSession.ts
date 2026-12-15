import { useState, useEffect, useRef } from 'react';
import { useZodForm } from '@/hooks/useZodForm';
import {
  labelArtworkTitleFormSchema,
  labelArtworkExportFormSchema,
} from '../../../../../../../../shared-utils/labelArtworkFormSchemas';
import { usePriceLabelArtworkQueries } from './usePriceLabelArtworkQueries';
import { createPriceLabelArtworkActionHandlers } from './priceLabelArtworkActions';
import type {
  ArtworkSaveGuard,
  UsePriceLabelArtworkSessionParams,
} from './artwork-session/priceLabelArtworkSessionTypes';
import { usePriceLabelArtworkAutoSave } from './artwork-session/usePriceLabelArtworkAutoSave';

export type { ArtworkSaveGuard, UsePriceLabelArtworkSessionParams };

export function usePriceLabelArtworkSession(params: UsePriceLabelArtworkSessionParams) {
  const {
    isOpen,
    onClose,
    config,
    onSaveConfig,
    onArtConfigLoaded,
    initialProduct,
    saveGuard,
    getSnapshot,
    applySnapshot,
    lastQueuedSnapshotRef,
    latestRequestedSnapshotRef,
    saveQueueRef,
    isArtConfigLoading,
    setIsArtConfigLoading,
    autoSaveStatus,
    setAutoSaveStatus,
    oppColorsMap,
    setOppColorsMap,
    selectedOppId,
    setSelectedOppId,
    setDbOpportunities,
    setBgColor,
    title,
    setTitle,
    showTitle,
    normalPrice,
    promoPrice,
    showPromoPrice,
    priceColor,
    scaleTens,
    scaleHundreds,
    scaleThousands,
    scaleTenThousands,
    titlePos,
    titleWidth,
    promoPricePos,
    dePricePorGroupPos,
    dePricePorGroupRotation,
    dePricePorGroupGap,
    setSelectedElement,
    setSelectedElements,
    previewRef,
    isTestValuesModalOpen,
  } = params;

  const { validateAndRun: validateExport } = useZodForm(labelArtworkExportFormSchema, {
    layoutId: String(config.layoutId || 'preco_2x5_restored'),
    action: 'download',
    snapshot: {},
  });
  const { validateAndRun: validateTitle } = useZodForm(labelArtworkTitleFormSchema, { title: '' });

  const active = useRef(true);
  const sessionId = useRef(Symbol('price-artwork'));
  const confirmedSnapshot = useRef('');
  const saveFailure = useRef<Error | null>(saveGuard.error);
  const [saveError, setSaveError] = useState(saveGuard.error?.message || '');
  const [isClosing, setIsClosing] = useState(false);
  const closing = useRef(false);
  const actionInFlight = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const historyEditingAllowed = useRef(false);
  const opportunitySelectionRevision = useRef(0);
  const latestSnapshot = useRef(getSnapshot);
  latestSnapshot.current = getSnapshot;

  const initialOpportunityId = initialProduct?.opportunities
    ? String(initialProduct.opportunities.id || initialProduct.opportunities.slug || 'salvado')
    : '';

  useEffect(() => {
    const currentSessionId = sessionId.current;
    active.current = true;
    if (saveGuard.active && saveGuard.active !== sessionId.current) {
      saveGuard.error = Object.assign(
        new Error('Há um salvamento de outra abertura sem confirmação. Recarregue a página antes de continuar.'),
        { requiresRefresh: true }
      );
      saveFailure.current = saveGuard.error;
      setSaveError(saveGuard.error.message);
    }
    return () => {
      active.current = false;
      if (saveGuard.active === currentSessionId) {
        saveGuard.error = Object.assign(
          new Error('O editor mudou durante uma gravação. Recarregue a página antes de continuar.'),
          { requiresRefresh: true }
        );
      }
    };
  }, [saveGuard]);

  const {
    loadedArtConfig,
    artQueryError,
    opportunityQueryError,
    setQueryRevision,
    setOpportunityQueryRevision,
  } = usePriceLabelArtworkQueries({
    isOpen,
    layoutId: config.layoutId,
    initialArtConfig: config.artConfig,
    initialOpportunityId,
    selectedOppId,
    applySnapshot,
    onArtConfigLoaded,
    activeRef: active,
    confirmedSnapshotRef: confirmedSnapshot,
    lastQueuedSnapshotRef,
    latestRequestedSnapshotRef,
    opportunitySelectionRevision,
    setIsArtConfigLoading,
    setOppColorsMap,
    setDbOpportunities,
    setSelectedOppId,
    setBgColor,
  });

  historyEditingAllowed.current = !isArtConfigLoading && !artQueryError && !saveGuard.error && !actionBusy;

  const { handleBackToErp, retrySave } = usePriceLabelArtworkAutoSave({
    isOpen,
    onClose,
    onSaveConfig,
    saveGuard,
    getSnapshot,
    lastQueuedSnapshotRef,
    latestRequestedSnapshotRef,
    saveQueueRef,
    isArtConfigLoading,
    autoSaveStatus,
    setAutoSaveStatus,
    oppColorsMap,
    selectedOppId,
    title,
    normalPrice,
    promoPrice,
    showPromoPrice,
    priceColor,
    showTitle,
    scaleTens,
    scaleHundreds,
    scaleThousands,
    scaleTenThousands,
    titlePos,
    titleWidth,
    promoPricePos,
    dePricePorGroupPos,
    dePricePorGroupRotation,
    dePricePorGroupGap,
    active,
    sessionId,
    confirmedSnapshot,
    saveFailure,
    loadedArtConfig,
    closing,
    actionInFlight,
    isClosing,
    setIsClosing,
    artQueryError,
    setSaveError,
  });

  const { handleExport, handleRenameTitle } = createPriceLabelArtworkActionHandlers({
    active,
    actionInFlight,
    closing,
    isArtConfigLoading,
    artQueryError,
    saveGuard,
    isTestValuesModalOpen,
    config,
    getSnapshot,
    latestSnapshot,
    previewRef,
    title,
    setTitle,
    setSelectedElement,
    setSelectedElements,
    setActionBusy,
    setActionError,
    validateExport,
    validateTitle,
  });

  return {
    active,
    closing,
    actionInFlight,
    historyEditingAllowed,
    opportunitySelectionRevision,
    saveError,
    artQueryError,
    opportunityQueryError,
    actionError,
    actionBusy,
    isClosing,
    setQueryRevision,
    setOpportunityQueryRevision,
    handleBackToErp,
    retrySave,
    handleExport,
    handleRenameTitle,
  };
}
