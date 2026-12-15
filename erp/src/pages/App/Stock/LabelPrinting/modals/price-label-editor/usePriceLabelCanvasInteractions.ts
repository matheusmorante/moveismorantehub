import React, { useCallback, useRef } from 'react';
import type { PriceLabelLayerKey } from '../../types/PriceLabelArtEditorTypes';
import { usePriceLabelCanvasDragInteraction } from './usePriceLabelCanvasDragInteraction';
import {
  resolvePriceLabelResizeTarget,
  resolvePriceLabelRotationTarget,
  type UsePriceLabelCanvasInteractionsParams,
} from './canvas/priceLabelLayerTransformMaps';

export type { UsePriceLabelCanvasInteractionsParams };

/** Controla interações de arraste, redimensionamento e rotação das camadas no canvas de etiqueta. */
export function usePriceLabelCanvasInteractions(params: UsePriceLabelCanvasInteractionsParams) {
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const { dragRef, startDragging } = usePriceLabelCanvasDragInteraction({
    active: params.active,
    closing: params.closing,
    actionInFlight: params.actionInFlight,
    historyEditingAllowed: params.historyEditingAllowed,
    previewRef: params.previewRef,
    selectedElement: params.selectedElement,
    setSelectedElement: params.setSelectedElement,
    selectedElements: params.selectedElements,
    setSelectedElements: params.setSelectedElements,
    prevSelectedRef: params.prevSelectedRef,
    setActiveGuideX: params.setActiveGuideX,
    setActiveGuideY: params.setActiveGuideY,
    titlePos: params.titlePos,
    setTitlePos: params.setTitlePos,
    dePricePorGroupPos: params.dePricePorGroupPos,
    setDePricePorGroupPos: params.setDePricePorGroupPos,
    dePos: params.dePos,
    setDePos: params.setDePos,
    normalPricePos: params.normalPricePos,
    setNormalPricePos: params.setNormalPricePos,
    porPos: params.porPos,
    setPorPos: params.setPorPos,
    currencyPos: params.currencyPos,
    setCurrencyPos: params.setCurrencyPos,
    promoPricePos: params.promoPricePos,
    setPromoPricePos: params.setPromoPricePos,
    centsPos: params.centsPos,
    setCentsPos: params.setCentsPos,
    installmentsPos: params.installmentsPos,
    setInstallmentsPos: params.setInstallmentsPos,
    showTitle: params.showTitle,
    showDe: params.showDe,
    showNormalPrice: params.showNormalPrice,
    showPor: params.showPor,
    showCurrency: params.showCurrency,
    showPromoPrice: params.showPromoPrice,
    showCents: params.showCents,
    showInstallments: params.showInstallments,
  });

  const resizeRef = useRef<{
    isResizing: boolean;
    layer: PriceLabelLayerKey;
    startX: number;
    startY: number;
    initialVal: number;
    initialTens?: number;
    initialHundreds?: number;
    initialThousands?: number;
    initialTenThousands?: number;
  }>({
    isResizing: false,
    layer: null,
    startX: 0,
    startY: 0,
    initialVal: 0,
  });

  const rotateRef = useRef<{
    isRotating: boolean;
    layer: PriceLabelLayerKey;
    startX: number;
    initialRot: number;
  }>({
    isRotating: false,
    layer: null,
    startX: 0,
    initialRot: 0,
  });

  const startResizing = useCallback(
    (layer: PriceLabelLayerKey, e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      const current = paramsRef.current;
      current.setSelectedElement(layer);
      current.setSelectedElements(new Set(layer ? [layer] : []));

      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      const { initialSize } = resolvePriceLabelResizeTarget(current, layer);

      resizeRef.current = {
        isResizing: true,
        layer,
        startX: clientX,
        startY: clientY,
        initialVal: initialSize,
        initialTens: current.scaleTens,
        initialHundreds: current.scaleHundreds,
        initialThousands: current.scaleThousands,
        initialTenThousands: current.scaleTenThousands,
      };

      const handleMouseMove = (moveEvt: MouseEvent | TouchEvent) => {
        const latest = paramsRef.current;
        if (
          !latest.active.current ||
          latest.closing.current ||
          latest.actionInFlight.current ||
          !latest.historyEditingAllowed.current
        ) {
          return;
        }
        if (!resizeRef.current.isResizing || !resizeRef.current.layer) return;
        const curX = 'touches' in moveEvt ? moveEvt.touches[0].clientX : moveEvt.clientX;
        const curY = 'touches' in moveEvt ? moveEvt.touches[0].clientY : moveEvt.clientY;
        const delta = curX - resizeRef.current.startX + (curY - resizeRef.current.startY);
        const targetLayer = resizeRef.current.layer;

        if (targetLayer === 'promoPrice') {
          const deltaPx = Math.round(delta * 0.18);
          latest.setScaleTens(
            Math.max(10, (resizeRef.current.initialTens ?? latest.scaleTens) + deltaPx)
          );
          latest.setScaleHundreds(
            Math.max(10, (resizeRef.current.initialHundreds ?? latest.scaleHundreds) + deltaPx)
          );
          latest.setScaleThousands(
            Math.max(10, (resizeRef.current.initialThousands ?? latest.scaleThousands) + deltaPx)
          );
          latest.setScaleTenThousands(
            Math.max(
              10,
              (resizeRef.current.initialTenThousands ?? latest.scaleTenThousands) + deltaPx
            )
          );
          return;
        }

        const newSize = Math.max(4, Math.round(resizeRef.current.initialVal + delta * 0.18));
        resolvePriceLabelResizeTarget(latest, targetLayer).applyFontSize?.(newSize);
      };

      const handleMouseUp = () => {
        resizeRef.current.isResizing = false;
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('touchmove', handleMouseMove);
        window.removeEventListener('touchend', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleMouseMove, { passive: false });
      window.addEventListener('touchend', handleMouseUp);
    },
    []
  );

  const startRotating = useCallback(
    (layer: PriceLabelLayerKey, e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      const current = paramsRef.current;
      current.setSelectedElement(layer);
      current.setSelectedElements(new Set(layer ? [layer] : []));

      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const { initialRotation } = resolvePriceLabelRotationTarget(current, layer);

      rotateRef.current = {
        isRotating: true,
        layer,
        startX: clientX,
        initialRot: initialRotation,
      };

      const handleMouseMove = (moveEvt: MouseEvent | TouchEvent) => {
        const latest = paramsRef.current;
        if (
          !latest.active.current ||
          latest.closing.current ||
          latest.actionInFlight.current ||
          !latest.historyEditingAllowed.current
        ) {
          return;
        }
        if (!rotateRef.current.isRotating || !rotateRef.current.layer) return;
        const curX = 'touches' in moveEvt ? moveEvt.touches[0].clientX : moveEvt.clientX;
        const dx = curX - rotateRef.current.startX;
        const newRot = Math.round((rotateRef.current.initialRot + dx * 0.8) % 360);
        resolvePriceLabelRotationTarget(latest, rotateRef.current.layer).setRotation?.(newRot);
      };

      const handleMouseUp = () => {
        rotateRef.current.isRotating = false;
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('touchmove', handleMouseMove);
        window.removeEventListener('touchend', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleMouseMove, { passive: false });
      window.addEventListener('touchend', handleMouseUp);
    },
    []
  );

  return {
    dragRef,
    resizeRef,
    rotateRef,
    startDragging,
    startResizing,
    startRotating,
  };
}
