import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import { compressImageToFile } from '@/pages/utils/images/imageUtils';
import type { SquareSelection } from '../squareCropSelection';

interface RenderCroppedSquareFileParams {
  image: HTMLImageElement;
  paddingPercent: number;
  selection: SquareSelection;
  displayWidth: number;
  displayHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  isCurrent: () => boolean;
}

/** Desenha a moldura 1080x1080, recorta a seleção proporcional e comprime para WebP. */
export async function renderCroppedSquareFile({
  image,
  paddingPercent,
  selection,
  displayWidth,
  displayHeight,
  sourceWidth,
  sourceHeight,
  isCurrent,
}: RenderCroppedSquareFileParams): Promise<File | null> {
  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = 1080;
  stageCanvas.height = 1080;
  const stageCtx = stageCanvas.getContext('2d');
  if (!stageCtx) throw new Error('Não foi possível obter contexto 2D');

  stageCtx.fillStyle = '#FFFFFF';
  stageCtx.fillRect(0, 0, 1080, 1080);

  const innerAvailable = 1080 * (1 - (paddingPercent * 2) / 100);
  const scale = Math.min(innerAvailable / sourceWidth, innerAvailable / sourceHeight);
  const drawW = sourceWidth * scale;
  const drawH = sourceHeight * scale;
  stageCtx.drawImage(image, (1080 - drawW) / 2, (1080 - drawH) / 2, drawW, drawH);

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = 1080;
  finalCanvas.height = 1080;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) throw new Error('Não foi possível obter contexto final 2D');

  finalCtx.fillStyle = '#FFFFFF';
  finalCtx.fillRect(0, 0, 1080, 1080);

  const scaleSelectionX = 1080 / displayWidth;
  const scaleSelectionY = 1080 / displayHeight;
  finalCtx.drawImage(
    stageCanvas,
    selection.x * scaleSelectionX,
    selection.y * scaleSelectionY,
    selection.size * scaleSelectionX,
    selection.size * scaleSelectionY,
    0,
    0,
    1080,
    1080
  );

  const blob = await withTimeout(
    new Promise<Blob | null>((resolve) => finalCanvas.toBlob(resolve, 'image/webp', 0.95)),
    10_000,
    null,
    'Gerar recorte'
  );
  if (!isCurrent()) return null;
  if (!blob) throw new Error('Não foi possível gerar a imagem recortada.');

  const file = new File([blob], `produto-quadrado-${Date.now()}.webp`, { type: 'image/webp' });
  const compressed = await withTimeout(
    compressImageToFile(file, { maxMB: 0.3, maxWidth: 1080, fileType: 'image/webp' }),
    15_000,
    null,
    'Preparar recorte'
  );
  if (!isCurrent()) return null;
  if (!compressed) throw new Error('A preparação do recorte demorou demais. Tente novamente.');
  return compressed;
}
