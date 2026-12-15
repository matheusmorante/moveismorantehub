import React from 'react';
import { FONT_OPTIONS } from '../../../types/PriceLabelArtEditorTypes';

interface PriceLabelBatchSelectionControlsProps {
  selectedCount: number;
  onBatchFontFamily: (font: string) => void;
  onBatchFontSize: (size: number) => void;
}

/** Exibe controles em lote de fonte e tamanho quando há múltiplos elementos selecionados. */
export const PriceLabelBatchSelectionControls: React.FC<PriceLabelBatchSelectionControlsProps> = ({
  selectedCount,
  onBatchFontFamily,
  onBatchFontSize,
}) => (
  <div className="flex min-w-0 flex-wrap items-center gap-3.5 lg:flex-nowrap animate-fade-in">
    <div className="flex flex-col gap-0.5 items-start shrink-0">
      <span className="text-[9px] font-bold text-slate-500 uppercase leading-none">
        Seleção:
      </span>
      <div className="flex items-center gap-1.5 px-3 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shrink-0 shadow-xs h-8">
        <i className="bi bi-layers-half text-xs" />
        <span>{selectedCount} Elementos</span>
      </div>
    </div>

    <div className="flex flex-col gap-0.5 items-start shrink-0">
      <span className="text-[9px] font-bold text-slate-500 uppercase leading-none">
        Fonte (Lote):
      </span>
      <select
        value=""
        onChange={(e) => onBatchFontFamily(e.target.value)}
        className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-bold outline-none h-8 cursor-pointer shadow-xs"
      >
        <option value="" disabled>
          Alterar tipografia...
        </option>
        {FONT_OPTIONS.map((font) => (
          <option key={font.value} value={font.value} style={{ fontFamily: font.value }}>
            {font.label}
          </option>
        ))}
      </select>
    </div>

    <div className="flex flex-col gap-0.5 items-start shrink-0">
      <span className="text-[9px] font-bold text-slate-500 uppercase leading-none">
        Tamanho (Lote):
      </span>
      <div className="flex items-center gap-1 h-8">
        <input
          type="number"
          min="1"
          max="1000"
          placeholder="Ex: 24"
          onChange={(e) => onBatchFontSize(Number(e.target.value))}
          className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1 text-xs font-black w-16 text-center h-8"
        />
        <span className="text-[10px] font-bold text-slate-400">px</span>
      </div>
    </div>
  </div>
);
