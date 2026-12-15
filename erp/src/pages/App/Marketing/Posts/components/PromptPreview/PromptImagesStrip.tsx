import React, { useMemo, useState } from 'react';
import { PostProductImagesSpec, PostProductImagesValidation } from '../../types/postSpecification';
import { collectAvailableProductPhotos } from '../../services/rendering/postProductPhotoCollector';
import { PromptImageRoleCard } from './cards/PromptImageRoleCard';
import { PromptVariationPhotosGrid } from './cards/PromptVariationPhotosGrid';
import { ProductPhotoPickerModal } from './modals/ProductPhotoPickerModal';

interface PromptImagesStripProps {
  product?: any | null;
  productImages?: PostProductImagesSpec | null;
  validation?: PostProductImagesValidation | null;
  opportunityName?: string | null;
  opportunityBadgeUrl?: string | null;
  onChangePrimary?: (url: string) => void;
  onChangeOpenView?: (url: string | null) => void;
  onChangeVariation?: (variationId: string, url: string) => void;
  onResetOverrides?: () => void;
  hasManualOverrides?: boolean;
}

type PickerTarget =
  | { type: 'PRIMARY'; title: 'Trocar Imagem Principal (PRIMARY)' }
  | { type: 'OPEN_VIEW'; title: 'Trocar Imagem Secundária' }
  | { type: 'VARIATION'; variationId: string; variationName: string; title: string };

/**
 * Renders the selectable primary, secondary, and variation photos used in AI post prompts.
 */
export const PromptImagesStrip: React.FC<PromptImagesStripProps> = ({
  product,
  productImages,
  validation,
  opportunityName,
  opportunityBadgeUrl,
  onChangePrimary,
  onChangeOpenView,
  onChangeVariation,
  onResetOverrides,
  hasManualOverrides,
}) => {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const allAvailablePhotos = useMemo(() => collectAvailableProductPhotos(product), [product]);

  if (!productImages) return null;

  const variations = productImages.variations || [];
  const primaryTitle =
    productImages.primary?.variationName ||
    productImages.primaryVariation?.name ||
    'Variação Padrão';

  const handleSelectPhoto = (url: string) => {
    if (!pickerTarget) return;
    if (pickerTarget.type === 'PRIMARY') {
      onChangePrimary?.(url);
    } else if (pickerTarget.type === 'OPEN_VIEW') {
      onChangeOpenView?.(url);
    } else {
      onChangeVariation?.(pickerTarget.variationId, url);
    }
    setPickerTarget(null);
  };

  const handleRemoveOpenView = () => {
    onChangeOpenView?.(null);
    setPickerTarget(null);
  };

  return (
    <div className="rounded-xl border border-slate-750 bg-slate-900/95 p-3.5 space-y-3 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
          <span className="text-indigo-400 text-sm">📸</span>
          <span>Imagens do produto para IA</span>
          {hasManualOverrides && (
            <span className="text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded">
              Seleção manual ativa
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {opportunityName ? (
            <div className="flex items-center gap-1.5 bg-purple-950/60 border border-purple-800/60 px-2 py-0.5 rounded-md text-[10px] font-semibold text-purple-200">
              {opportunityBadgeUrl && (
                <img
                  src={opportunityBadgeUrl}
                  alt=""
                  className="w-3.5 h-3.5 rounded-full object-contain"
                />
              )}
              <span>Oportunidade: {opportunityName}</span>
            </div>
          ) : (
            <div className="bg-slate-800/70 border border-slate-700/60 px-2 py-0.5 rounded-md text-[10px] text-slate-400">
              Oportunidade: <span className="font-semibold text-slate-300">Nenhuma</span>
            </div>
          )}

          {hasManualOverrides && onResetOverrides && (
            <button
              type="button"
              onClick={onResetOverrides}
              className="text-[10px] text-slate-400 hover:text-white underline transition ml-1"
              title="Restaurar seleção automática de fotos"
            >
              Restaurar padrão
            </button>
          )}
        </div>
      </div>

      {validation && !validation.valid && (
        <div className="rounded-lg bg-amber-950/70 border border-amber-800/80 p-2 text-[11px] text-amber-200 flex items-start gap-2">
          <span className="text-base leading-none">⚠️</span>
          <div>
            <p className="font-semibold">Foto principal não encontrada</p>
            <p className="text-[10px] text-amber-300/80">
              O produto selecionado não possui foto de capa. Clique em [ Trocar ] para selecionar
              uma imagem da galeria.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <PromptImageRoleCard
          badgeLabel="IMAGEM PRINCIPAL"
          tone="indigo"
          imageUrl={productImages.primary?.url}
          imageAlt="Foto Principal"
          clipboardLabel="Foto Principal"
          title={primaryTitle}
          subtitle="Foto prioritária do produto real"
          emptyPlaceholder="✕"
          emptyTone="danger"
          onChangeClick={() =>
            setPickerTarget({ type: 'PRIMARY', title: 'Trocar Imagem Principal (PRIMARY)' })
          }
        />

        <PromptImageRoleCard
          badgeLabel="IMAGEM SECUNDÁRIA"
          tone="amber"
          imageUrl={productImages.openView?.url}
          imageAlt="Imagem Secundária"
          clipboardLabel="Imagem Secundária"
          title={productImages.openView?.url ? 'Imagem Secundária' : 'Sem foto secundária'}
          subtitle={
            productImages.openView?.url
              ? 'Card secundário no post (ex: aberto ou ângulo)'
              : 'Opcional (clique em Trocar)'
          }
          emptyPlaceholder="—"
          onChangeClick={() =>
            setPickerTarget({ type: 'OPEN_VIEW', title: 'Trocar Imagem Secundária' })
          }
        />

        <PromptVariationPhotosGrid
          variations={variations}
          onChangeVariation={(variationId, variationName) =>
            setPickerTarget({
              type: 'VARIATION',
              variationId,
              variationName,
              title: `Trocar Foto da Variação: ${variationName}`,
            })
          }
        />
      </div>

      {pickerTarget && (
        <ProductPhotoPickerModal
          title={pickerTarget.title}
          description="Selecione uma das fotos oficiais do produto para usar neste papel visual:"
          photos={allAvailablePhotos}
          onSelect={handleSelectPhoto}
          onRemove={pickerTarget.type === 'OPEN_VIEW' ? handleRemoveOpenView : undefined}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
};
