import React from 'react';
import type { PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import type { PriceLabelArtData } from '../../types/PriceLabelArtData';
import { PriceLabelArtTransformHandles } from '../PriceLabelArtTransformHandles';
import type { InteractivePriceLabelLayer } from './priceLabelArtGeometry';

interface PriceLabelMainPriceLayerProps {
  data: PriceLabelArtData;
  isEdit: boolean;
  selectedElement: PriceLabelLayerKey;
  selectedElements: Set<PriceLabelLayerKey>;
  onSelectElement?: (element: InteractivePriceLabelLayer, e: React.MouseEvent) => void;
  startDragging?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startResizing?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startRotating?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
}

/** Renderiza o preço principal com escalas sobrepostas por magnitude no editor ou valor real na impressão. */
export const PriceLabelMainPriceLayer: React.FC<PriceLabelMainPriceLayerProps> = ({
  data,
  isEdit,
  selectedElement,
  selectedElements,
  onSelectElement,
  startDragging,
  startResizing,
  startRotating,
}) => {
  const {
    promoPrice,
    priceScale,
    priceColor,
    promoPriceFontFamily,
    promoPricePos,
    promoPriceRotation,
    showPromoPriceThousands,
    showPromoPriceHundreds,
    showPromoPriceTens,
    scaleThousands = 80,
    scaleHundreds = 100,
    scaleTens = 120,
    testMilharStr,
    testCentenaStr,
    testDezenaStr,
  } = data;

  return (
    <div
      onMouseDown={isEdit && startDragging ? (e) => startDragging('promoPrice', e) : undefined}
      onTouchStart={isEdit && startDragging ? (e) => startDragging('promoPrice', e) : undefined}
      onClick={isEdit && onSelectElement ? (e) => onSelectElement('promoPrice', e) : undefined}
      style={{
        color: priceColor,
        fontFamily: promoPriceFontFamily,
        top: `calc(50% + ${promoPricePos.y}px)`,
        left: `calc(50% + ${promoPricePos.x}px)`,
        transform: `translate(-50%, -50%) rotate(${promoPriceRotation}deg)`,
        cursor: isEdit ? 'move' : 'default',
        zIndex: selectedElements.has('promoPrice') ? 30 : 10,
      }}
      className={`absolute top-1/2 left-1/2 w-max grid place-items-center px-1 py-1 select-none transition-transform duration-75 whitespace-nowrap ${
        isEdit && selectedElements.has('promoPrice')
          ? 'ring-1 ring-blue-500 border border-blue-500 bg-blue-500/10 rounded-none'
          : 'border border-transparent'
      }`}
    >
      {isEdit && selectedElement === 'promoPrice' && (
        <div className="absolute -top-6 left-0 px-1.5 py-0.5 bg-blue-600 text-white text-[8px] font-black uppercase tracking-wider rounded-sm shadow-xs pointer-events-none z-40 whitespace-nowrap">
          PREÇO PRINCIPAL
        </div>
      )}

      {isEdit ? (
        <>
          {showPromoPriceThousands && (
            <span
              style={{ fontSize: `${scaleThousands}px`, gridArea: '1 / 1' }}
              className="font-black tracking-tighter drop-shadow-md leading-none select-none z-10 opacity-90"
            >
              {testMilharStr || '1.399'}
            </span>
          )}
          {showPromoPriceHundreds && (
            <span
              style={{ fontSize: `${scaleHundreds}px`, gridArea: '1 / 1' }}
              className="font-black tracking-tighter drop-shadow-md leading-none select-none z-20 opacity-95"
            >
              {testCentenaStr || '399'}
            </span>
          )}
          {showPromoPriceTens && (
            <span
              style={{ fontSize: `${scaleTens}px`, gridArea: '1 / 1' }}
              className="font-black tracking-tighter drop-shadow-md leading-none select-none z-30"
            >
              {testDezenaStr || '39'}
            </span>
          )}
        </>
      ) : (
        <span
          style={{ fontSize: `${priceScale}px`, gridArea: '1 / 1' }}
          className="font-black tracking-tighter drop-shadow-md leading-none select-none z-30"
        >
          {promoPrice}
        </span>
      )}

      {isEdit && selectedElement === 'promoPrice' && (
        <PriceLabelArtTransformHandles
          layer="promoPrice"
          startResizing={startResizing}
          startRotating={startRotating}
          resizeTitle="Arraste para redimensionar escala do preço"
          resizeClassName="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-none cursor-se-resize z-40 shadow-xs hover:scale-125"
        />
      )}
    </div>
  );
};
