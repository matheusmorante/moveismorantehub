import { useRef, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '@/context/AuthContext';
import {
  FORMAT_DIMENSIONS,
  imageTemplateFormSchema,
  type ImageFormat,
  type ImageTemplateFormValues,
} from '../../../../../../../shared-utils/catalogImageTemplate';
import { TemplateArtboard } from '../TemplateArtboard';
import { TemplateLayersSidebar } from './TemplateLayersSidebar';
import { TemplateCopyLayersDialog } from '../TemplateCopyLayersDialog';
import { TemplateProductPreview } from '../TemplateProductPreview';
import { mapPreviewProduct } from '../productPreviewService';
import type { ImageTemplateSummary, SavedImageTemplate, TemplateAsset } from '../imageTemplateService';
import { imageTemplateTestContext } from '../imageTemplateTestContext';
import { FIRST_TEMPLATE_FORMAT } from '../hooks/useImageTemplateHistory';
import { ImageTemplateInspectorPanel } from './editor/ImageTemplateInspectorPanel';
import {
  ImageTemplateEditorFooter,
  ImageTemplateEditorHeader,
} from './editor/ImageTemplateStudioChrome';
import {
  createTemplateFileDropHandlers,
  handleTemplateEditorKeyDown,
} from './editor/templateEditorKeyboardAndDrop';
import { useImageTemplatePersistence } from './editor/useImageTemplatePersistence';
import { useImageTemplateStudioWiring } from './editor/useImageTemplateStudioWiring';

interface EditorProps {
  initial: ImageTemplateFormValues;
  original: SavedImageTemplate | null;
  userId: string;
  onBack: () => void;
  onSaved: (isNew: boolean) => void;
}

/**
 * Orchestrates the image template studio: design history, multi-format tabs, layer inspector,
 * live preview product binding, file drag-and-drop imports, autosave, and PNG export.
 */
export default function ImageTemplateEditor({
  initial,
  original,
  userId,
  onBack,
  onSaved,
}: EditorProps) {
  const form = useForm<ImageTemplateFormValues>({
    defaultValues: initial,
    resolver: zodResolver(imageTemplateFormSchema) as unknown as Resolver<ImageTemplateFormValues>,
  });
  const { profile } = useAuth();
  const design = useWatch({ control: form.control, name: 'design' });
  const { isDirty, isSubmitting } = form.formState;

  const [record, setRecord] = useState<ImageTemplateSummary | null>(original);
  const [id] = useState(() => original?.id ?? crypto.randomUUID());
  const [format, setFormat] = useState<ImageFormat>(FIRST_TEMPLATE_FORMAT);
  const [activeId, setActiveId] = useState(
    initial.design.formats[FIRST_TEMPLATE_FORMAT].layers[0].id
  );
  const [fileDragOver, setFileDragOver] = useState(false);
  const [pendingAssets, setPendingAssets] = useState<Map<string, TemplateAsset>>(() => new Map());
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busyRef = useRef(false);
  const artboardRef = useRef<HTMLDivElement>(null);

  const {
    getPicture,
    currentFormat,
    layout,
    preloadPreviewProductImages,
    preview,
    product,
    active,
    history,
    layerActions,
    assets,
    fileLayers,
    exporter,
  } = useImageTemplateStudioWiring({
    userId,
    form,
    design,
    format,
    activeId,
    record,
    pendingAssets,
    busyRef,
    setFormat,
    setActiveId,
    setPendingAssets,
    setError,
    setMessage,
  });

  const busy = fileLayers.uploading || exporter.exporting || isSubmitting;
  busyRef.current = busy;

  const { submit, leave } = useImageTemplatePersistence({
    id,
    original,
    record,
    setRecord,
    form,
    design,
    isDirty,
    isSubmitting,
    busy,
    uploading: fileLayers.uploading,
    exporting: exporter.exporting,
    pendingAssets,
    confirmedAssetsRef: fileLayers.confirmedAssets,
    setFormat,
    setActiveId,
    setError,
    setMessage,
    onBack,
    onSaved,
  });

  const dimensions = FORMAT_DIMENSIONS[currentFormat];
  const testContext = imageTemplateTestContext();
  const canMarkTest = Boolean(
    import.meta.env.DEV &&
      testContext?.ownerId === userId &&
      (profile?.role === 'administrator' || profile?.roles?.includes('administrator'))
  );

  const dropHandlers = createTemplateFileDropHandlers({
    setFileDragOver,
    onDropImageFile: (file) => void fileLayers.addImageLayerFromFile(file),
  });

  return (
    <form
      className="ct-editor ct-surface"
      data-file-drag-over={fileDragOver || undefined}
      noValidate
      onSubmit={submit}
      {...dropHandlers}
      onKeyDown={(event) =>
        handleTemplateEditorKeyDown({
          event,
          busy,
          selectionMode: layerActions.selectionMode,
          active,
          canRemoveActive: layerActions.canRemove,
          onMoveHistory: history.moveHistory,
          onRemoveGrouping: layerActions.removeGrouping,
          onRemoveLayer: layerActions.removeLayer,
        })
      }
    >
      <ImageTemplateEditorHeader
        title={initial.name}
        design={design}
        record={record}
        busy={busy}
        canMarkTest={canMarkTest}
        testContext={testContext}
        onLeave={() => void leave()}
        onCommitDesign={history.commit}
      />

      <div className="ct-workspace">
        <TemplateLayersSidebar
          design={design}
          currentFormat={currentFormat}
          layout={layout}
          activeId={activeId}
          busy={busy}
          sources={assets.sources}
          selectionMode={layerActions.selectionMode}
          artboardRef={artboardRef}
          setActiveId={setActiveId}
          setUploadError={fileLayers.setUploadError}
          chooseFormat={history.chooseFormat}
          removeCurrentFormat={history.removeCurrentFormat}
          changeLayout={history.changeLayout}
          setSelectionMode={layerActions.setSelectionMode}
          toggleLayerSelection={layerActions.toggleLayerSelection}
          removeGrouping={layerActions.removeGrouping}
          duplicateGrouping={layerActions.duplicateGrouping}
          renameLayer={layerActions.renameLayer}
          removeLayer={layerActions.removeLayer}
          duplicateLayer={layerActions.duplicateLayer}
          openCopyLayersDialog={layerActions.openCopyLayersDialog}
          canRemove={layerActions.canRemove}
          reorder={layerActions.reorder}
          addLayer={layerActions.addLayer}
        />

        <ImageTemplateInspectorPanel
          layout={layout}
          product={product}
          active={active}
          assetSources={assets.sources}
          uploading={fileLayers.uploading}
          busy={busy}
          uploadError={fileLayers.uploadError}
          selectionMode={layerActions.selectionMode}
          getPicture={getPicture}
          onConfirmSelection={layerActions.confirmSelection}
          onCancelSelection={() => layerActions.setSelectionMode(null)}
          onCopyToFormat={(layerIds) => layerActions.openCopyLayersDialog(layerIds)}
          onReplaceLayer={layerActions.replaceLayer}
          onAttachFile={fileLayers.attachFile}
        />

        <section className="ct-preview-area" aria-label="Modelo">
          <div className="ct-preview-title">
            <div>
              <h2>Modelo</h2>
              <small>
                {currentFormat} · {dimensions.width} × {dimensions.height} px
              </small>
            </div>
            <div className="ct-arrows">
              <button
                type="button"
                className="ct-button ct-icon-button"
                aria-label="Desfazer"
                title="Desfazer"
                disabled={busy || !history.past.current.length}
                onClick={() => history.moveHistory('undo')}
              >
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ct-button ct-icon-button"
                aria-label="Refazer"
                title="Refazer"
                disabled={busy || !history.future.current.length}
                onClick={() => history.moveHistory('redo')}
              >
                <i className="bi bi-arrow-clockwise" aria-hidden="true" />
              </button>
            </div>
          </div>
          <TemplateArtboard
            format={currentFormat}
            layout={layout}
            product={product}
            assets={assets}
            productLoading={
              !product && (preview.initialProducts?.isFetching || preview.detail?.isFetching)
            }
            artboardRef={artboardRef}
            activeId={layerActions.selectionMode ? '' : (active?.id ?? '')}
            selectedIds={layerActions.selectionMode?.layerIds}
            onSelect={setActiveId}
            onChange={layerActions.replaceLayer}
            disabled={busy || !!layerActions.selectionMode}
            getPicture={getPicture}
          />
          <TemplateProductPreview
            preview={preview}
            disabled={busy}
            onProductIntent={(selectedId) => {
              const source = preview.rows.find((row) => row.id === selectedId)?.previewSource;
              if (source) preloadPreviewProductImages(mapPreviewProduct(source));
            }}
          />
        </section>
      </div>

      <ImageTemplateEditorFooter
        error={error}
        message={message}
        busy={busy}
        exportDisabled={busy || !product || preview.detail?.isError || assets.loading}
        exporting={exporter.exporting}
        isSubmitting={isSubmitting}
        onLeave={() => void leave()}
        onDownload={() => void exporter.download()}
      />

      {layerActions.copyLayersRequest && (
        <TemplateCopyLayersDialog
          sourceFormat={layerActions.copyLayersRequest.sourceFormat}
          disabled={busy}
          onClose={() => layerActions.setCopyLayersRequest(null)}
          onConfirm={layerActions.copySelectedLayersToFormats}
        />
      )}
    </form>
  );
}
