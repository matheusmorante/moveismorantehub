import React from 'react';
import { FONT_OPTIONS } from '../../types/PriceLabelArtEditorTypes';
import type { PriceLabelSelectedElementToolbarProps } from './toolbar/priceLabelSelectedElementTypes';
import { PriceLabelBatchSelectionControls } from './toolbar/PriceLabelBatchSelectionControls';
import { PriceLabelFontSizeDropdown } from './toolbar/PriceLabelFontSizeDropdown';

export const PriceLabelSelectedElementToolbar: React.FC<PriceLabelSelectedElementToolbarProps> = (props) => {
  const {
    selectedElement,
    selectedElements,
    onClearSelection,
    priceLabelLayers,
    activeFontFamily,
    onFontChange,
    onBatchFontFamily,
    onBatchFontSize,
    dePricePorGroupGap,
    setDePricePorGroupGap,
    activeColor,
    onToggleColorPicker,
    showSizeDropdown,
  } = props;

  const activeLayer = priceLabelLayers.find((layer) => layer.key === selectedElement);

  return (
    <div
      className={`flex flex-wrap lg:flex-nowrap items-center justify-start gap-3 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-2 shrink-0 overflow-visible relative min-h-[44px] ${showSizeDropdown ? 'z-[1100]' : 'z-30'}`}
    >
      <button
        type="button"
        onClick={onClearSelection}
        disabled={!selectedElement && selectedElements.size === 0}
        title="Desmarcar Seleção"
        className={`w-8 h-8 rounded-xl transition cursor-pointer shrink-0 flex items-center justify-center ${
          selectedElement || selectedElements.size > 0
            ? 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
            : 'text-slate-300 dark:text-slate-700 cursor-not-allowed opacity-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
        }`}
      >
        <i className="bi bi-cursor-fill text-xs" />
      </button>

      <div className="h-6 w-px bg-slate-300 dark:bg-slate-800 shrink-0 mx-0.5" />

      {selectedElements.size > 1 ? (
        <PriceLabelBatchSelectionControls
          selectedCount={selectedElements.size}
          onBatchFontFamily={onBatchFontFamily}
          onBatchFontSize={onBatchFontSize}
        />
      ) : selectedElement ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3.5 lg:flex-nowrap animate-fade-in">
          <div className="flex flex-col gap-0.5 items-start shrink-0">
            <span className="text-[9px] font-bold text-slate-500 uppercase leading-none">
              Elemento:
            </span>
            <div className="flex items-center gap-1.5 px-3 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shrink-0 shadow-xs h-8">
              <i className={`bi ${activeLayer?.icon}`} />
              <span>{activeLayer?.label}</span>
            </div>
          </div>

          {selectedElement !== 'background' && selectedElement !== 'dePricePorGroup' && (
            <div className="flex flex-col gap-0.5 items-start shrink-0">
              <span className="text-[9px] font-bold text-slate-500 uppercase leading-none">
                Fonte:
              </span>
              <select
                value={activeFontFamily}
                onChange={(e) => onFontChange(e.target.value)}
                className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-bold outline-none h-8 cursor-pointer shadow-xs"
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font.value} value={font.value} style={{ fontFamily: font.value }}>
                    {font.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedElement === 'dePricePorGroup' && (
            <div className="flex flex-col gap-0.5 items-start shrink-0">
              <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 uppercase leading-none">
                Espaçamento do Grupo:
              </span>
              <div className="flex items-center gap-1 h-8">
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={dePricePorGroupGap}
                  onChange={(e) => setDePricePorGroupGap(Number(e.target.value))}
                  className="bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400 rounded-xl px-2 py-1 text-xs font-black w-16 text-center h-8"
                />
                <span className="text-[10px] font-bold text-slate-400">px</span>
              </div>
            </div>
          )}

          {selectedElement !== 'background' && selectedElement !== 'dePricePorGroup' && (
            <PriceLabelFontSizeDropdown {...props} />
          )}

          {selectedElement !== 'dePricePorGroup' && (
            <div className="relative shrink-0 flex items-center">
              <button
                type="button"
                onClick={onToggleColorPicker}
                className="relative flex items-center justify-center w-8 h-8 rounded-xl border border-slate-300 dark:border-slate-700 shadow-xs cursor-pointer overflow-hidden p-0.5 bg-white dark:bg-slate-900 active:scale-95 transition-all"
                title="Alterar Cor"
              >
                <div
                  className="w-full h-full rounded-lg border border-white/60"
                  style={{ backgroundColor: activeColor }}
                />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default PriceLabelSelectedElementToolbar;
