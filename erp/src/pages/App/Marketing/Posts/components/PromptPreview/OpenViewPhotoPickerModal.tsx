import React from 'react';

interface OpenViewPhotoPickerModalProps {
  photos: readonly string[];
  onSelect: (url: string | null) => void;
  onClose: () => void;
}

/**
 * Modal for picking or removing the secondary (open view) product photo in post prompt assets.
 */
export const OpenViewPhotoPickerModal: React.FC<OpenViewPhotoPickerModalProps> = ({
  photos,
  onSelect,
  onClose,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
    <div className="max-w-md w-full rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <h4 className="text-xs font-bold text-white uppercase tracking-wider">
          Trocar Imagem Secundária
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white text-sm"
          aria-label="Fechar seleção de imagem secundária"
        >
          ✕
        </button>
      </div>

      <p className="text-xs text-slate-300">
        Selecione uma das fotos oficiais do produto para usar como imagem secundária (aberto, ângulo
        alternativo ou detalhe):
      </p>

      <div className="grid grid-cols-3 gap-2.5 max-h-60 overflow-y-auto p-1 scrollbar-thin scrollbar-thumb-slate-700">
        {photos.map((url) => (
          <button
            key={url}
            type="button"
            onClick={() => onSelect(url)}
            className="group relative aspect-square rounded-lg border border-slate-700 hover:border-amber-500 overflow-hidden bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <img
              src={url}
              alt=""
              className="w-full h-full object-cover group-hover:scale-105 transition"
            />
            <span className="absolute bottom-1 right-1 text-[8px] bg-black/70 text-white px-1 py-0.5 rounded opacity-0 group-hover:opacity-100 transition">
              Escolher
            </span>
          </button>
        ))}
        {photos.length === 0 && (
          <p className="col-span-3 text-xs text-slate-500 text-center py-4">
            Nenhuma outra foto encontrada no produto.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-800 pt-3">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="text-xs text-red-400 hover:underline"
        >
          Remover imagem secundária
        </button>

        <button
          type="button"
          onClick={onClose}
          className="rounded bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
        >
          Fechar
        </button>
      </div>
    </div>
  </div>
);
