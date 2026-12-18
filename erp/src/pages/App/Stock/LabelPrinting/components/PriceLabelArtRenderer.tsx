import React, { useRef } from 'react';
import { usePriceLabelFonts } from '../hooks/price-label/usePriceLabelFonts';
import { usePriceLabelCanvasScale } from '../hooks/price-label/usePriceLabelCanvasScale';
import { PriceLabelDealPriceGroup } from './PriceLabelDealPriceGroup';
import { PriceLabelTitleLayer } from './PriceLabelTitleLayer';
import { PriceLabelArtCanvasStage } from './price-label-art/PriceLabelArtCanvasStage';
import { PriceLabelMainPriceLayer } from './price-label-art/PriceLabelMainPriceLayer';
import { PriceLabelTextElementLayer } from './price-label-art/PriceLabelTextElementLayer';
import {
  BASE_ART_HEIGHT,
  BASE_ART_WIDTH,
  CSS_DPI,
  RENDER_DPI,
  getOpaqueBackgroundColor,
  mmToPx,
  type PriceLabelArtRendererProps,
} from './price-label-art/priceLabelArtGeometry';

export type { PriceLabelArtData } from '../types/PriceLabelArtData';
export { BASE_ART_HEIGHT, BASE_ART_WIDTH, RENDER_DPI, mmToPx, type PriceLabelArtRendererProps };

export const PriceLabelArtRenderer: React.FC<PriceLabelArtRendererProps> = ({
  data,
  mode = 'view',
  selectedElement = null,
  selectedElements = new Set(),
  onSelectElement,
  startDragging,
  startResizing,
  startRotating,
  showSafetyMargin = false,
  activeGuideX = null,
  activeGuideY = null,
  className = '',
  style = {},
  containerRefOut,
  onTitleWidthChange,
}) => {
  const isEdit = mode === 'edit';
  const fontsReady = usePriceLabelFonts();
  const localContainerRef = useRef<HTMLDivElement>(null);
  const containerRef = containerRefOut || localContainerRef;

  const {
    artWidthMm,
    artHeightMm,
    currencySymbol,
    showCurrency = true,
    currencyFontSize,
    currencyColor,
    currencyFontFamily,
    currencyPos,
    currencyRotation,
    showPromoPrice = true,
    centsText,
    showCents = true,
    centsFontSize,
    centsColor,
    centsFontFamily,
    centsPos,
    centsRotation,
    installments,
    showInstallments = false,
    installmentsFontSize = 14,
    installmentsColor = '#000000',
    installmentsFontFamily = 'Inter, system-ui, sans-serif',
    installmentsPos = { x: 0, y: 0 },
    installmentsRotation = 0,
    bgColor,
    contentScale = 1,
    selectedMagnitude = 'hundreds',
  } = data;
  const safeContentScale =
    Number.isFinite(contentScale) && contentScale > 0 ? contentScale : 1;

  const canvasWidth =
    artWidthMm && artHeightMm ? Math.round(mmToPx(artWidthMm, RENDER_DPI)) : BASE_ART_WIDTH;
  const canvasHeight =
    artWidthMm && artHeightMm ? Math.round(mmToPx(artHeightMm, RENDER_DPI)) : BASE_ART_HEIGHT;

  const { scale, isPrinting } = usePriceLabelCanvasScale(containerRef, canvasWidth, canvasHeight);
  const printScale =
    artWidthMm && artHeightMm
      ? Math.min(
          mmToPx(artWidthMm, CSS_DPI) / canvasWidth,
          mmToPx(artHeightMm, CSS_DPI) / canvasHeight
        )
      : scale;

  // Arte de preço nunca deve usar transparência para não compor com o fundo do modal/folha.
  const effectiveBgColor = getOpaqueBackgroundColor(bgColor);

  const content = (
    <div
      style={{
        width: `${canvasWidth}px`,
        height: `${canvasHeight}px`,
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) scale(${(isPrinting ? printScale : scale) * safeContentScale})`,
        transformOrigin: 'center center',
        overflow: 'visible',
        boxSizing: 'border-box',
        padding: 0,
        margin: 0,
        zIndex: 1,
        opacity: fontsReady ? 1 : 0,
        pointerEvents: isEdit ? 'auto' : 'none',
      }}
    >
      {isEdit && showSafetyMargin && (
        <div
          data-hide-export="true"
          className="absolute inset-3 sm:inset-4 border border-dashed border-red-500/60 pointer-events-none rounded-2xl z-20"
        />
      )}

      {isEdit && activeGuideX !== null && (
        <div
          data-hide-export="true"
          style={{ left: `calc(50% + ${activeGuideX}px)` }}
          className="absolute top-0 bottom-0 border-l-2 border-dashed border-blue-500 z-40 pointer-events-none shadow-md animate-fade-in"
        />
      )}
      {isEdit && activeGuideY !== null && (
        <div
          data-hide-export="true"
          style={{ top: `calc(50% + ${activeGuideY}px)` }}
          className="absolute left-0 right-0 border-t-2 border-dashed border-blue-500 z-40 pointer-events-none shadow-md animate-fade-in"
        />
      )}

      <PriceLabelTitleLayer
        data={data}
        canvasWidth={canvasWidth}
        scale={scale}
        isEdit={isEdit}
        selectedElement={selectedElement}
        selectedElements={selectedElements}
        onSelectElement={onSelectElement}
        startDragging={startDragging}
        startResizing={startResizing}
        startRotating={startRotating}
        onTitleWidthChange={onTitleWidthChange}
      />
      <PriceLabelDealPriceGroup
        data={data}
        isEdit={isEdit}
        selectedElement={selectedElement}
        selectedElements={selectedElements}
        onSelectElement={onSelectElement}
        startDragging={startDragging}
        startResizing={startResizing}
        startRotating={startRotating}
      />

      {showCurrency && (
        <PriceLabelTextElementLayer
          layer="currencySymbol"
          badgeLabel="SÍMBOLO MOEDA"
          text={currencySymbol}
          color={currencyColor}
          fontSize={currencyFontSize}
          fontFamily={currencyFontFamily}
          positionStyle={{
            top: `calc(50% + ${currencyPos.y}px)`,
            left: `calc(50% + ${currencyPos.x}px)`,
            transform: `translate(-50%, -50%) rotate(${currencyRotation}deg)`,
          }}
          containerClassName="absolute w-max font-black leading-none px-0.5 py-0.5 select-none transition-shadow whitespace-nowrap"
          zIndexSelected={50}
          zIndexDefault={25}
          isEdit={isEdit}
          selectedElement={selectedElement}
          selectedElements={selectedElements}
          onSelectElement={onSelectElement}
          startDragging={startDragging}
          startResizing={startResizing}
          startRotating={startRotating}
        />
      )}

      {showPromoPrice && (
        <PriceLabelMainPriceLayer
          data={data}
          isEdit={isEdit}
          selectedElement={selectedElement}
          selectedElements={selectedElements}
          onSelectElement={onSelectElement}
          startDragging={startDragging}
          startResizing={startResizing}
          startRotating={startRotating}
        />
      )}

      {showCents && (
        <PriceLabelTextElementLayer
          layer="cents"
          badgeLabel={`CENTAVOS (${selectedMagnitude.toUpperCase()})`}
          text={centsText}
          color={centsColor}
          fontSize={centsFontSize}
          fontFamily={centsFontFamily}
          positionStyle={{
            top: `calc(50% + ${centsPos.y}px)`,
            left: `calc(50% + ${centsPos.x}px)`,
            transform: `translate(-50%, -50%) rotate(${centsRotation}deg)`,
          }}
          containerClassName="absolute w-max font-black leading-none px-0.5 py-0.5 select-none transition-shadow whitespace-nowrap"
          zIndexSelected={50}
          zIndexDefault={25}
          isEdit={isEdit}
          selectedElement={selectedElement}
          selectedElements={selectedElements}
          onSelectElement={onSelectElement}
          startDragging={startDragging}
          startResizing={startResizing}
          startRotating={startRotating}
        />
      )}

      {showInstallments && installments && (
        <PriceLabelTextElementLayer
          layer="installments"
          badgeLabel="PARCELAMENTO"
          text={installments}
          color={installmentsColor}
          fontSize={installmentsFontSize}
          fontFamily={installmentsFontFamily}
          positionStyle={{
            transform: `translate(calc(-50% + ${installmentsPos.x}px), ${installmentsPos.y}px) rotate(${installmentsRotation}deg)`,
          }}
          containerClassName="absolute bottom-3 sm:bottom-5 left-1/2 w-max max-w-[90%] inline-flex items-center justify-center font-black uppercase tracking-tight text-center leading-tight px-0.5 py-0.5 select-none transition-shadow whitespace-nowrap"
          zIndexSelected={30}
          zIndexDefault={10}
          isEdit={isEdit}
          selectedElement={selectedElement}
          selectedElements={selectedElements}
          onSelectElement={onSelectElement}
          startDragging={startDragging}
          startResizing={startResizing}
          startRotating={startRotating}
        />
      )}
    </div>
  );

  return (
    <PriceLabelArtCanvasStage
      containerRef={containerRef}
      isEdit={isEdit}
      selectedElement={selectedElement}
      onSelectElement={onSelectElement}
      effectiveBgColor={effectiveBgColor}
      artWidthMm={artWidthMm}
      artHeightMm={artHeightMm}
      className={className}
      style={style}
    >
      {content}
    </PriceLabelArtCanvasStage>
  );
};
