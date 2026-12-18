import React from 'react';
import type { PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import type { InteractivePriceLabelLayer } from './priceLabelArtGeometry';

interface PriceLabelArtCanvasStageProps {
  containerRef: React.RefObject<HTMLDivElement>;
  isEdit: boolean;
  selectedElement: PriceLabelLayerKey;
  onSelectElement?: (element: InteractivePriceLabelLayer, e: React.MouseEvent) => void;
  effectiveBgColor?: string;
  artWidthMm?: number;
  artHeightMm?: number;
  className: string;
  style: React.CSSProperties;
  children: React.ReactNode;
}

/** Renderiza o palco externo do rótulo de preço nos modos editor (interativo) e impressão (absoluto). */
export const PriceLabelArtCanvasStage: React.FC<PriceLabelArtCanvasStageProps> = ({
  containerRef,
  isEdit,
  selectedElement,
  onSelectElement,
  effectiveBgColor,
  artWidthMm,
  artHeightMm,
  className,
  style,
  children,
}) => {
  if (isEdit) {
    return (
      <div
        ref={containerRef}
        style={{
          ...style,
          background: effectiveBgColor,
          backgroundColor: effectiveBgColor,
          borderRadius: '24px',
          width: '100%',
          maxWidth: '100%',
          aspectRatio:
            artWidthMm && artHeightMm && artWidthMm >= artHeightMm
              ? `${artWidthMm} / ${artHeightMm}`
              : '1.75 / 1',
          boxSizing: 'border-box',
          padding: 0,
          margin: '0 auto',
          opacity: 1,
          isolation: 'isolate',
          overflow: 'hidden',
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (onSelectElement) onSelectElement('background', e);
        }}
        className={`w-full rounded-3xl shadow-2xl relative select-none transition-all duration-200 cursor-pointer overflow-hidden ${
          selectedElement === 'background' ? 'ring-2 ring-blue-500 shadow-blue-500/20' : ''
        } ${className}`}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'block',
            width: '100%',
            height: '100%',
            background: effectiveBgColor,
            backgroundColor: effectiveBgColor,
            borderRadius: 'inherit',
            zIndex: 0,
            opacity: 1,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        />
        {children}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        ...style,
        background: effectiveBgColor,
        backgroundColor: effectiveBgColor,
        position: 'absolute',
        inset: 0,
        overflow: 'visible',
        boxSizing: 'border-box',
        padding: 0,
        margin: 0,
      }}
      className={className}
    >
      {children}
    </div>
  );
};
