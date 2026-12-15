import React, { useMemo, useState } from 'react';
import { PostProductImagesSpec, PostOfficialAssetsSpec } from '../../types/postSpecification';
import { ElementModel } from '../../types/postCreator';
import { collectAvailableProductPhotos } from '../../services/rendering/postProductPhotoCollector';
import { PromptCopyableAssetCard } from './cards/PromptCopyableAssetCard';
import { ProductPhotoPickerModal } from './modals/ProductPhotoPickerModal';
import { buildCopyablePostAssets } from './utils/buildCopyablePostAssets';

interface PromptCopyableImagesListProps {
  productImages: PostProductImagesSpec | null;
  officialAssets: PostOfficialAssetsSpec | null;
  product?: any | null;
  models?: ElementModel[];
  elementModels?: ElementModel[];
  className?: string;
  onChangeOpenView?: (url: string | null) => void;
}

/**
 * Displays all product photos and official marketing assets ready to copy into AI post chats.
 */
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
          <PromptCopyableAssetCard
            key={item.id}
            item={item}
            onChangeOpenView={
              item.canChange && onChangeOpenView ? () => setOpenViewPickerOpen(true) : undefined
            }
          />
        ))}
      </div>

      {openViewPickerOpen && (
        <ProductPhotoPickerModal
          title="Trocar Imagem Secundária"
          description="Selecione uma das fotos oficiais do produto para usar como imagem secundária (aberto, ângulo alternativo ou detalhe):"
          photos={allAvailablePhotos}
          emptyMessage="Nenhuma outra foto encontrada no produto."
          accentTone="amber"
          onSelect={(url) => {
            onChangeOpenView?.(url);
            setOpenViewPickerOpen(false);
          }}
          onRemove={() => {
            onChangeOpenView?.(null);
            setOpenViewPickerOpen(false);
          }}
          removeLabel="Remover imagem secundária"
          onClose={() => setOpenViewPickerOpen(false)}
        />
      )}
    </div>
  );
};
