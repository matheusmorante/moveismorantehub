import { compressImageToFile } from '@/pages/utils/images/imageUtils';
import { uploadFile } from '@/pages/utils/shared/storageService';
import { imageFilesFormSchema } from '../../../../../../../../shared-utils/fileFormSchemas';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { productImageReplacementFormSchema } from '../../../../../../../../shared-utils/productImageFormSchemas';
import {
  CATALOG_SAFE_ORIGINAL_IMAGE,
  PRODUCT_IMAGE_DERIVATIVES,
} from '../../../../../../../../shared-utils/productImageDerivatives';

function resolveOriginalCompressionMime(mimeType: string): 'image/jpeg' | 'image/webp' {
  return mimeType.toLowerCase() === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
}

function resolveFileExtension(file: File): string {
  const nameExt = file.name.split('.').pop()?.trim().toLowerCase();
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'image/jpeg') return nameExt === 'jpeg' ? 'jpeg' : 'jpg';
  return nameExt || 'webp';
}

async function prepareCatalogSafeOriginal(file: File): Promise<File> {
  if (file.size <= CATALOG_SAFE_ORIGINAL_IMAGE.compressThresholdBytes) return file;

  const targetMime = resolveOriginalCompressionMime(file.type);
  const prepared = await withTimeout(
    compressImageToFile(file, {
      maxMB: CATALOG_SAFE_ORIGINAL_IMAGE.targetSizeBytes / (1024 * 1024),
      maxWidth: CATALOG_SAFE_ORIGINAL_IMAGE.maxDimension,
      fileType: targetMime,
      initialQuality: CATALOG_SAFE_ORIGINAL_IMAGE.initialQuality,
    }),
    15_000,
    null,
    'Otimizar foto original'
  ).catch(() => {
    throw Object.assign(new Error('Não foi possível otimizar a foto para o limite do catálogo.'), { knownFailure: true });
  });

  if (!prepared) {
    throw Object.assign(new Error('A otimização da foto demorou demais.'), { knownFailure: true });
  }
  if (prepared.size > CATALOG_SAFE_ORIGINAL_IMAGE.maxUploadBytes) {
    throw Object.assign(
      new Error('A foto ultrapassa o limite de 5 MB mesmo após otimização. Reduza ou recorte a imagem antes de enviar.'),
      { knownFailure: true }
    );
  }
  return prepared;
}

/**
 * Faz compressão e upload otimizado de uma imagem de produto para o R2,
 * garantindo que a versão principal fique dentro do limite seguro para o catálogo Meta/WhatsApp
 * e gerando a versão média em webp (1000px) e thumbnail em webp (200px).
 *
 * @param file Arquivo da imagem a ser processada
 * @returns URL pública principal no R2
 */
export async function uploadOptimizedProductImage(file: File, options?: { isCurrent?: () => boolean }): Promise<string> {
  file = imageFilesFormSchema.parse({ files: [file] }).files[0];
  const current = options?.isCurrent || (() => true);
  const assertCurrent = () => { if (!current()) throw Object.assign(new Error('O contexto da foto mudou.'), { knownFailure: true }); };
  assertCurrent();

  const originalFile = await prepareCatalogSafeOriginal(file);
  assertCurrent();

  const fileExt = resolveFileExtension(originalFile);
  const randomId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).substring(2)}`;
  const baseName = `${randomId}`;

  // Principal (limitada a 2048px / <= 5 MB quando exceder 3 MB)
  const originalPath = `products/${baseName}.${fileExt}`;

  // Medium (webp, 1000px, 0.85)
  const mediumFile = await withTimeout(compressImageToFile(originalFile, {
    maxMB: PRODUCT_IMAGE_DERIVATIVES.medium.maxSizeBytes / (1024 * 1024),
    maxWidth: PRODUCT_IMAGE_DERIVATIVES.medium.maxDimension,
    fileType: 'image/webp',
    initialQuality: PRODUCT_IMAGE_DERIVATIVES.medium.initialQuality,
  }), 10_000, null, 'Preparar foto média').catch(() => { throw Object.assign(new Error('Não foi possível preparar a foto média.'), { knownFailure: true }); });
  if (!mediumFile) throw Object.assign(new Error('A preparação da foto demorou demais.'), { knownFailure: true });
  assertCurrent();
  const mediumPath = `products/${baseName}${PRODUCT_IMAGE_DERIVATIVES.medium.suffix}.webp`;

  // Thumb (webp, 200px, 0.75)
  const thumbFile = await withTimeout(compressImageToFile(originalFile, {
    maxMB: PRODUCT_IMAGE_DERIVATIVES.thumbnail.maxSizeBytes / (1024 * 1024),
    maxWidth: PRODUCT_IMAGE_DERIVATIVES.thumbnail.maxDimension,
    fileType: 'image/webp',
    initialQuality: PRODUCT_IMAGE_DERIVATIVES.thumbnail.initialQuality,
  }), 10_000, null, 'Preparar miniatura').catch(() => { throw Object.assign(new Error('Não foi possível preparar a miniatura.'), { knownFailure: true }); });
  if (!thumbFile) throw Object.assign(new Error('A preparação da miniatura demorou demais.'), { knownFailure: true });
  assertCurrent();
  const thumbPath = `products/${baseName}${PRODUCT_IMAGE_DERIVATIVES.thumbnail.suffix}.webp`;

  let originalUrl;
  try { [originalUrl] = await Promise.all([
    withTimeout(uploadFile(originalFile, originalPath), 30_000, null, 'Enviar foto original'),
    withTimeout(uploadFile(mediumFile, mediumPath), 30_000, null, 'Enviar foto média').catch((err) => {
      console.warn('Falha no upload da versão medium, fallback para original:', err);
      return originalPath;
    }),
    withTimeout(uploadFile(thumbFile, thumbPath), 30_000, null, 'Enviar miniatura').catch((err) => {
      console.warn('Falha no upload da versão thumbnail, fallback para original:', err);
      return originalPath;
    }),
  ]); } catch { throw Object.assign(new Error('O envio da foto não foi confirmado. Confira antes de repetir.'), { uncertain: true }); }
  if (!originalUrl || !productImageReplacementFormSchema.shape.newUrl.safeParse(originalUrl).success) throw Object.assign(new Error('O envio da foto não foi confirmado. Confira antes de repetir.'), { uncertain: true });
  return originalUrl;
}
