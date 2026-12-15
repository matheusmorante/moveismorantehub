import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import { squareImageCropFormSchema } from '../../../../../../../../../shared-utils/fileFormSchemas';
import {
  createCenteredSquareSelection,
  moveSquareSelection,
  resizeSquareSelection,
  type CropCorner,
  type SquareSelection,
} from '../squareCropSelection';
import { renderCroppedSquareFile } from './squareImageCropCanvas';
import { useSquareImageLoader } from './useSquareImageLoader';

type Drag =
  | { mode: 'move'; x: number; y: number; selection: SquareSelection }
  | { mode: 'resize'; x: number; corner: CropCorner; selection: SquareSelection };

interface UseSquareImageCropperParams {
  imageUrl: string;
  onCancel: () => void;
  onConfirm: (file: File) => void | boolean | Promise<void | boolean>;
  onProcessingChange?: (pending: boolean) => boolean | void;
}

/** Coordena carga protegida da imagem, seleção 1:1, validação Zod e geração do arquivo recortado. */
export function useSquareImageCropper({
  imageUrl,
  onCancel,
  onConfirm,
  onProcessingChange,
}: UseSquareImageCropperParams) {
  const [selection, setSelection] = useState<SquareSelection | null>(null);
  const { imageSrc, loading, loadError } = useSquareImageLoader(imageUrl);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [paddingPercent, setPaddingPercent] = useState<number>(0);

  const active = useRef(true);
  const applying = useRef(false);
  const uncertain = useRef(false);
  const preparedFile = useRef<{ signature: string; file: File } | null>(null);
  const source = useRef({ imageUrl });
  if (source.current.imageUrl !== imageUrl) source.current = { imageUrl };

  const cropForm = useZodForm(squareImageCropFormSchema, {
    image: imageUrl,
    paddingPercent,
    displayWidth: 0,
    displayHeight: 0,
    sourceWidth: 0,
    sourceHeight: 0,
    selection: { x: 0, y: 0, size: 0 },
  });

  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const close = () => {
    if (!applying.current) onCancel();
  };

  useEffect(() => {
    setSelection(null);
  }, [imageUrl]);

  const initializeSelection = () => {
    const container = containerRef.current;
    if (!container || applying.current) return;
    setSelection(createCenteredSquareSelection(container.clientWidth, container.clientHeight));
  };

  useEffect(() => {
    if (!loading && !loadError && imageSrc) {
      const timer = setTimeout(() => initializeSelection(), 50);
      return () => clearTimeout(timer);
    }
  }, [loading, loadError, imageSrc, paddingPercent]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!applying.current) onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onCancel, isApplying]);

  const move = (event: React.PointerEvent<HTMLElement>) => {
    const container = containerRef.current;
    const drag = dragRef.current;
    if (!container || !drag || !selection || applying.current) return;
    if (drag.mode === 'resize') {
      setSelection(
        resizeSquareSelection(
          event.clientX,
          drag.x,
          drag.corner,
          drag.selection,
          container.clientWidth,
          container.clientHeight
        )
      );
      return;
    }
    setSelection(
      moveSquareSelection(
        event.clientX,
        event.clientY,
        drag.x,
        drag.y,
        drag.selection,
        container.clientWidth,
        container.clientHeight
      )
    );
  };

  const finish = async () => {
    const image = imageRef.current;
    const container = containerRef.current;
    if (!image || !container || !selection || applying.current || uncertain.current) return;
    if (onProcessingChange?.(true) === false) {
      setErrorMessage('Aguarde a operação do formulário.');
      return;
    }
    applying.current = true;
    setIsApplying(true);
    setErrorMessage('');
    const scope = source.current;
    const current = () => active.current && source.current === scope;
    let calling = false;
    try {
      return await cropForm.validateAndRun(
        {
          image: imageSrc,
          paddingPercent,
          selection,
          displayWidth: container.clientWidth,
          displayHeight: container.clientHeight,
          sourceWidth: image.naturalWidth || image.clientWidth,
          sourceHeight: image.naturalHeight || image.clientHeight,
        },
        async (values) => {
          try {
            const signature = JSON.stringify(values);
            let compressed = preparedFile.current?.signature === signature ? preparedFile.current.file : null;
            if (!compressed) {
              compressed = await renderCroppedSquareFile({
                image,
                paddingPercent: values.paddingPercent,
                selection: values.selection,
                displayWidth: values.displayWidth,
                displayHeight: values.displayHeight,
                sourceWidth: values.sourceWidth,
                sourceHeight: values.sourceHeight,
                isCurrent: current,
              });
              if (!compressed) return false;
              preparedFile.current = { signature, file: compressed };
            }
            if (!current()) return false;
            calling = true;
            const result = await withTimeout(
              Promise.resolve(onConfirm(compressed)).then((value) => value !== false),
              95_000,
              null,
              'Confirmar recorte no formulário'
            );
            if (!current()) return false;
            if (result === null) {
              throw Object.assign(new Error('A aplicação do recorte não foi confirmada. Confira antes de repetir.'), {
                uncertain: true,
              });
            }
            if (!result) {
              throw Object.assign(new Error('O recorte não foi aplicado. Confira o formulário.'), {
                knownFailure: true,
              });
            }
            return true;
          } catch (error) {
            if (current()) {
              if (calling && (!error || typeof error !== 'object' || !('knownFailure' in error) || !error.knownFailure)) {
                uncertain.current = true;
              }
              const message = error instanceof Error ? error.message : 'Não foi possível aplicar o recorte.';
              setErrorMessage(message);
              toast.error(message);
            }
          }
        },
        (errors) => {
          const message = Object.values(flattenFormErrors(errors))[0];
          setErrorMessage(message);
          toast.error(message);
        }
      );
    } finally {
      applying.current = false;
      if (active.current) setIsApplying(false);
      onProcessingChange?.(false);
    }
  };

  const startResize = (event: React.PointerEvent<HTMLSpanElement>, corner: CropCorner) => {
    if (!selection || applying.current) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { mode: 'resize', x: event.clientX, corner, selection };
  };

  const resetToFull = () => {
    const container = containerRef.current;
    if (!container || applying.current) return;
    setSelection(createCenteredSquareSelection(container.clientWidth, container.clientHeight));
  };

  return {
    selection,
    imageSrc,
    loading,
    loadError,
    isApplying,
    errorMessage,
    paddingPercent,
    setPaddingPercent,
    imageRef,
    containerRef,
    dragRef,
    close,
    initializeSelection,
    move,
    finish,
    startResize,
    resetToFull,
  };
}
