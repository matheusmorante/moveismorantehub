import React from 'react';
import type { PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import { PriceLabelArtTransformHandles } from '../PriceLabelArtTransformHandles';
import type { InteractivePriceLabelLayer } from './priceLabelArtGeometry';

interface PriceLabelTextElementLayerProps {
  layer: InteractivePriceLabelLayer;
  badgeLabel: string;
  text: string;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  positionStyle: Pick<React.CSSProperties, 'top' | 'left' | 'transform'>;
  containerClassName: string;
  zIndexSelected: number;
  zIndexDefault: number;
  isEdit: boolean;
  selectedElement: PriceLabelLayerKey;
  selectedElements: Set<PriceLabelLayerKey>;
  onSelectElement?: (element: InteractivePriceLabelLayer, e: React.MouseEvent) => void;
  startDragging?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startResizing?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startRotating?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
}

/** Camada interativa de texto reutilizada por símbolo monetário, centavos e parcelamento. */
export const PriceLabelTextElementLayer: React.FC<PriceLabelTextElementLayerProps> = ({
  layer,
  badgeLabel,
  text,
  color,
  fontSize,
  fontFamily,
  positionStyle,
  containerClassName,
  zIndexSelected,
  zIndexDefault,
  isEdit,
  selectedElement,
  selectedElements,
  onSelectElement,
  startDragging,
  startResizing,
  startRotating,
}) => (
  <div
    onMouseDown={isEdit && startDragging ? (e) => startDragging(layer, e) : undefined}
    onTouchStart={isEdit && startDragging ? (e) => startDragging(layer, e) : undefined}
    onClick={isEdit && onSelectElement ? (e) => onSelectElement(layer, e) : undefined}
    style={{
      color,
      fontSize: fontSize !== undefined ? `${fontSize}px` : undefined,
      fontFamily,
      ...positionStyle,
      cursor: isEdit ? 'move' : 'default',
      zIndex: selectedElements.has(layer) ? zIndexSelected : zIndexDefault,
    }}
    className={`${containerClassName} ${
      isEdit && selectedElements.has(layer)
        ? 'ring-1 ring-blue-500 border border-blue-500 bg-blue-500/10 rounded-none'
        : 'border border-transparent'
    }`}
  >
    {isEdit && selectedElement === layer && (
      <div className="absolute -top-5 left-0 px-1.5 py-0.5 bg-blue-600 text-white text-[8px] font-black uppercase tracking-wider rounded-sm shadow-xs pointer-events-none z-40 whitespace-nowrap">
        {badgeLabel}
      </div>
    )}

    <span>{text}</span>
    {isEdit && selectedElement === layer && (
      <PriceLabelArtTransformHandles
        layer={layer}
        startResizing={startResizing}
        startRotating={startRotating}
      />
    )}
  </div>
);
