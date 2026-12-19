import React from 'react';
import type { PostModelAsset } from '../../types/postTemplate';

interface ModelFormAssetsFieldProps {
  assets: PostModelAsset[];
  onRemoveAsset: (id: string) => void;
  onAddFiles: (files: FileList | null) => void;
}

export const ModelFormAssetsField: React.FC<ModelFormAssetsFieldProps> = ({
  assets,
  onRemoveAsset,
  onAddFiles,
}) => (
  <div>
    <label className="block text-xs font-semibold text-slate-300 mb-1">
      Arquivos e Referências do Modelo ({assets.length})
    </label>
    <div className="grid grid-cols-2 gap-2 mb-2">
      {assets.map((asset) => (
        <article
          key={asset.id}
          className="overflow-hidden rounded border border-slate-700 bg-slate-950 text-[11px] text-slate-300"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-2 py-1.5">
            <span className="truncate font-medium" title={asset.name}>
              {asset.name}
            </span>
            <button
              type="button"
              onClick={() => onRemoveAsset(asset.id)}
              className="text-slate-400 hover:text-rose-300"
            >
              ×
            </button>
          </div>
          {asset.mimeType === 'application/pdf' || /\.pdf$/i.test(asset.name) ? (
            <div className="flex h-20 items-center justify-center gap-2 text-rose-300">
              <i className="bi bi-file-earmark-pdf text-2xl" />
              <b>PDF</b>
            </div>
          ) : (
            <img
              src={asset.fileUrl}
              alt={asset.name}
              className="h-20 w-full object-contain p-1"
            />
          )}
        </article>
      ))}
    </div>
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 transition-colors">
      <span>+ Adicionar referências</span>
      <input
        type="file"
        multiple
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => onAddFiles(e.target.files)}
      />
    </label>
  </div>
);
