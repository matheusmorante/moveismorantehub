import React, { useMemo, useState } from 'react';
import { PostProductImagesSpec, PostOfficialAssetsSpec } from '../../types/postSpecification';
import { ElementModel } from '../../types/postCreator';
import { copyImageUrlToClipboard } from '../../services/imageClipboardUtils';
import { collectAvailableProductPhotos } from '../../services/rendering/postProductPhotoCollector';
import { buildCopyablePostAssets } from './buildCopyablePostAssets';
import { OpenViewPhotoPickerModal } from './OpenViewPhotoPickerModal';

interface PromptCopyableImagesListProps {
  productImages: PostProductImagesSpec | null;
  officialAssets: PostOfficialAssetsSpec | null;
  product?: any | null;
  models?: ElementModel[];
  elementModels?: ElementModel[];
  className?: string;
  onChangeOpenView?: (url: string | null) => void;
}

export const PromptCopyableImagesList: React.FC<PromptCopyableImagesListProps> = ({
  productImages,
  officialAssets,
  product,
  models = [],
  elementModels = [],
  className = '',
  onChangeOpenView,
}) => {
  const [openViewPickerOpen, setOpenViewPickerOpen] = useState(false);

  const allAvailablePhotos = useMemo(() => collectAvailableProductPhotos(product), [product]);
  const items = useMemo(
    () =>
      productImages || officialAssets || product
        ? buildCopyablePostAssets({ productImages, officialAssets, product, models, elementModels })
        : [],
    [productImages, officialAssets, product, models, elementModels]
  );

  if (!productImages && !officialAssets && !product) return null;

  return (
    <div
      className={`rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3 shadow-md ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-base">📸</span>
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Assets para colar no ChatGPT/OpenAI
            </h4>
            <p className="text-[11px] text-slate-400">
              Clique em <strong>Copiar Imagem</strong> e cole com <strong>Ctrl+V</strong> no chat. O
              prompt já informa à IA o que cada foto colada é.
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded-full">
          {items.length} {items.length === 1 ? 'imagem pronta' : 'imagens prontas'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 hover:border-slate-700 transition group"
          >
            <div className="relative w-14 h-14 rounded-md border border-slate-700/80 bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center shadow-inner">
              <img
                src={item.url}
                alt={item.title}
                className={`w-full h-full ${item.aspectClass}`}
                loading="lazy"
                onError={(e) => {
                  if (item.fallbackUrl && e.currentTarget.src !== item.fallbackUrl) {
                    e.currentTarget.src = item.fallbackUrl;
                  }
                }}
              />
              <span className="absolute top-0.5 left-0.5 bg-black/80 text-white font-mono text-[9px] font-bold px-1 rounded">
                #{item.order}
              </span>
            </div>

            <div className="min-w-0 flex-1 text-left">
              <span
                className={`inline-block text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${item.badgeColor}`}
              >
                {item.badge}
              </span>
              <p className="text-xs font-bold text-slate-100 truncate mt-0.5" title={item.title}>
                {item.title}
              </p>
              <p className="text-[10px] text-slate-400 truncate leading-tight">{item.subtitle}</p>
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => void copyImageUrlToClipboard(item.url, item.label)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-95 border border-indigo-400/40 px-2 py-0.5 rounded shadow-sm transition"
                  title="Copiar imagem para colar no ChatGPT com Ctrl+V"
                >
                  <span>📋</span>
                  <span>Copiar Imagem</span>
                </button>

                {item.canChange && onChangeOpenView && (
                  <button
                    type="button"
                    onClick={() => setOpenViewPickerOpen(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-500/40 px-2 py-0.5 rounded shadow-sm transition"
                    title="Trocar por outra foto cadastrada do produto"
                  >
                    <span>✎</span>
                    <span>Trocar Foto</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {openViewPickerOpen && (
        <OpenViewPhotoPickerModal
          photos={allAvailablePhotos}
          onSelect={(url) => {
            onChangeOpenView?.(url);
            setOpenViewPickerOpen(false);
          }}
          onClose={() => setOpenViewPickerOpen(false)}
        />
      )}
    </div>
  );
};
