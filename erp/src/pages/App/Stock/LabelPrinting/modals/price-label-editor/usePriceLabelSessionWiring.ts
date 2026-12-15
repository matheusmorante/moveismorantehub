import type React from 'react';
import { useMemo, useRef } from 'react';
import { usePriceLabelEditorKeyboardShortcuts } from '../../hooks/price-label/usePriceLabelEditorKeyboardShortcuts';
import { usePriceLabelLayerModalSelection } from '../../hooks/price-label/usePriceLabelLayerModalSelection';
import { usePriceLabelLayerSelection } from '../../hooks/price-label/usePriceLabelLayerSelection';
import type { usePriceLabelState } from '../../hooks/price-label/usePriceLabelState';
import type { usePriceLabelTestValues } from '../../hooks/price-label/usePriceLabelTestValues';
import type { PriceLabelArtEditorModalProps, PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import {
  buildPriceLabelFormattingParams,
  buildPriceLabelLayersParams,
} from './buildPriceLabelFormattingParams';
import { buildPriceLabelLayers } from './priceLabelLayersConfig';
import { buildPriceLabelOpportunityOptions } from './priceLabelOpportunityOptions';
import { type ArtworkSaveGuard, usePriceLabelArtworkSession } from './usePriceLabelArtworkSession';
import { usePriceLabelCanvasInteractions } from './usePriceLabelCanvasInteractions';
import { usePriceLabelElementFormatting } from './usePriceLabelElementFormatting';
import { usePriceLabelOpportunityColorSync } from './usePriceLabelOpportunityColorSync';

interface UsePriceLabelSessionWiringParams extends PriceLabelArtEditorModalProps {
  saveGuard: ArtworkSaveGuard;
  labelState: ReturnType<typeof usePriceLabelState>;
  testValuesState: ReturnType<typeof usePriceLabelTestValues>;
  previewRef: React.RefObject<HTMLDivElement>;
  session: ReturnType<typeof usePriceLabelArtworkSession>;
}

/**
 * Conecta sessão de salvamento, atalhos de teclado, canvas, seleção de camadas e formatação do editor de etiquetas.
 */
export function usePriceLabelSessionWiring({
  isOpen,
  saveGuard,
  labelState,
  previewRef,
  session,
}: UsePriceLabelSessionWiringParams) {
  const prevSelectedRef = useRef<PriceLabelLayerKey>(null);

  const allOppOptions = useMemo(
    () => buildPriceLabelOpportunityOptions(labelState.dbOpportunities),
    [labelState.dbOpportunities]
  );

  usePriceLabelOpportunityColorSync({
    selectedOppId: labelState.selectedOppId,
    oppColorsMap: labelState.oppColorsMap,
    defaultBgColor: labelState.defaultBgColor,
    setTitleColor: labelState.setTitleColor,
    setDeColor: labelState.setDeColor,
    setNormalPriceColor: labelState.setNormalPriceColor,
    setPorColor: labelState.setPorColor,
    setCurrencyColor: labelState.setCurrencyColor,
    setPriceColor: labelState.setPriceColor,
    setCentsColor: labelState.setCentsColor,
    setInstallmentsColor: labelState.setInstallmentsColor,
    setBgColor: labelState.setBgColor,
  });

  const activeScale =
    labelState.selectedMagnitude === 'tens'
      ? labelState.scaleTens
      : labelState.selectedMagnitude === 'hundreds'
        ? labelState.scaleHundreds
        : labelState.selectedMagnitude === 'thousands'
          ? labelState.scaleThousands
          : labelState.scaleTenThousands;

  const canvasInteractions = usePriceLabelCanvasInteractions({
    active: session.active,
    closing: session.closing,
    actionInFlight: session.actionInFlight,
    historyEditingAllowed: session.historyEditingAllowed,
    previewRef,
    selectedElement: labelState.selectedElement,
    setSelectedElement: labelState.setSelectedElement,
    selectedElements: labelState.selectedElements,
    setSelectedElements: labelState.setSelectedElements,
    prevSelectedRef,
    setActiveGuideX: labelState.setActiveGuideX,
    setActiveGuideY: labelState.setActiveGuideY,
    titlePos: labelState.titlePos,
    setTitlePos: labelState.setTitlePos,
    dePricePorGroupPos: labelState.dePricePorGroupPos,
    setDePricePorGroupPos: labelState.setDePricePorGroupPos,
    dePos: labelState.dePos,
    setDePos: labelState.setDePos,
    normalPricePos: labelState.normalPricePos,
    setNormalPricePos: labelState.setNormalPricePos,
    porPos: labelState.porPos,
    setPorPos: labelState.setPorPos,
    currencyPos: labelState.currencyPos,
    setCurrencyPos: labelState.setCurrencyPos,
    promoPricePos: labelState.promoPricePos,
    setPromoPricePos: labelState.setPromoPricePos,
    centsPos: labelState.centsPos,
    setCentsPos: labelState.setCentsPos,
    installmentsPos: labelState.installmentsPos,
    setInstallmentsPos: labelState.setInstallmentsPos,
    showTitle: labelState.showTitle,
    showDe: labelState.showDe,
    showNormalPrice: labelState.showNormalPrice,
    showPor: labelState.showPor,
    showCurrency: labelState.showCurrency,
    showPromoPrice: labelState.showPromoPrice,
    showCents: labelState.showCents,
    showInstallments: labelState.showInstallments,
    titleRotation: labelState.titleRotation,
    setTitleRotation: labelState.setTitleRotation,
    dePricePorGroupRotation: labelState.dePricePorGroupRotation,
    setDePricePorGroupRotation: labelState.setDePricePorGroupRotation,
    deRotation: labelState.deRotation,
    setDeRotation: labelState.setDeRotation,
    normalPriceRotation: labelState.normalPriceRotation,
    setNormalPriceRotation: labelState.setNormalPriceRotation,
    porRotation: labelState.porRotation,
    setPorRotation: labelState.setPorRotation,
    currencyRotation: labelState.currencyRotation,
    setCurrencyRotation: labelState.setCurrencyRotation,
    promoPriceRotation: labelState.promoPriceRotation,
    setPromoPriceRotation: labelState.setPromoPriceRotation,
    centsRotation: labelState.centsRotation,
    setCentsRotation: labelState.setCentsRotation,
    installmentsRotation: labelState.installmentsRotation,
    setInstallmentsRotation: labelState.setInstallmentsRotation,
    activeTitleFontSize: labelState.titleFontSizeHundreds,
    setTitleFontSizeTens: labelState.setTitleFontSizeTens,
    setTitleFontSizeHundreds: labelState.setTitleFontSizeHundreds,
    setTitleFontSizeThousands: labelState.setTitleFontSizeThousands,
    activeDeFontSize: labelState.deFontSizeHundreds,
    setDeFontSizeTens: labelState.setDeFontSizeTens,
    setDeFontSizeHundreds: labelState.setDeFontSizeHundreds,
    setDeFontSizeThousands: labelState.setDeFontSizeThousands,
    activeNormalPriceFontSize: labelState.normalPriceFontSizeHundreds,
    setNormalPriceFontSizeTens: labelState.setNormalPriceFontSizeTens,
    setNormalPriceFontSizeHundreds: labelState.setNormalPriceFontSizeHundreds,
    setNormalPriceFontSizeThousands: labelState.setNormalPriceFontSizeThousands,
    activePorFontSize: labelState.porFontSizeHundreds,
    setPorFontSizeTens: labelState.setPorFontSizeTens,
    setPorFontSizeHundreds: labelState.setPorFontSizeHundreds,
    setPorFontSizeThousands: labelState.setPorFontSizeThousands,
    activeCurrencyFontSize: labelState.currencyFontSizeHundreds,
    setCurrencyFontSizeTens: labelState.setCurrencyFontSizeTens,
    setCurrencyFontSizeHundreds: labelState.setCurrencyFontSizeHundreds,
    setCurrencyFontSizeThousands: labelState.setCurrencyFontSizeThousands,
    activeCentsFontSize: labelState.centsFontSizeHundreds,
    setCentsFontSizeTens: labelState.setCentsFontSizeTens,
    setCentsFontSizeHundreds: labelState.setCentsFontSizeHundreds,
    setCentsFontSizeThousands: labelState.setCentsFontSizeThousands,
    activeInstallmentsFontSize: labelState.installmentsFontSizeHundreds,
    setInstallmentsFontSizeTens: labelState.setInstallmentsFontSizeTens,
    setInstallmentsFontSizeHundreds: labelState.setInstallmentsFontSizeHundreds,
    setInstallmentsFontSizeThousands: labelState.setInstallmentsFontSizeThousands,
    activeScale,
    scaleTens: labelState.scaleTens,
    setScaleTens: labelState.setScaleTens,
    scaleHundreds: labelState.scaleHundreds,
    setScaleHundreds: labelState.setScaleHundreds,
    scaleThousands: labelState.scaleThousands,
    setScaleThousands: labelState.setScaleThousands,
    scaleTenThousands: labelState.scaleTenThousands,
    setScaleTenThousands: labelState.setScaleTenThousands,
  });

  usePriceLabelEditorKeyboardShortcuts({
    isOpen:
      isOpen &&
      !labelState.isArtConfigLoading &&
      !session.artQueryError &&
      !saveGuard.error &&
      !session.isClosing &&
      !session.actionBusy,
    selectedElement: labelState.selectedElement,
    setTitlePos: labelState.setTitlePos,
    setDePricePorGroupPos: labelState.setDePricePorGroupPos,
    setDePos: labelState.setDePos,
    setNormalPricePos: labelState.setNormalPricePos,
    setPorPos: labelState.setPorPos,
    setCurrencyPos: labelState.setCurrencyPos,
    setPromoPricePos: labelState.setPromoPricePos,
    setCentsPos: labelState.setCentsPos,
    setInstallmentsPos: labelState.setInstallmentsPos,
  });

  const handleElementClick = usePriceLabelLayerSelection({
    previousSelectedRef: prevSelectedRef,
    setSelectedElement: labelState.setSelectedElement,
    setSelectedElements: labelState.setSelectedElements,
    showTitle: labelState.showTitle,
    showDe: labelState.showDe,
    showNormalPrice: labelState.showNormalPrice,
    showPor: labelState.showPor,
    showCurrency: labelState.showCurrency,
    showPromoPrice: labelState.showPromoPrice,
    showCents: labelState.showCents,
    showInstallments: labelState.showInstallments,
  });

  const handleLayerModalSelect = usePriceLabelLayerModalSelection({
    previousSelectedRef: prevSelectedRef,
    setSelectedElement: labelState.setSelectedElement,
    setSelectedElements: labelState.setSelectedElements,
    setIsLayersModalOpen: labelState.setIsLayersModalOpen,
  });

  const priceLabelLayers = useMemo(
    () => buildPriceLabelLayers(buildPriceLabelLayersParams(labelState)),
    [labelState]
  );

  const formatting = usePriceLabelElementFormatting(
    buildPriceLabelFormattingParams({
      labelState,
      priceLabelLayers,
      opportunitySelectionRevision: session.opportunitySelectionRevision,
    })
  );

  return {
    allOppOptions,
    canvasInteractions,
    handleElementClick,
    handleLayerModalSelect,
    priceLabelLayers,
    formatting,
  };
}
