import { useCallback, useMemo, useRef, type MutableRefObject } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import {
  type ImageFormat,
  type ImageTemplateDesign,
  type ImageTemplateFormValues,
  type TemplatePreviewProduct,
} from '../../../../../../../../shared-utils/catalogImageTemplate';
import { findTemplateSelection } from '../../../../../../../../shared-utils/catalogImageTemplateGroups';
import { FIRST_TEMPLATE_FORMAT, useImageTemplateHistory } from '../../hooks/useImageTemplateHistory';
import { useImageTemplateLayerActions } from '../../hooks/useImageTemplateLayerActions';
import { useImageTemplateFileLayers } from '../../hooks/useImageTemplateFileLayers';
import { useImageTemplateExport } from '../../hooks/useImageTemplateExport';
import type { ImageTemplateSummary, TemplateAsset } from '../../imageTemplateService';
import { createTemplatePictureLoader } from '../../renderImageTemplate';
import { preloadTemplateProductImages } from '../../services/preloadTemplateProductImages';
import { useTemplateProductPreview } from '../../TemplateProductPreview';
import { useTemplateAssets } from '../../useTemplateAssets';

interface UseImageTemplateStudioWiringParams {
  userId: string;
  form: UseFormReturn<ImageTemplateFormValues>;
  design: ImageTemplateDesign;
  format: ImageFormat;
  activeId: string;
  record: ImageTemplateSummary | null;
  pendingAssets: Map<string, TemplateAsset>;
  busyRef: MutableRefObject<boolean>;
  setFormat: React.Dispatch<React.SetStateAction<ImageFormat>>;
  setActiveId: React.Dispatch<React.SetStateAction<string>>;
  setPendingAssets: React.Dispatch<React.SetStateAction<Map<string, TemplateAsset>>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
}

/**
 * Conecta histórico, ações de camada, resolução de assets, upload drag/file e exportação PNG do studio.
 */
export function useImageTemplateStudioWiring({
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
}: UseImageTemplateStudioWiringParams) {
  const getPicture = useMemo(() => createTemplatePictureLoader(), []);

  const currentFormat = design.formats[format] ? format : FIRST_TEMPLATE_FORMAT;
  const layout = design.formats[currentFormat]!;
  const productImageCount = Math.max(
    1,
    ...layout.layers.flatMap((layer) => (layer.type === 'product' ? [layer.imageIndex + 1] : []))
  );

  const preloadPreviewProductImages = useCallback(
    (candidate: TemplatePreviewProduct) => {
      preloadTemplateProductImages(layout, candidate, getPicture);
    },
    [getPicture, layout]
  );

  const preview = useTemplateProductPreview(userId, productImageCount, preloadPreviewProductImages);
  const product = preview.product;
  const active = findTemplateSelection(layout, activeId) ?? null;

  const getDesign = useCallback(() => form.getValues('design'), [form]);
  const setDesign = useCallback(
    (next: ImageTemplateDesign) => {
      form.setValue('design', next, { shouldDirty: true });
    },
    [form]
  );

  const selectionSetterRef = useRef<Parameters<typeof useImageTemplateHistory>[0]['setSelectionMode']>(
    () => {}
  );
  const history = useImageTemplateHistory({
    getDesign,
    setDesign,
    design,
    format,
    activeId,
    testArtifact: record?.test_artifact,
    setFormat,
    setActiveId,
    setSelectionMode: (next) => selectionSetterRef.current(next),
    clearFeedback: () => {
      setError('');
      setMessage('');
    },
  });

  const uploadErrorSetterRef = useRef<(msg: string) => void>(() => {});
  const isBusy = () => busyRef.current;

  const layerActions = useImageTemplateLayerActions({
    getDesign,
    currentFormat,
    layout,
    activeId,
    isBusy,
    setActiveId,
    setUploadError: (value) =>
      uploadErrorSetterRef.current(typeof value === 'function' ? value('') : value),
    setError,
    setMessage,
    changeLayout: history.changeLayout,
    commit: history.commit,
  });
  selectionSetterRef.current = layerActions.setSelectionMode;

  const assets = useTemplateAssets(layout, product, pendingAssets);

  const fileLayers = useImageTemplateFileLayers({
    getDesign,
    setDesign,
    currentFormat,
    layout,
    active,
    isBusy,
    testArtifact: record?.test_artifact,
    assetSources: assets.sources,
    getPicture,
    past: history.past,
    future: history.future,
    setPendingAssets,
    replaceLayer: layerActions.replaceLayer,
    changeLayout: history.changeLayout,
    setActiveId,
    setError,
    setMessage,
  });
  uploadErrorSetterRef.current = fileLayers.setUploadError;

  const exporter = useImageTemplateExport({
    getFormValues: () => form.getValues(),
    currentFormat,
    productId: preview.productId,
    detailRefetch: preview.detail.refetch,
    resolveFresh: preview.resolveFresh,
    assetSources: assets.sources,
    getPicture,
    isBusy,
    setError,
    setMessage,
  });

  return {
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
  };
}
