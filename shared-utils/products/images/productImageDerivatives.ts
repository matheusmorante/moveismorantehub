/**
 * Tamanhos e qualidade das imagens derivadas são consumidos pelo ERP e pelo app.
 * O nome original continua sendo a referência para montar os caminhos irmãos.
 */
export const CATALOG_SAFE_ORIGINAL_IMAGE = {
  compressThresholdBytes: 2.5 * 1024 * 1024,
  maxUploadBytes: 4.5 * 1024 * 1024,
  maxDimension: 2048,
  targetSizeBytes: 2 * 1024 * 1024,
  initialQuality: 0.88,
  progressiveSteps: [
    { maxDimension: 2048, targetSizeBytes: 2 * 1024 * 1024, initialQuality: 0.88, forceWebp: false },
    { maxDimension: 1600, targetSizeBytes: 1.8 * 1024 * 1024, initialQuality: 0.82, forceWebp: true },
    { maxDimension: 1280, targetSizeBytes: 1.2 * 1024 * 1024, initialQuality: 0.75, forceWebp: true },
    { maxDimension: 1000, targetSizeBytes: 0.8 * 1024 * 1024, initialQuality: 0.7, forceWebp: true },
  ],
} as const;

export const PRODUCT_IMAGE_DERIVATIVES = {
  medium: {
    suffix: '_medium',
    maxDimension: 1000,
    maxSizeBytes: 0.5 * 1024 * 1024,
    initialQuality: 0.85,
  },
  thumbnail: {
    suffix: '_thumb',
    maxDimension: 200,
    maxSizeBytes: 0.05 * 1024 * 1024,
    initialQuality: 0.75,
  },
} as const;

export type ProductImageDerivative =
  (typeof PRODUCT_IMAGE_DERIVATIVES)[keyof typeof PRODUCT_IMAGE_DERIVATIVES];
