import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'react-native';
import type Svg from 'react-native-svg';
import {
  mapMobileSquareSelectionToRasterCrop,
  type MobileSquareSelection,
} from '../../../domain/mobileProductImageCrop';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { deleteTemporaryProductPhotoUri } from '../../domain/productCropImageSource';

/**
 * Reads natural pixel dimensions of a local or data-URI image.
 */
export function readCropImageDimensions(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

async function captureSvgStageDataUrl(renderer: Svg): Promise<string> {
  const captured = await withTimeout(
    new Promise<string>((resolve, reject) => {
      renderer.toDataURL((base64) => {
        if (!base64) {
          reject(new Error('Não foi possível gerar o palco do recorte.'));
          return;
        }
        resolve(`data:image/png;base64,${base64.replace(/\s/g, '')}`);
      });
    }),
    15_000,
    null,
    'Gerar palco do recorte'
  );
  if (!captured) throw new Error('A geração do palco do recorte demorou demais. Tente novamente.');
  return captured;
}

/**
 * Captures the padded SVG stage, crops/resizes to 1080x1080 WEBP, and compresses within budget.
 */
export async function renderSquaredCropWebpBlob(params: {
  renderer: Svg;
  selection: MobileSquareSelection;
  displayWidth: number;
  displayHeight: number;
}): Promise<{ file: Blob; croppedSourceUri: string }> {
  const capturedImage = await captureSvgStageDataUrl(params.renderer);
  const capturedDimensions = await withTimeout(
    readCropImageDimensions(capturedImage),
    12_000,
    null,
    'Ler dimensões do palco'
  );
  if (!capturedDimensions?.width || !capturedDimensions.height) {
    throw new Error('Não foi possível ler a imagem preparada para o recorte.');
  }

  const crop = mapMobileSquareSelectionToRasterCrop(
    params.selection,
    { x: 0, y: 0, width: params.displayWidth, height: params.displayHeight },
    capturedDimensions.width,
    capturedDimensions.height
  );

  const rendered = await withTimeout(
    ImageManipulator.manipulate(capturedImage)
      .crop({ originX: crop.x, originY: crop.y, width: crop.width, height: crop.height })
      .resize({ width: 1080, height: 1080 })
      .renderAsync(),
    20_000,
    null,
    'Preparar imagem quadrada'
  );
  if (!rendered) throw new Error('A preparação da imagem demorou demais. Tente novamente.');
  if (rendered.width !== 1080 || rendered.height !== 1080) {
    throw new Error('A imagem preparada não ficou no formato quadrado esperado.');
  }

  let file: Blob | null = null;
  let croppedSourceUri: string | undefined;
  const compressionQualities = [0.95, 0.85, 0.75, 0.65, 0.55];

  for (const [index, compress] of compressionQualities.entries()) {
    const result = await withTimeout(
      rendered.saveAsync({ format: SaveFormat.WEBP, compress }),
      15_000,
      null,
      'Salvar foto recortada'
    );
    if (!result?.uri) throw new Error('Não foi possível salvar a foto recortada.');
    let keepForUpload = false;
    try {
      const response = await withTimeout(fetch(result.uri), 12_000, null, 'Ler foto recortada');
      if (!response?.ok) throw new Error('Não foi possível preparar a foto recortada para envio.');
      file = await withTimeout(response.blob(), 12_000, null, 'Preparar foto recortada');
      if (!file || file.size === 0) throw new Error('A foto recortada ficou vazia. Tente novamente.');
      if (file.size <= 0.3 * 1024 * 1024 || index === compressionQualities.length - 1) {
        croppedSourceUri = result.uri;
        keepForUpload = true;
      }
    } finally {
      if (!keepForUpload) await deleteTemporaryProductPhotoUri(result.uri);
    }
    if (file.size <= 0.3 * 1024 * 1024) break;
  }

  if (!file || !croppedSourceUri) {
    throw new Error('Não foi possível preparar a foto recortada para envio.');
  }

  return { file, croppedSourceUri };
}
