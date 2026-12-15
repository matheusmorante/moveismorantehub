import type { PriceLabelLayerKey } from '../../../types/PriceLabelArtEditorTypes';
import type { UsePriceLabelCanvasDragInteractionParams } from '../usePriceLabelCanvasDragInteraction';

export interface UsePriceLabelCanvasInteractionsParams extends UsePriceLabelCanvasDragInteractionParams {
  titleRotation: number;
  setTitleRotation: (val: number) => void;
  dePricePorGroupRotation: number;
  setDePricePorGroupRotation: (val: number) => void;
  deRotation: number;
  setDeRotation: (val: number) => void;
  normalPriceRotation: number;
  setNormalPriceRotation: (val: number) => void;
  porRotation: number;
  setPorRotation: (val: number) => void;
  currencyRotation: number;
  setCurrencyRotation: (val: number) => void;
  promoPriceRotation: number;
  setPromoPriceRotation: (val: number) => void;
  centsRotation: number;
  setCentsRotation: (val: number) => void;
  installmentsRotation: number;
  setInstallmentsRotation: (val: number) => void;

  activeTitleFontSize: number;
  setTitleFontSizeTens: (val: number) => void;
  setTitleFontSizeHundreds: (val: number) => void;
  setTitleFontSizeThousands: (val: number) => void;

  activeDeFontSize: number;
  setDeFontSizeTens: (val: number) => void;
  setDeFontSizeHundreds: (val: number) => void;
  setDeFontSizeThousands: (val: number) => void;

  activeNormalPriceFontSize: number;
  setNormalPriceFontSizeTens: (val: number) => void;
  setNormalPriceFontSizeHundreds: (val: number) => void;
  setNormalPriceFontSizeThousands: (val: number) => void;

  activePorFontSize: number;
  setPorFontSizeTens: (val: number) => void;
  setPorFontSizeHundreds: (val: number) => void;
  setPorFontSizeThousands: (val: number) => void;

  activeCurrencyFontSize: number;
  setCurrencyFontSizeTens: (val: number) => void;
  setCurrencyFontSizeHundreds: (val: number) => void;
  setCurrencyFontSizeThousands: (val: number) => void;

  activeCentsFontSize: number;
  setCentsFontSizeTens: (val: number) => void;
  setCentsFontSizeHundreds: (val: number) => void;
  setCentsFontSizeThousands: (val: number) => void;

  activeInstallmentsFontSize: number;
  setInstallmentsFontSizeTens: (val: number) => void;
  setInstallmentsFontSizeHundreds: (val: number) => void;
  setInstallmentsFontSizeThousands: (val: number) => void;

  activeScale: number;
  scaleTens: number;
  setScaleTens: (val: number) => void;
  scaleHundreds: number;
  setScaleHundreds: (val: number) => void;
  scaleThousands: number;
  setScaleThousands: (val: number) => void;
  scaleTenThousands: number;
  setScaleTenThousands: (val: number) => void;
}

/** Resolve o tamanho inicial e os setters de fonte por camada durante redimensionamento no canvas. */
export function resolvePriceLabelResizeTarget(
  params: UsePriceLabelCanvasInteractionsParams,
  layer: PriceLabelLayerKey
): {
  initialSize: number;
  applyFontSize?: (size: number) => void;
} {
  const fontTargetMap: Record<
    string,
    { initialSize: number; setters: Array<(val: number) => void> }
  > = {
    title: {
      initialSize: params.activeTitleFontSize,
      setters: [params.setTitleFontSizeTens, params.setTitleFontSizeHundreds, params.setTitleFontSizeThousands],
    },
    deText: {
      initialSize: params.activeDeFontSize,
      setters: [params.setDeFontSizeTens, params.setDeFontSizeHundreds, params.setDeFontSizeThousands],
    },
    normalPrice: {
      initialSize: params.activeNormalPriceFontSize,
      setters: [
        params.setNormalPriceFontSizeTens,
        params.setNormalPriceFontSizeHundreds,
        params.setNormalPriceFontSizeThousands,
      ],
    },
    porText: {
      initialSize: params.activePorFontSize,
      setters: [params.setPorFontSizeTens, params.setPorFontSizeHundreds, params.setPorFontSizeThousands],
    },
    currencySymbol: {
      initialSize: params.activeCurrencyFontSize,
      setters: [
        params.setCurrencyFontSizeTens,
        params.setCurrencyFontSizeHundreds,
        params.setCurrencyFontSizeThousands,
      ],
    },
    cents: {
      initialSize: params.activeCentsFontSize,
      setters: [params.setCentsFontSizeTens, params.setCentsFontSizeHundreds, params.setCentsFontSizeThousands],
    },
    installments: {
      initialSize: params.activeInstallmentsFontSize,
      setters: [
        params.setInstallmentsFontSizeTens,
        params.setInstallmentsFontSizeHundreds,
        params.setInstallmentsFontSizeThousands,
      ],
    },
  };

  if (layer === 'promoPrice') {
    return { initialSize: params.activeScale };
  }
  const entry = layer ? fontTargetMap[layer] : undefined;
  if (!entry) return { initialSize: 14 };
  return {
    initialSize: entry.initialSize,
    applyFontSize: (size: number) => entry.setters.forEach((setter) => setter(size)),
  };
}

/** Resolve rotação inicial e setter correspondente para cada camada do editor de etiqueta. */
export function resolvePriceLabelRotationTarget(
  params: UsePriceLabelCanvasInteractionsParams,
  layer: PriceLabelLayerKey
): { initialRotation: number; setRotation?: (deg: number) => void } {
  const rotationMap: Record<
    string,
    { initialRotation: number; setRotation: (deg: number) => void }
  > = {
    title: { initialRotation: params.titleRotation, setRotation: params.setTitleRotation },
    dePricePorGroup: {
      initialRotation: params.dePricePorGroupRotation,
      setRotation: params.setDePricePorGroupRotation,
    },
    deText: { initialRotation: params.deRotation, setRotation: params.setDeRotation },
    normalPrice: {
      initialRotation: params.normalPriceRotation,
      setRotation: params.setNormalPriceRotation,
    },
    porText: { initialRotation: params.porRotation, setRotation: params.setPorRotation },
    currencySymbol: {
      initialRotation: params.currencyRotation,
      setRotation: params.setCurrencyRotation,
    },
    promoPrice: {
      initialRotation: params.promoPriceRotation,
      setRotation: params.setPromoPriceRotation,
    },
    cents: { initialRotation: params.centsRotation, setRotation: params.setCentsRotation },
    installments: {
      initialRotation: params.installmentsRotation,
      setRotation: params.setInstallmentsRotation,
    },
  };
  return (layer && rotationMap[layer]) || { initialRotation: 0 };
}
