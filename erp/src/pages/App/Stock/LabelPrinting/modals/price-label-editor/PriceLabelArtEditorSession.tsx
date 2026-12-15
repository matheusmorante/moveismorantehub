import React, { useEffect, useRef } from 'react';
import { usePriceLabelState } from '../../hooks/price-label/usePriceLabelState';
import { usePriceLabelTestValues } from '../../hooks/price-label/usePriceLabelTestValues';
import type { PriceLabelArtEditorModalProps } from '../../types/PriceLabelArtEditorTypes';
import { calculateLabelPhysicalSize } from '../../utils/LabelPhysicalGeometry';
import { PriceLabelArtEditorWorkspace } from './PriceLabelArtEditorWorkspace';
import { PriceLabelEditorFooter } from './PriceLabelEditorFooter';
import { PriceLabelEditorHeader } from './PriceLabelEditorHeader';
import { PriceLabelEditorModals } from './PriceLabelEditorModals';
import { PriceLabelEditorStatusMessages } from './PriceLabelEditorStatusMessages';
import { PriceLabelMenuBar } from './PriceLabelMenuBar';
import { type ArtworkSaveGuard, usePriceLabelArtworkSession } from './usePriceLabelArtworkSession';
import { usePriceLabelSessionWiring } from './usePriceLabelSessionWiring';

export const PriceLabelArtEditorSession: React.FC<
  PriceLabelArtEditorModalProps & {
    saveGuard: ArtworkSaveGuard;
    isDataFillModalOpen: boolean;
    setIsDataFillModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  }
> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  onArtConfigLoaded,
  initialProduct,
  saveGuard,
  isDataFillModalOpen,
  setIsDataFillModalOpen,
}) => {
  const isStandaloneTemplate =
    typeof window !== 'undefined' && window.location.pathname === '/templates/price-label';
  const rawArtworkSize = calculateLabelPhysicalSize(config);
  const artworkSizeMm =
    rawArtworkSize && rawArtworkSize.widthMm >= rawArtworkSize.heightMm
      ? rawArtworkSize
      : { widthMm: 100, heightMm: 56 };

  const previewRef = useRef<HTMLDivElement>(null);
  const testValuesState = usePriceLabelTestValues();

  const labelState = usePriceLabelState(
    initialProduct,
    config,
    isOpen,
    () =>
      session.active.current &&
      !session.closing.current &&
      !session.actionInFlight.current &&
      session.historyEditingAllowed.current
  );

  const session = usePriceLabelArtworkSession({
    isOpen,
    onClose,
    config,
    onSaveConfig,
    onArtConfigLoaded,
    initialProduct,
    saveGuard,
    getSnapshot: labelState.getSnapshot,
    applySnapshot: labelState.applySnapshot,
    lastQueuedSnapshotRef: labelState.lastQueuedSnapshotRef,
    latestRequestedSnapshotRef: labelState.latestRequestedSnapshotRef,
    saveQueueRef: labelState.saveQueueRef,
    isArtConfigLoading: labelState.isArtConfigLoading,
    setIsArtConfigLoading: labelState.setIsArtConfigLoading,
    autoSaveStatus: labelState.autoSaveStatus,
    setAutoSaveStatus: labelState.setAutoSaveStatus,
    oppColorsMap: labelState.oppColorsMap,
    setOppColorsMap: labelState.setOppColorsMap,
    selectedOppId: labelState.selectedOppId,
    setSelectedOppId: labelState.setSelectedOppId,
    dbOpportunities: labelState.dbOpportunities,
    setDbOpportunities: labelState.setDbOpportunities,
    setBgColor: labelState.setBgColor,
    title: labelState.title,
    setTitle: labelState.setTitle,
    showTitle: labelState.showTitle,
    normalPrice: labelState.normalPrice,
    promoPrice: labelState.promoPrice,
    showPromoPrice: labelState.showPromoPrice,
    priceColor: labelState.priceColor,
    scaleTens: labelState.scaleTens,
    scaleHundreds: labelState.scaleHundreds,
    scaleThousands: labelState.scaleThousands,
    scaleTenThousands: labelState.scaleTenThousands,
    titlePos: labelState.titlePos,
    titleWidth: labelState.titleWidth,
    promoPricePos: labelState.promoPricePos,
    dePricePorGroupPos: labelState.dePricePorGroupPos,
    dePricePorGroupRotation: labelState.dePricePorGroupRotation,
    dePricePorGroupGap: labelState.dePricePorGroupGap,
    setSelectedElement: labelState.setSelectedElement,
    setSelectedElements: labelState.setSelectedElements,
    previewRef,
    isTestValuesModalOpen: testValuesState.isTestValuesModalOpen,
  });

  const {
    allOppOptions,
    canvasInteractions,
    handleElementClick,
    handleLayerModalSelect,
    priceLabelLayers,
    formatting,
  } = usePriceLabelSessionWiring({
    isOpen,
    onClose,
    config,
    onSaveConfig,
    onArtConfigLoaded,
    initialProduct,
    saveGuard,
    labelState,
    testValuesState,
    previewRef,
    session,
  });

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const editingDisabled =
    labelState.isArtConfigLoading ||
    Boolean(session.artQueryError || saveGuard.error) ||
    session.isClosing ||
    session.actionBusy;

  const stopDisabledEditing = (event: React.SyntheticEvent) => {
    if (editingDisabled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col animate-fade-in overflow-hidden w-screen h-screen ${isStandaloneTemplate ? 'bg-white dark:bg-slate-950' : 'bg-slate-900/90 backdrop-blur-md'}`}
    >
      <PriceLabelEditorStatusMessages
        actionError={session.actionError}
        artQueryError={session.artQueryError}
        saveError={session.saveError}
        opportunityQueryError={session.opportunityQueryError}
        canRetrySave={!saveGuard.error}
        isArtConfigLoading={labelState.isArtConfigLoading}
        actionBusy={session.actionBusy}
        onRetryArtQuery={() => session.setQueryRevision((value) => value + 1)}
        onRetrySave={() => void session.retrySave()}
        onRetryOpportunityQuery={() => session.setOpportunityQueryRevision((value) => value + 1)}
      />
      <fieldset
        disabled={editingDisabled}
        className="contents"
        onClickCapture={stopDisabledEditing}
        onPointerDownCapture={stopDisabledEditing}
        onMouseDownCapture={stopDisabledEditing}
        onKeyDownCapture={stopDisabledEditing}
      >
        <PriceLabelEditorHeader
          canUndo={labelState.canUndo}
          canRedo={labelState.canRedo}
          onUndo={labelState.handleUndo}
          onRedo={labelState.handleRedo}
          onBackToErp={session.handleBackToErp}
        />

        <PriceLabelMenuBar
          onDownloadPng={() => void session.handleExport('download')}
          onCopyImage={() => void session.handleExport('copy')}
          onRenameTitle={() => void session.handleRenameTitle()}
          onOpenLayersModal={() => labelState.setIsLayersModalOpen(true)}
          showSafetyMargin={labelState.showSafetyMargin}
          onToggleSafetyMargin={() => labelState.setShowSafetyMargin(!labelState.showSafetyMargin)}
          selectedOppId={labelState.selectedOppId}
          onSelectOpportunityContext={formatting.handleSelectOpportunityContext}
          allOppOptions={allOppOptions}
          onOpenDataFillModal={() => setIsDataFillModalOpen(true)}
          onOpenTestValuesModal={testValuesState.openTestValuesModal}
        />

        <PriceLabelArtEditorWorkspace
          labelState={labelState}
          testValuesState={testValuesState}
          formatting={formatting}
          canvasInteractions={canvasInteractions}
          priceLabelLayers={priceLabelLayers}
          allOppOptions={allOppOptions}
          artworkSizeMm={artworkSizeMm}
          previewRef={previewRef}
          handleElementClick={handleElementClick}
        />

        <PriceLabelEditorModals
          config={config}
          labelState={labelState}
          testValuesState={testValuesState}
          priceLabelLayers={priceLabelLayers}
          allOppOptions={allOppOptions}
          isDataFillModalOpen={isDataFillModalOpen}
          setIsDataFillModalOpen={setIsDataFillModalOpen}
          onLayerModalSelect={handleLayerModalSelect}
          onCenterElement={formatting.handleCenterElement}
          onSelectOpportunityContext={formatting.handleSelectOpportunityContext}
        />

        <PriceLabelEditorFooter autoSaveStatus={labelState.autoSaveStatus} />
      </fieldset>
    </div>
  );
};
