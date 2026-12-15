import React from 'react';
import { copyImageUrlToClipboard } from '../../../services/imageClipboardUtils';

export interface VariationPhotoItem {
  variationId: string;
  variationName: string;
  url: string;
}

interface PromptVariationPhotosGridProps {
  variations: readonly VariationPhotoItem[];
  onChangeVariation: (variationId: string, variationName: string) => void;
}

/**
 * Displays the additional variation photos with copy and change actions.
 */
export const PromptVariationPhotosGrid: React.FC<PromptVariationPhotosGridProps> = ({
  variations,
  onChangeVariation,
}) => (
  <div className="flex flex-col justify-between rounded-xl bg-slate-950/90 border border-purple-900/40 p-3 space-y-2.5 shadow-sm sm:col-span-2 lg:col-span-1">
    <div className="flex items-center justify-between">
      <span className="text-[9px] font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded border border-purple-500/30">
        DEMAIS VARIAÇÕES ({variations.length})
      </span>
      <span className="text-[10px] text-slate-400">Outras cores do produto</span>
    </div>

    {variations.length > 0 ? (
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2 overflow-y-auto max-h-32 py-1 scrollbar-thin scrollbar-thumb-slate-700">
        {variations.map((variation, index) => (
          <div
            key={`${variation.variationId}-${index}`}
            className="text-center flex flex-col items-center bg-slate-900/60 p-1.5 rounded-lg border border-slate-800"
          >
            <img
              src={variation.url}
              alt={variation.variationName}
              className="w-12 h-12 rounded object-cover border border-slate-700 hover:border-purple-400 transition shadow-sm bg-slate-950 cursor-pointer"
              onClick={() =>
                void copyImageUrlToClipboard(variation.url, `Foto Variação: ${variation.variationName}`)
              }
              title="Clique para copiar a foto (Ctrl+V no ChatGPT)"
            />
            <span
              className="block text-[9px] text-slate-200 truncate max-w-[70px] mt-1 font-semibold"
              title={variation.variationName}
            >
              {variation.variationName}
            </span>
            <div className="flex items-center gap-1 mt-0.5">
              <button
                type="button"
                onClick={() =>
                  void copyImageUrlToClipboard(variation.url, `Variação ${variation.variationName}`)
                }
                className="text-[9px] text-slate-400 hover:text-white"
                title="Copiar imagem"
              >
                📋
              </button>
              <button
                type="button"
                onClick={() => onChangeVariation(variation.variationId, variation.variationName)}
                className="text-[9px] text-purple-400 hover:text-purple-300 hover:underline"
              >
                ✎ Trocar
              </button>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-xs text-slate-500 italic py-3">
        Variação única (sem variações adicionais)
      </p>
    )}
  </div>
);
