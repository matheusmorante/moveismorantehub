import type React from 'react';
import type { PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import type { PriceLabelArtData } from '../../types/PriceLabelArtData';

export type InteractivePriceLabelLayer = Exclude<PriceLabelLayerKey, null>;

export interface PriceLabelArtRendererProps {
  data: PriceLabelArtData;
  mode?: 'edit' | 'view';
  selectedElement?: PriceLabelLayerKey;
  selectedElements?: Set<PriceLabelLayerKey>;
  onSelectElement?: (element: InteractivePriceLabelLayer, e: React.MouseEvent) => void;
  startDragging?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startResizing?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  startRotating?: (layer: InteractivePriceLabelLayer, e: React.MouseEvent | React.TouchEvent) => void;
  showSafetyMargin?: boolean;
  activeGuideX?: number | null;
  activeGuideY?: number | null;
  className?: string;
  style?: React.CSSProperties;
  containerRefOut?: React.RefObject<HTMLDivElement>;
  onTitleWidthChange?: (width: number) => void;
}

export const BASE_ART_WIDTH = 840;
export const BASE_ART_HEIGHT = 480;
export const RENDER_DPI = 300;
export const CSS_DPI = 96;
const MM_PER_INCH = 25.4;

export const mmToPx = (millimeters: number, dpi = RENDER_DPI) => (millimeters * dpi) / MM_PER_INCH;

export const getOpaqueBackgroundColor = (color?: string) => {
  const normalized = color?.trim().toLowerCase();
  const rgba = normalized?.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
  if (!normalized || normalized === 'transparent' || (rgba && Number(rgba[1]) === 0)) {
    return '#ffffff';
  }
  return color;
};
