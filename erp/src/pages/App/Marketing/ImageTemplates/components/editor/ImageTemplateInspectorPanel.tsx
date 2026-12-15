import type React from 'react';
import {
  FORMAT_DIMENSIONS,
  type ImageFormat,
  type ImageLayout,
  type ImageTemplateDesign,
} from '../../../../../../../../shared-utils/catalogImageTemplate';
import type { TemplateSelection } from '../../../../../../../../shared-utils/catalogImageTemplateGroups';
import { TemplateGroupSettings, TemplateMultiSelectionSettings } from '../../TemplateGroupSettings';
import { TemplateLayerSettings } from '../../TemplateLayerSettings';
import { templateLayerPhotoUrls } from '../../rendering/templateImageMask';
import type { TemplatePictureLoader } from '../../rendering/templatePictureLoader';
import type { TemplateImageCrop } from '../../templateImageCrop';

interface ImageTemplateInspectorPanelProps {
  layout: ImageLayout;
  product: any;
  active: TemplateSelection | null;
  assetSources: Map<string, string>;
  uploading: boolean;
  busy: boolean;
  uploadError: string;
  selectionMode: any;
  getPicture: TemplatePictureLoader;
  onConfirmSelection: () => void;
  onCancelSelection: () => void;
  onCopyToFormat: (layerIds: string[]) => void;
  onReplaceLayer: (next: any) => void;
  onAttachFile: (
    file: File,
    options?: { fit?: 'contain' | 'cover'; crop?: TemplateImageCrop }
  ) => Promise<boolean | void> | boolean | void;
}

function extractLayoutPalette(layout: ImageLayout): string[] {
  return layout.layers.flatMap((entry) =>
    entry.type === 'background'
      ? [entry.color]
      : entry.type === 'sticker'
        ? [entry.fill, entry.color]
        : 'color' in entry
          ? [entry.color]
          : []
  );
}

/**
 * Painel lateral direito do editor de modelos de imagem: multi-seleção, agrupamento ou camada ativa.
 */
export function ImageTemplateInspectorPanel({
  layout,
  product,
  active,
  assetSources,
  uploading,
  busy,
  uploadError,
  selectionMode,
  getPicture,
  onConfirmSelection,
  onCancelSelection,
  onCopyToFormat,
  onReplaceLayer,
  onAttachFile,
}: ImageTemplateInspectorPanelProps) {
  if (selectionMode) {
    return (
      <TemplateMultiSelectionSettings
        mode={selectionMode}
        disabled={busy}
        groupName={layout.groups?.find((group) => group.id === selectionMode.groupId)?.name}
        onConfirm={onConfirmSelection}
        onCancel={onCancelSelection}
        onCopyToFormat={() => onCopyToFormat(selectionMode.layerIds)}
      />
    );
  }

  if (active?.type === 'group') {
    return (
      <TemplateGroupSettings
        group={active}
        layout={layout}
        product={product}
        disabled={busy}
        onChange={onReplaceLayer}
      />
    );
  }

  if (active) {
    return (
      <TemplateLayerSettings
        key={active.id}
        layer={active}
        product={product}
        assetPreview={active.type === 'image' && active.assetId ? assetSources.get(active.assetId) : undefined}
        maskPhotos={templateLayerPhotoUrls(active, product, assetSources) ?? undefined}
        getPicture={getPicture}
        palette={extractLayoutPalette(layout)}
        onChange={onReplaceLayer}
        onFile={onAttachFile}
        uploading={uploading}
        disabled={busy}
        uploadError={uploadError}
      />
    );
  }

  return (
    <section className="ct-layer-settings" aria-label="Camada selecionada">
      <p className="ct-muted">Clique em uma camada para editar suas propriedades.</p>
    </section>
  );
}

export { FORMAT_DIMENSIONS };
export type { ImageFormat, ImageTemplateDesign };
