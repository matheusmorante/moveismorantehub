import type { useLabelGridModelSession } from '../useLabelGridModelSession';

type Session = ReturnType<typeof useLabelGridModelSession>;

/** Aplica redimensionamento vertical de fonte no elemento selecionado. */
export function applyLabelGridFontResize(
  resizingElement: string,
  newValue: number,
  isPromoPreview: boolean,
  session: Session
): void {
  if (resizingElement === 'name') {
    if (isPromoPreview) session.setPromoNameFontSize(newValue);
    else session.setNameFontSize(newValue);
  } else if (resizingElement === 'mainPrice') {
    if (isPromoPreview) {
      session.setPromoPriceFontSize(newValue);
      session.setPromoFontSize(newValue);
    } else {
      session.setPriceFontSize(newValue);
    }
  } else if (resizingElement === 'oldPrice') {
    session.setOldPriceFontSize(newValue);
  } else if (resizingElement === 'priceSymbol') {
    if (isPromoPreview) session.setPromoPriceSymbolFontSize(newValue);
    else session.setPriceSymbolFontSize(newValue);
  } else if (resizingElement === 'priceDecimals') {
    if (isPromoPreview) session.setPromoPriceDecimalsFontSize(newValue);
    else session.setPriceDecimalsFontSize(newValue);
  } else if (resizingElement.startsWith('extra_')) {
    const update = (prev: any[]) =>
      prev.map((f) => (f.id === resizingElement ? { ...f, size: newValue } : f));
    if (isPromoPreview) session.setExtraFieldsPromo(update);
    else session.setExtraFields(update);
  }
}

/** Aplica redimensionamento horizontal pelas alças esquerda ou direita. */
export function applyLabelGridWidthResize(params: {
  resizingElement: string;
  resizeSide: 'left' | 'right';
  resizeStartX: number;
  resizeStartWidth: number;
  deltaPX: number;
  isPromoPreview: boolean;
  session: Session;
}): void {
  const {
    resizingElement,
    resizeSide,
    resizeStartX,
    resizeStartWidth,
    deltaPX,
    isPromoPreview,
    session,
  } = params;
  const isLeft = resizeSide === 'left';
  const fixedEdge = isLeft ? resizeStartX + resizeStartWidth / 2 : resizeStartX - resizeStartWidth / 2;
  const requestedWidth = isLeft ? resizeStartWidth - deltaPX : resizeStartWidth + deltaPX;
  const maxPossibleWidth = isLeft ? fixedEdge : 100 - fixedEdge;
  const newWidth = Math.max(5, Math.min(maxPossibleWidth, requestedWidth));
  const newX = isLeft ? fixedEdge - newWidth / 2 : fixedEdge + newWidth / 2;

  if (resizingElement === 'name') {
    if (isPromoPreview) {
      session.setPromoNameWidth(newWidth);
      session.setPromoNamePos((p) => ({ ...p, x: newX }));
    } else {
      session.setNameWidth(newWidth);
      session.setNamePos((p) => ({ ...p, x: newX }));
    }
  } else if (resizingElement === 'mainPrice') {
    if (isPromoPreview) {
      session.setPromoWidth(newWidth);
      session.setPromoPos((p) => ({ ...p, x: newX }));
    } else {
      session.setPriceWidth(newWidth);
      session.setPricePos((p) => ({ ...p, x: newX }));
    }
  } else if (resizingElement === 'oldPrice') {
    session.setOldPriceWidth(newWidth);
    session.setOldPricePos((p) => ({ ...p, x: newX }));
  } else if (resizingElement.startsWith('extra_')) {
    const update = (prev: any[]) =>
      prev.map((f) => (f.id === resizingElement ? { ...f, width: newWidth, x: newX } : f));
    if (isPromoPreview) session.setExtraFieldsPromo(update);
    else session.setExtraFields(update);
  }
}

/** Aplica arraste livre com snap central e limites do canvas percentual. */
export function applyLabelGridDragMove(params: {
  draggingElement: string;
  newX: number;
  newY: number;
  snapEnabled: boolean;
  isPromoPreview: boolean;
  session: Session;
  setShowGuides: (guides: { h: boolean; v: boolean }) => void;
}): void {
  const { draggingElement, newX, newY, snapEnabled, isPromoPreview, session, setShowGuides } = params;
  const snappedX = snapEnabled && Math.abs(newX - 50) < 3.5 ? 50 : newX;
  const snappedY = snapEnabled && Math.abs(newY - 50) < 3.5 ? 50 : newY;

  setShowGuides({
    h: snapEnabled && snappedX === 50,
    v: snapEnabled && snappedY === 50,
  });

  const getElemSize = () => {
    if (draggingElement === 'name') {
      return {
        w: isPromoPreview ? session.promoNameWidth : session.nameWidth,
        h: isPromoPreview ? session.promoNameHeight : session.nameHeight,
      };
    }
    if (draggingElement === 'mainPrice') {
      return {
        w: isPromoPreview ? session.promoWidth : session.priceWidth,
        h: isPromoPreview ? session.promoHeight : session.priceHeight,
      };
    }
    if (draggingElement === 'oldPrice') return { w: session.oldPriceWidth, h: session.oldPriceHeight };
    if (draggingElement === 'barcode') return { w: 80, h: 15 };
    if (draggingElement.startsWith('extra_')) {
      const f = (isPromoPreview ? session.extraFieldsPromo : session.extraFields).find(
        (field) => field.id === draggingElement
      );
      return { w: f?.width || 40, h: f?.height || 10 };
    }
    return { w: 10, h: 10 };
  };

  const size = getElemSize();
  const finalX = Math.max(size.w / 2, Math.min(100 - size.w / 2, snappedX));
  const finalY = Math.max(size.h / 2, Math.min(100 - size.h / 2, snappedY));

  if (draggingElement === 'name') {
    if (isPromoPreview) session.setPromoNamePos({ x: finalX, y: finalY });
    else session.setNamePos({ x: finalX, y: finalY });
  } else if (draggingElement === 'mainPrice') {
    if (isPromoPreview) session.setPromoPos({ x: finalX, y: finalY });
    else session.setPricePos({ x: finalX, y: finalY });
  } else if (draggingElement === 'oldPrice') {
    session.setOldPricePos({ x: finalX, y: finalY });
  } else if (draggingElement === 'barcode') {
    if (isPromoPreview) session.setPromoBarcodePos({ x: finalX, y: finalY });
    else session.setBarcodePos({ x: finalX, y: finalY });
  } else if (draggingElement === 'priceSymbol') {
    const sX = Math.max(5, Math.min(95, snappedX));
    const sY = Math.max(5, Math.min(95, snappedY));
    if (isPromoPreview) session.setPromoPriceSymbolPos({ x: sX, y: sY });
    else session.setPriceSymbolPos({ x: sX, y: sY });
  } else if (draggingElement === 'priceDecimals') {
    const sX = Math.max(5, Math.min(95, snappedX));
    const sY = Math.max(5, Math.min(95, snappedY));
    if (isPromoPreview) session.setPromoPriceDecimalsPos({ x: sX, y: sY });
    else session.setPriceDecimalsPos({ x: sX, y: sY });
  } else if (draggingElement.startsWith('extra_')) {
    const update = (prev: any[]) =>
      prev.map((f) => (f.id === draggingElement ? { ...f, x: finalX, y: finalY } : f));
    if (isPromoPreview) session.setExtraFieldsPromo(update);
    else session.setExtraFields(update);
  }
}
