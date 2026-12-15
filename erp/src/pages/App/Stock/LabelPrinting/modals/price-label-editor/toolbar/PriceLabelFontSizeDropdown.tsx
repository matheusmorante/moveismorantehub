import React from 'react';
import type { PriceLabelSelectedElementToolbarProps } from './priceLabelSelectedElementTypes';

type FontSizeDropdownProps = Pick<
  PriceLabelSelectedElementToolbarProps,
  | 'selectedElement'
  | 'showSizeDropdown'
  | 'setShowSizeDropdown'
  | 'scaleTens'
  | 'setScaleTens'
  | 'showPromoPriceTens'
  | 'setShowPromoPriceTens'
  | 'scaleHundreds'
  | 'setScaleHundreds'
  | 'showPromoPriceHundreds'
  | 'setShowPromoPriceHundreds'
  | 'scaleThousands'
  | 'setScaleThousands'
  | 'showPromoPriceThousands'
  | 'setShowPromoPriceThousands'
  | 'titleFontSizeTens'
  | 'setTitleFontSizeTens'
  | 'setTitleFontSizeHundreds'
  | 'setTitleFontSizeThousands'
  | 'deFontSizeTens'
  | 'setDeFontSizeTens'
  | 'setDeFontSizeHundreds'
  | 'setDeFontSizeThousands'
  | 'normalPriceFontSizeTens'
  | 'setNormalPriceFontSizeTens'
  | 'setNormalPriceFontSizeHundreds'
  | 'setNormalPriceFontSizeThousands'
  | 'porFontSizeTens'
  | 'setPorFontSizeTens'
  | 'setPorFontSizeHundreds'
  | 'setPorFontSizeThousands'
  | 'currencyFontSizeTens'
  | 'setCurrencyFontSizeTens'
  | 'setCurrencyFontSizeHundreds'
  | 'setCurrencyFontSizeThousands'
  | 'centsFontSizeTens'
  | 'setCentsFontSizeTens'
  | 'setCentsFontSizeHundreds'
  | 'setCentsFontSizeThousands'
  | 'installmentsFontSizeTens'
  | 'setInstallmentsFontSizeTens'
  | 'setInstallmentsFontSizeHundreds'
  | 'setInstallmentsFontSizeThousands'
>;

/** Controla o menu suspenso de tamanhos de fonte (promoção por magnitude ou elemento único). */
export const PriceLabelFontSizeDropdown: React.FC<FontSizeDropdownProps> = (props) => {
  const { selectedElement, showSizeDropdown, setShowSizeDropdown } = props;

  const promoMagnitudeControls = [
    {
      label: 'Dezena',
      scale: props.scaleTens,
      setScale: props.setScaleTens,
      visible: props.showPromoPriceTens,
      setVisible: props.setShowPromoPriceTens,
    },
    {
      label: 'Centena',
      scale: props.scaleHundreds,
      setScale: props.setScaleHundreds,
      visible: props.showPromoPriceHundreds,
      setVisible: props.setShowPromoPriceHundreds,
    },
    {
      label: 'Milhar',
      scale: props.scaleThousands,
      setScale: props.setScaleThousands,
      visible: props.showPromoPriceThousands,
      setVisible: props.setShowPromoPriceThousands,
    },
  ];

  const singleElementSizeAccessors: Record<
    string,
    { value: number; setAll: (size: number) => void }
  > = {
    title: {
      value: props.titleFontSizeTens,
      setAll: (v) => {
        props.setTitleFontSizeTens(v);
        props.setTitleFontSizeHundreds(v);
        props.setTitleFontSizeThousands(v);
      },
    },
    deText: {
      value: props.deFontSizeTens,
      setAll: (v) => {
        props.setDeFontSizeTens(v);
        props.setDeFontSizeHundreds(v);
        props.setDeFontSizeThousands(v);
      },
    },
    normalPrice: {
      value: props.normalPriceFontSizeTens,
      setAll: (v) => {
        props.setNormalPriceFontSizeTens(v);
        props.setNormalPriceFontSizeHundreds(v);
        props.setNormalPriceFontSizeThousands(v);
      },
    },
    porText: {
      value: props.porFontSizeTens,
      setAll: (v) => {
        props.setPorFontSizeTens(v);
        props.setPorFontSizeHundreds(v);
        props.setPorFontSizeThousands(v);
      },
    },
    currencySymbol: {
      value: props.currencyFontSizeTens,
      setAll: (v) => {
        props.setCurrencyFontSizeTens(v);
        props.setCurrencyFontSizeHundreds(v);
        props.setCurrencyFontSizeThousands(v);
      },
    },
    cents: {
      value: props.centsFontSizeTens,
      setAll: (v) => {
        props.setCentsFontSizeTens(v);
        props.setCentsFontSizeHundreds(v);
        props.setCentsFontSizeThousands(v);
      },
    },
    installments: {
      value: props.installmentsFontSizeTens,
      setAll: (v) => {
        props.setInstallmentsFontSizeTens(v);
        props.setInstallmentsFontSizeHundreds(v);
        props.setInstallmentsFontSizeThousands(v);
      },
    },
  };

  const singleSizeAccessor =
    (selectedElement && singleElementSizeAccessors[selectedElement]) ||
    singleElementSizeAccessors.installments;

  return (
    <div className="relative shrink-0 flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowSizeDropdown(!showSizeDropdown);
        }}
        className="px-2 py-1 text-xs font-black text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 bg-transparent border-0 cursor-pointer flex items-center gap-1.5 transition-colors"
      >
        <span>Tamanho</span>
        <i
          className={`bi bi-chevron-down text-[10px] transition-transform ${showSizeDropdown ? 'rotate-180' : ''}`}
        />
      </button>

      {showSizeDropdown && (
        <>
          <div className="fixed inset-0 z-[100]" onClick={() => setShowSizeDropdown(false)} />
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed left-4 right-4 top-32 mt-1 w-auto lg:absolute lg:top-full lg:left-0 lg:right-auto lg:w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 z-[200] animate-fade-in flex flex-col gap-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="text-[10px] font-black text-slate-800 dark:text-white uppercase tracking-wider">
                Tamanho da Fonte (px)
              </span>
              <button
                type="button"
                onClick={() => setShowSizeDropdown(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                <i className="bi bi-x-lg text-xs" />
              </button>
            </div>

            {selectedElement === 'promoPrice' ? (
              promoMagnitudeControls.map((control) => (
                <div key={control.label} className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {control.label}:
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        value={control.scale}
                        onChange={(e) => control.setScale(Number(e.target.value))}
                        className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1 text-xs font-black w-16 text-center h-8"
                      />
                      <span className="text-[10px] font-bold text-slate-400">px</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => control.setVisible(!control.visible)}
                      title={control.visible ? `Ocultar ${control.label}` : `Exibir ${control.label}`}
                      className={`w-8 h-8 rounded-xl text-xs font-black flex items-center justify-center transition-colors cursor-pointer border ${
                        control.visible
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-100 text-slate-400 border-slate-300 dark:bg-slate-800 dark:text-slate-500'
                      }`}
                    >
                      <i className={`bi ${control.visible ? 'bi-eye-fill' : 'bi-eye-slash-fill'}`} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Tamanho da Fonte:
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={singleSizeAccessor.value}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (selectedElement && selectedElement in singleElementSizeAccessors) {
                        singleSizeAccessor.setAll(v);
                      }
                    }}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1 text-xs font-black w-20 text-center h-8"
                  />
                  <span className="text-[10px] font-bold text-slate-400">px</span>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
