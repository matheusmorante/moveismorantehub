import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder } from 'react-native';
import {
  createCenteredMobileSquareSelection,
  getPaddedImageRect,
  moveMobileSquareSelection,
  resizeMobileSquareSelection,
  type MobileCropRect,
  type MobileSquareSelection,
} from '../../../domain/mobileProductImageCrop';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  prepareProductCropImageSource,
  type PreparedProductCropImageSource,
} from '../../domain/productCropImageSource';
import { readCropImageDimensions } from './productSquareCropExecution';

/**
 * Manages crop image loading, square selection geometry, padding, and PanResponder gestures.
 */
export function useProductSquareCropController(
  visible: boolean,
  imageUrl: string,
  applying: boolean
) {
  const [sourceUri, setSourceUri] = useState('');
  const [sourceDimensions, setSourceDimensions] = useState({ width: 0, height: 0 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [selection, setSelection] = useState<MobileSquareSelection | null>(null);
  const [paddingPercent, setPaddingPercent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [rendererReady, setRendererReady] = useState(false);
  const [loadError, setLoadError] = useState('');

  const selectionRef = useRef<MobileSquareSelection | null>(null);
  const dragOriginRef = useRef<MobileSquareSelection | null>(null);
  const sourceCleanupRef = useRef<PreparedProductCropImageSource['cleanup']>(undefined);

  const stageRect = useMemo<MobileCropRect>(
    () => ({ x: 0, y: 0, width: frame.width, height: frame.height }),
    [frame.width, frame.height]
  );
  const imageRect = useMemo<MobileCropRect>(
    () =>
      getPaddedImageRect(
        frame.width,
        frame.height,
        sourceDimensions.width,
        sourceDimensions.height,
        paddingPercent
      ),
    [frame.width, frame.height, sourceDimensions.width, sourceDimensions.height, paddingPercent]
  );

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const loadController = new AbortController();
    setLoading(true);
    setLoadError('');
    setSourceUri('');
    setSourceDimensions({ width: 0, height: 0 });
    setSelection(null);
    setPaddingPercent(0);
    setRendererReady(false);
    selectionRef.current = null;
    setFrame({ width: 0, height: 0 });

    void (async () => {
      try {
        const prepared = await prepareProductCropImageSource(imageUrl, loadController.signal);
        if (!active) {
          await prepared.cleanup?.();
          return;
        }
        sourceCleanupRef.current = prepared.cleanup;
        setSourceUri(prepared.uri);
        const dimensions = await withTimeout(
          readCropImageDimensions(prepared.uri),
          12_000,
          null,
          'Ler dimensões da foto'
        );
        if (!dimensions?.width || !dimensions.height) {
          throw new Error('Não foi possível ler as dimensões desta foto.');
        }
        if (active) setSourceDimensions(dimensions);
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Não foi possível abrir a foto.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      loadController.abort();
      const cleanup = sourceCleanupRef.current;
      sourceCleanupRef.current = undefined;
      void Promise.resolve(cleanup?.()).catch(() => undefined);
    };
  }, [imageUrl, visible]);

  useEffect(() => {
    if (!stageRect.width || !stageRect.height) return;
    const centered = createCenteredMobileSquareSelection(stageRect);
    selectionRef.current = centered;
    setSelection(centered);
  }, [stageRect.width, stageRect.height, paddingPercent]);

  useEffect(() => {
    if (!visible || loading || !sourceUri || !sourceDimensions.width || rendererReady || loadError) {
      return;
    }
    const timeout = setTimeout(() => {
      setLoadError('Não foi possível renderizar a foto para o recorte. Tente abrir a imagem novamente.');
    }, 12_000);
    return () => clearTimeout(timeout);
  }, [visible, loading, sourceUri, sourceDimensions.width, rendererReady, loadError]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => Boolean(selectionRef.current),
        onMoveShouldSetPanResponder: (_, gesture) =>
          Boolean(selectionRef.current && (Math.abs(gesture.dx) > 2 || Math.abs(gesture.dy) > 2)),
        onPanResponderGrant: () => {
          dragOriginRef.current = selectionRef.current;
        },
        onPanResponderMove: (_, gesture) => {
          const origin = dragOriginRef.current;
          if (!origin || applying) return;
          const next = moveMobileSquareSelection(origin, gesture.dx, gesture.dy, stageRect);
          selectionRef.current = next;
          setSelection(next);
        },
        onPanResponderRelease: () => {
          dragOriginRef.current = null;
        },
        onPanResponderTerminate: () => {
          dragOriginRef.current = null;
        },
      }),
    [applying, stageRect.x, stageRect.y, stageRect.width, stageRect.height]
  );

  const changeSelectionSize = (delta: number) => {
    const current = selectionRef.current;
    if (!current || applying) return;
    const next = resizeMobileSquareSelection(current, delta, stageRect);
    selectionRef.current = next;
    setSelection(next);
  };

  const changePaddingPercent = (delta: number) => {
    setPaddingPercent((current) => Math.max(0, Math.min(35, current + delta)));
  };

  const resetSelection = () => {
    if (!stageRect.width || !stageRect.height || applying) return;
    const centered = createCenteredMobileSquareSelection(stageRect);
    selectionRef.current = centered;
    setSelection(centered);
  };

  return {
    sourceUri,
    sourceDimensions,
    frame,
    setFrame,
    imageRect,
    selection,
    paddingPercent,
    loading,
    rendererReady,
    setRendererReady,
    loadError,
    panResponder,
    changeSelectionSize,
    changePaddingPercent,
    resetSelection,
  };
}
