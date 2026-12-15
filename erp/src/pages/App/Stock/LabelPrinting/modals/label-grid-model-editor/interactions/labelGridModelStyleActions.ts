import type { useLabelGridModelSession } from '../useLabelGridModelSession';

type Session = ReturnType<typeof useLabelGridModelSession>;

/** Resolve a cor de fundo ativa exibida na barra para o elemento selecionado no modelo em grade. */
export function resolveLabelGridActiveBg(
  selectedElement: string | null,
  isPromoPreview: boolean,
  session: Session
): string {
  if (!selectedElement) return session.bgColor;
  if (selectedElement === 'name') {
    return isPromoPreview ? session.promoNameBgColor : session.nameBgColor;
  }
  if (
    selectedElement === 'mainPrice' ||
    selectedElement === 'priceSymbol' ||
    selectedElement === 'priceDecimals'
  ) {
    return isPromoPreview ? session.promoBgColor : session.priceBgColor;
  }
  return 'transparent';
}

type StyleSetters = {
  color?: (v: any) => void;
  size?: (v: any) => void;
  bold?: (v: any) => void;
  align?: (v: any) => void;
  valign?: (v: any) => void;
  bg?: (v: any) => void;
};

/** Aplica atualização de estilo ao elemento selecionado no preview padrão ou promocional. */
export function applyLabelGridStyleUpdate(
  selectedElement: string | null,
  isPromoPreview: boolean,
  session: Session,
  key: string,
  val: any
): void {
  if (!selectedElement) {
    if (key === 'bg') session.setBgColor(val);
    return;
  }

  const staticTargets: Record<string, StyleSetters> = {
    name: isPromoPreview
      ? {
          color: session.setPromoNameColor,
          size: session.setPromoNameFontSize,
          bold: session.setPromoNameBold,
          align: session.setPromoNameAlign,
          valign: session.setPromoNameVAlign,
          bg: session.setPromoNameBgColor,
        }
      : {
          color: session.setNameColor,
          size: session.setNameFontSize,
          bold: session.setNameBold,
          align: session.setNameAlign,
          valign: session.setNameVAlign,
          bg: session.setNameBgColor,
        },
    mainPrice: isPromoPreview
      ? {
          color: session.setPromoPriceColor,
          size: (v: any) => {
            session.setPromoPriceFontSize(v);
            session.setPromoFontSize(v);
          },
          bold: session.setPromoPriceBold,
          align: session.setPromoPriceAlign,
          valign: session.setPromoPriceVAlign,
          bg: session.setPromoBgColor,
        }
      : {
          color: session.setPriceColor,
          size: session.setPriceFontSize,
          bold: session.setPriceBold,
          align: session.setPriceAlign,
          valign: session.setPriceVAlign,
          bg: session.setPriceBgColor,
        },
    oldPrice: {
      color: session.setOldPriceColor,
      size: session.setOldPriceFontSize,
      bold: session.setOldPriceBold,
      align: session.setOldPriceAlign,
      valign: session.setOldPriceVAlign,
    },
    priceSymbol: isPromoPreview
      ? {
          color: session.setPromoPriceSymbolColor,
          size: session.setPromoPriceSymbolFontSize,
          bold: session.setPromoPriceSymbolBold,
          bg: session.setPriceBgColor,
        }
      : {
          color: session.setPriceSymbolColor,
          size: session.setPriceSymbolFontSize,
          bold: session.setPriceSymbolBold,
          bg: session.setPriceBgColor,
        },
    priceDecimals: isPromoPreview
      ? {
          color: session.setPromoPriceDecimalsColor,
          size: session.setPromoPriceDecimalsFontSize,
          bold: session.setPromoPriceDecimalsBold,
          bg: session.setPriceBgColor,
        }
      : {
          color: session.setPriceDecimalsColor,
          size: session.setPriceDecimalsFontSize,
          bold: session.setPriceDecimalsBold,
          bg: session.setPriceBgColor,
        },
  };

  if (selectedElement in staticTargets) {
    const setter = staticTargets[selectedElement][key as keyof StyleSetters];
    setter?.(val);
    return;
  }

  if (selectedElement.startsWith('extra_')) {
    const update = (prev: any[]) =>
      prev.map((f) => {
        if (f.id !== selectedElement) return f;
        if (key === 'color' || key === 'size' || key === 'bold' || key === 'text' || key === 'align') {
          return { ...f, [key]: val };
        }
        return f;
      });
    if (isPromoPreview) session.setExtraFieldsPromo(update);
    else session.setExtraFields(update);
  }
}
