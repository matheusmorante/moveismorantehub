export type PriceLabelMagnitudeSnapshotSetters = Record<string, (value: any) => void>;

/** Monta a projeção de layout e tamanhos utilizada pela restauração seletiva de snapshot da etiqueta. */
export function buildPriceLabelCurrentLayout(state: {
  titlePos: { x: number; y: number };
  dePos: { x: number; y: number };
  normalPricePos: { x: number; y: number };
  porPos: { x: number; y: number };
  currencyPos: { x: number; y: number };
  promoPricePos: { x: number; y: number };
  centsPos: { x: number; y: number };
  installmentsPos: { x: number; y: number };
  dePricePorGroupPos: { x: number; y: number };
  titleFontSizeTens: number;
  titleFontSizeHundreds: number;
  titleFontSizeThousands: number;
  deFontSizeTens: number;
  deFontSizeHundreds: number;
  deFontSizeThousands: number;
  normalPriceFontSizeTens: number;
  normalPriceFontSizeHundreds: number;
  normalPriceFontSizeThousands: number;
  porFontSizeTens: number;
  porFontSizeHundreds: number;
  porFontSizeThousands: number;
  currencyFontSizeTens: number;
  currencyFontSizeHundreds: number;
  currencyFontSizeThousands: number;
  scaleTens: number;
  scaleHundreds: number;
  scaleThousands: number;
  scaleTenThousands: number;
  centsFontSizeTens: number;
  centsFontSizeHundreds: number;
  centsFontSizeThousands: number;
  installmentsFontSizeTens: number;
  installmentsFontSizeHundreds: number;
  installmentsFontSizeThousands: number;
}) {
  return {
    titlePos: state.titlePos,
    dePos: state.dePos,
    normalPricePos: state.normalPricePos,
    porPos: state.porPos,
    currencyPos: state.currencyPos,
    promoPricePos: state.promoPricePos,
    centsPos: state.centsPos,
    installmentsPos: state.installmentsPos,
    dePricePorGroupPos: state.dePricePorGroupPos,
    titleFontSizeTens: state.titleFontSizeTens,
    titleFontSizeHundreds: state.titleFontSizeHundreds,
    titleFontSizeThousands: state.titleFontSizeThousands,
    deFontSizeTens: state.deFontSizeTens,
    deFontSizeHundreds: state.deFontSizeHundreds,
    deFontSizeThousands: state.deFontSizeThousands,
    normalPriceFontSizeTens: state.normalPriceFontSizeTens,
    normalPriceFontSizeHundreds: state.normalPriceFontSizeHundreds,
    normalPriceFontSizeThousands: state.normalPriceFontSizeThousands,
    porFontSizeTens: state.porFontSizeTens,
    porFontSizeHundreds: state.porFontSizeHundreds,
    porFontSizeThousands: state.porFontSizeThousands,
    currencyFontSizeTens: state.currencyFontSizeTens,
    currencyFontSizeHundreds: state.currencyFontSizeHundreds,
    currencyFontSizeThousands: state.currencyFontSizeThousands,
    scaleTens: state.scaleTens,
    scaleHundreds: state.scaleHundreds,
    scaleThousands: state.scaleThousands,
    scaleTenThousands: state.scaleTenThousands,
    centsFontSizeTens: state.centsFontSizeTens,
    centsFontSizeHundreds: state.centsFontSizeHundreds,
    centsFontSizeThousands: state.centsFontSizeThousands,
    installmentsFontSizeTens: state.installmentsFontSizeTens,
    installmentsFontSizeHundreds: state.installmentsFontSizeHundreds,
    installmentsFontSizeThousands: state.installmentsFontSizeThousands,
  };
}

/** Constrói o snapshot atual de estilos e posicionamento por ordem de grandeza. */
export function buildPriceLabelMagnitudeSnapshot(state: Record<string, any>) {
  return {
    title: state.title,
    showTitle: state.showTitle,
    titleFontSizeTens: state.titleFontSizeTens,
    titleFontSizeHundreds: state.titleFontSizeHundreds,
    titleFontSizeThousands: state.titleFontSizeThousands,
    titleColor: state.titleColor,
    titleFontFamily: state.titleFontFamily,
    titlePos: state.titlePos,
    titleRotation: state.titleRotation,
    titleWidth: state.titleWidth,
    deText: state.deText,
    showDe: state.showDe,
    deFontSizeTens: state.deFontSizeTens,
    deFontSizeHundreds: state.deFontSizeHundreds,
    deFontSizeThousands: state.deFontSizeThousands,
    deColor: state.deColor,
    deFontFamily: state.deFontFamily,
    dePos: state.dePos,
    deRotation: state.deRotation,
    normalPrice: state.normalPrice,
    showNormalPrice: state.showNormalPrice,
    normalPriceFontSizeTens: state.normalPriceFontSizeTens,
    normalPriceFontSizeHundreds: state.normalPriceFontSizeHundreds,
    normalPriceFontSizeThousands: state.normalPriceFontSizeThousands,
    normalPriceColor: state.normalPriceColor,
    normalPriceFontFamily: state.normalPriceFontFamily,
    normalPricePos: state.normalPricePos,
    normalPriceRotation: state.normalPriceRotation,
    porText: state.porText,
    showPor: state.showPor,
    porFontSizeTens: state.porFontSizeTens,
    porFontSizeHundreds: state.porFontSizeHundreds,
    porFontSizeThousands: state.porFontSizeThousands,
    porColor: state.porColor,
    porFontFamily: state.porFontFamily,
    porPos: state.porPos,
    porRotation: state.porRotation,
    currencySymbol: state.currencySymbol,
    showCurrency: state.showCurrency,
    currencyFontSizeTens: state.currencyFontSizeTens,
    currencyFontSizeHundreds: state.currencyFontSizeHundreds,
    currencyFontSizeThousands: state.currencyFontSizeThousands,
    currencyColor: state.currencyColor,
    currencyFontFamily: state.currencyFontFamily,
    currencyPos: state.currencyPos,
    currencyRotation: state.currencyRotation,
    promoPrice: state.promoPrice,
    showPromoPrice: state.showPromoPrice,
    showPromoPriceTens: state.showPromoPriceTens,
    showPromoPriceHundreds: state.showPromoPriceHundreds,
    showPromoPriceThousands: state.showPromoPriceThousands,
    priceColor: state.priceColor,
    promoPriceFontFamily: state.promoPriceFontFamily,
    promoPricePos: state.promoPricePos,
    promoPriceRotation: state.promoPriceRotation,
    scaleTens: state.scaleTens,
    scaleHundreds: state.scaleHundreds,
    scaleThousands: state.scaleThousands,
    scaleTenThousands: state.scaleTenThousands,
    centsText: state.centsText,
    showCents: state.showCents,
    centsFontSizeTens: state.centsFontSizeTens,
    centsFontSizeHundreds: state.centsFontSizeHundreds,
    centsFontSizeThousands: state.centsFontSizeThousands,
    centsColor: state.centsColor,
    centsFontFamily: state.centsFontFamily,
    centsPos: state.centsPos,
    centsRotation: state.centsRotation,
    showInstallments: state.showInstallments,
    installments: state.installments,
    installmentsFontSizeTens: state.installmentsFontSizeTens,
    installmentsFontSizeHundreds: state.installmentsFontSizeHundreds,
    installmentsFontSizeThousands: state.installmentsFontSizeThousands,
    installmentsColor: state.installmentsColor,
    installmentsFontFamily: state.installmentsFontFamily,
    installmentsPos: state.installmentsPos,
    installmentsRotation: state.installmentsRotation,
    dePricePorGroupPos: state.dePricePorGroupPos,
    dePricePorGroupRotation: state.dePricePorGroupRotation,
    dePricePorGroupGap: state.dePricePorGroupGap,
    bgColor: state.bgColor,
  };
}

/** Reúne os setters de estado usados para aplicar snapshots por grandeza. */
export function buildPriceLabelMagnitudeSnapshotSetters(
  state: PriceLabelMagnitudeSnapshotSetters
): PriceLabelMagnitudeSnapshotSetters {
  return {
    setTitle: state.setTitle,
    setShowTitle: state.setShowTitle,
    setTitleFontSizeTens: state.setTitleFontSizeTens,
    setTitleFontSizeHundreds: state.setTitleFontSizeHundreds,
    setTitleFontSizeThousands: state.setTitleFontSizeThousands,
    setTitleColor: state.setTitleColor,
    setTitleFontFamily: state.setTitleFontFamily,
    setTitlePos: state.setTitlePos,
    setTitleRotation: state.setTitleRotation,
    setTitleWidth: state.setTitleWidth,
    setDeText: state.setDeText,
    setShowDe: state.setShowDe,
    setDeFontSizeTens: state.setDeFontSizeTens,
    setDeFontSizeHundreds: state.setDeFontSizeHundreds,
    setDeFontSizeThousands: state.setDeFontSizeThousands,
    setDeColor: state.setDeColor,
    setDeFontFamily: state.setDeFontFamily,
    setDePos: state.setDePos,
    setDeRotation: state.setDeRotation,
    setNormalPrice: state.setNormalPrice,
    setShowNormalPrice: state.setShowNormalPrice,
    setNormalPriceFontSizeTens: state.setNormalPriceFontSizeTens,
    setNormalPriceFontSizeHundreds: state.setNormalPriceFontSizeHundreds,
    setNormalPriceFontSizeThousands: state.setNormalPriceFontSizeThousands,
    setNormalPriceColor: state.setNormalPriceColor,
    setNormalPriceFontFamily: state.setNormalPriceFontFamily,
    setNormalPricePos: state.setNormalPricePos,
    setNormalPriceRotation: state.setNormalPriceRotation,
    setPorText: state.setPorText,
    setShowPor: state.setShowPor,
    setPorFontSizeTens: state.setPorFontSizeTens,
    setPorFontSizeHundreds: state.setPorFontSizeHundreds,
    setPorFontSizeThousands: state.setPorFontSizeThousands,
    setPorColor: state.setPorColor,
    setPorFontFamily: state.setPorFontFamily,
    setPorPos: state.setPorPos,
    setPorRotation: state.setPorRotation,
    setCurrencySymbol: state.setCurrencySymbol,
    setShowCurrency: state.setShowCurrency,
    setCurrencyFontSizeTens: state.setCurrencyFontSizeTens,
    setCurrencyFontSizeHundreds: state.setCurrencyFontSizeHundreds,
    setCurrencyFontSizeThousands: state.setCurrencyFontSizeThousands,
    setCurrencyColor: state.setCurrencyColor,
    setCurrencyFontFamily: state.setCurrencyFontFamily,
    setCurrencyPos: state.setCurrencyPos,
    setCurrencyRotation: state.setCurrencyRotation,
    setPromoPrice: state.setPromoPrice,
    setShowPromoPrice: state.setShowPromoPrice,
    setShowPromoPriceTens: state.setShowPromoPriceTens,
    setShowPromoPriceHundreds: state.setShowPromoPriceHundreds,
    setShowPromoPriceThousands: state.setShowPromoPriceThousands,
    setPriceColor: state.setPriceColor,
    setPromoPriceFontFamily: state.setPromoPriceFontFamily,
    setPromoPricePos: state.setPromoPricePos,
    setPromoPriceRotation: state.setPromoPriceRotation,
    setScaleTens: state.setScaleTens,
    setScaleHundreds: state.setScaleHundreds,
    setScaleThousands: state.setScaleThousands,
    setScaleTenThousands: state.setScaleTenThousands,
    setCentsText: state.setCentsText,
    setShowCents: state.setShowCents,
    setCentsFontSizeTens: state.setCentsFontSizeTens,
    setCentsFontSizeHundreds: state.setCentsFontSizeHundreds,
    setCentsFontSizeThousands: state.setCentsFontSizeThousands,
    setCentsColor: state.setCentsColor,
    setCentsFontFamily: state.setCentsFontFamily,
    setCentsPos: state.setCentsPos,
    setCentsRotation: state.setCentsRotation,
    setShowInstallments: state.setShowInstallments,
    setInstallments: state.setInstallments,
    setInstallmentsFontSizeTens: state.setInstallmentsFontSizeTens,
    setInstallmentsFontSizeHundreds: state.setInstallmentsFontSizeHundreds,
    setInstallmentsFontSizeThousands: state.setInstallmentsFontSizeThousands,
    setInstallmentsColor: state.setInstallmentsColor,
    setInstallmentsFontFamily: state.setInstallmentsFontFamily,
    setInstallmentsPos: state.setInstallmentsPos,
    setInstallmentsRotation: state.setInstallmentsRotation,
    setDePricePorGroupPos: state.setDePricePorGroupPos,
    setDePricePorGroupRotation: state.setDePricePorGroupRotation,
    setDePricePorGroupGap: state.setDePricePorGroupGap,
    setBgColor: state.setBgColor,
  };
}
