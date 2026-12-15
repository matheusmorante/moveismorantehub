import React, { useState, useEffect } from 'react';
import type { useLabelGridModelSession } from './useLabelGridModelSession';
import { resolveLabelGridModelActiveValue } from './resolveLabelGridModelActiveValue';
import {
  applyLabelGridDragMove,
  applyLabelGridFontResize,
  applyLabelGridWidthResize,
} from './interactions/labelGridModelPointerHandlers';
import {
  applyLabelGridStyleUpdate,
  resolveLabelGridActiveBg,
} from './interactions/labelGridModelStyleActions';

type Session = ReturnType<typeof useLabelGridModelSession>;

export function useLabelGridModelInteractions(session: Session) {
  const [selectedElement, setSelectedElement] = useState<string | null>('name');
  const [editingTextElement, setEditingTextElement] = useState<string | null>(null);
  const [resizingElement, setResizingElement] = useState<string | null>(null);
  const [resizeSide, setResizeSide] = useState<'left' | 'right' | 'font' | null>(null);
  const [resizeStartPos, setResizeStartPos] = useState({ x: 0, y: 0 });
  const [resizeStartValue, setResizeStartValue] = useState(0);
  const [resizeStartX, setResizeStartX] = useState(0);
  const [resizeStartWidth, setResizeStartWidth] = useState(0);

  const [draggingElement, setDraggingElement] = useState<string | null>(null);
  const [previewRef, setPreviewRef] = useState<HTMLDivElement | null>(null);
  const [showGuides, setShowGuides] = useState({ h: false, v: false });

  const [isDesignMode, setIsDesignMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showColorPalette, setShowColorPalette] = useState(false);
  const [isPromoPreview, setIsPromoPreview] = useState(true);

  useEffect(() => setShowColorPalette(false), [selectedElement]);

  const addExtraField = () => {
    const newField = {
      id: `extra_${Date.now()}`,
      text: 'Novo Texto',
      x: 50,
      y: 50,
      size: 10,
      color: '#1e293b',
      bold: false,
      align: 'center',
      width: 40,
      height: 10,
      bgColor: 'transparent',
    };
    if (isPromoPreview) session.setExtraFieldsPromo((prev) => [...prev, newField]);
    else session.setExtraFields((prev) => [...prev, newField]);
    setSelectedElement(newField.id);
  };

  const duplicateExtraField = (id: string) => {
    const fields = isPromoPreview ? session.extraFieldsPromo : session.extraFields;
    const source = fields.find((f) => f.id === id);
    if (!source) return;

    const newField = {
      ...source,
      id: `extra_${Date.now()}`,
      x: Math.min(95, source.x + 5),
      y: Math.min(95, source.y + 5),
    };

    if (isPromoPreview) session.setExtraFieldsPromo((prev) => [...prev, newField]);
    else session.setExtraFields((prev) => [...prev, newField]);
    setSelectedElement(newField.id);
  };

  const removeExtraField = (id: string) => {
    if (isPromoPreview) session.setExtraFieldsPromo((prev) => prev.filter((f) => f.id !== id));
    else session.setExtraFields((prev) => prev.filter((f) => f.id !== id));
    setSelectedElement(null);
  };

  const handleMouseDownResize = (
    e: React.MouseEvent,
    element: string,
    side: 'left' | 'right' | 'font',
    val: number,
    currentX: number,
    currentW: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setResizingElement(element);
    setResizeSide(side);
    setResizeStartPos({ x: e.clientX, y: e.clientY });
    setResizeStartValue(val);
    setResizeStartX(currentX);
    setResizeStartWidth(currentW);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingElement && !resizingElement) return;
    const rect = previewRef?.getBoundingClientRect();
    if (!rect) return;
    const newX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const newY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (resizingElement && resizeSide) {
      if (resizeSide === 'font') {
        const newValue = Math.max(4, resizeStartValue + (e.clientY - resizeStartPos.y) / 2);
        applyLabelGridFontResize(resizingElement, newValue, isPromoPreview, session);
      } else {
        const deltaPX = ((e.clientX - resizeStartPos.x) / rect.width) * 100;
        applyLabelGridWidthResize({
          resizingElement,
          resizeSide,
          resizeStartX,
          resizeStartWidth,
          deltaPX,
          isPromoPreview,
          session,
        });
      }
      return;
    }

    if (draggingElement) {
      applyLabelGridDragMove({
        draggingElement,
        newX,
        newY,
        snapEnabled,
        isPromoPreview,
        session,
        setShowGuides,
      });
    }
  };

  const handleMouseUp = () => {
    setDraggingElement(null);
    setResizingElement(null);
    setShowGuides({ h: false, v: false });
  };

  useEffect(() => {
    if (draggingElement || resizingElement) {
      window.addEventListener('mouseup', handleMouseUp);
      return () => window.removeEventListener('mouseup', handleMouseUp);
    }
  }, [draggingElement, resizingElement]);

  const isInactive = !selectedElement;
  const isText = Boolean(selectedElement && selectedElement !== 'barcode');
  const getActiveValue = () => resolveLabelGridModelActiveValue(selectedElement, isPromoPreview, session);
  const active = getActiveValue();
  const activeColor = isText ? active.color : '#ccc';
  const activeSize = isText ? active.font : 0;
  const activeBold = isText ? active.bold : false;
  const activeAlign = isText ? active.align : 'center';
  const activeVAlign = isText ? active.valign : 'middle';
  const activeBg = resolveLabelGridActiveBg(selectedElement, isPromoPreview, session);

  const updateStyle = (key: string, val: any) =>
    applyLabelGridStyleUpdate(selectedElement, isPromoPreview, session, key, val);

  const cycleAlign = () => {
    const next: Record<string, 'left' | 'center' | 'right'> = {
      left: 'center',
      center: 'right',
      right: 'left',
    };
    updateStyle('align', next[activeAlign]);
  };

  const cycleVAlign = () => {
    const next: Record<string, 'top' | 'middle' | 'bottom'> = {
      top: 'middle',
      middle: 'bottom',
      bottom: 'top',
    };
    updateStyle('valign', next[activeVAlign]);
  };

  const toolbarState = {
    isInactive,
    isDesignMode,
    isPromoPreview,
    selectedElement,
    activeBackground: activeBg,
    snapEnabled,
    showColorPalette,
    activeColor,
    activeSize,
    activeBold,
    activeAlign,
    activeVerticalAlign: activeVAlign,
    priceFontSizes: {
      tens: session.priceFontSizeTens,
      hundreds: session.priceFontSizeHundreds,
      thousands: session.priceFontSizeThousands,
      tenThousands: session.priceFontSizeTenThousands,
    },
    fontFamily: session.fontFamily,
    priceFormat: session.priceFormat,
  };

  const toolbarHandlers = {
    onExitDesignMode: () => setIsDesignMode(false),
    onChangePreviewMode: (promo: boolean) => {
      setIsPromoPreview(promo);
      setSelectedElement(null);
    },
    onAddExtraField: addExtraField,
    onUpdateStyle: updateStyle,
    onToggleSnap: () => setSnapEnabled(!snapEnabled),
    onToggleColorPalette: setShowColorPalette,
    onPriceFontSizeChange: (
      scale: 'tens' | 'hundreds' | 'thousands' | 'tenThousands',
      value: number
    ) => {
      if (scale === 'tens') session.setPriceFontSizeTens(value);
      else if (scale === 'hundreds') session.setPriceFontSizeHundreds(value);
      else if (scale === 'thousands') session.setPriceFontSizeThousands(value);
      else session.setPriceFontSizeTenThousands(value);
    },
    onCycleAlign: cycleAlign,
    onCycleVerticalAlign: cycleVAlign,
    onFontFamilyChange: session.setFontFamily,
    onTogglePriceFormat: () =>
      session.setPriceFormat((prev) => (prev === 'split' ? 'standard' : 'split')),
    onClearSelection: () => setSelectedElement(null),
  };

  return {
    selectedElement,
    setSelectedElement,
    editingTextElement,
    setEditingTextElement,
    resizingElement,
    setResizingElement,
    draggingElement,
    setDraggingElement,
    previewRef,
    setPreviewRef,
    showGuides,
    isDesignMode,
    setIsDesignMode,
    snapEnabled,
    setSnapEnabled,
    showColorPalette,
    setShowColorPalette,
    isPromoPreview,
    setIsPromoPreview,
    handleMouseDownResize,
    handleMouseMove,
    handleMouseUp,
    addExtraField,
    duplicateExtraField,
    removeExtraField,
    getActiveValue,
    updateStyle,
    cycleAlign,
    cycleVAlign,
    toolbarState,
    toolbarHandlers,
  };
}
