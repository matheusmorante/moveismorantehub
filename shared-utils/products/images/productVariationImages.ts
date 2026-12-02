import { MAX_VARIATION_IMAGES } from './productImageLimits';

/** Limits a gallery inherited from the parent when a draft gains more variations. */
export const limitInheritedVariationGalleries = <T extends { images?: string[] }>(
  parentImages: readonly string[] | null | undefined,
  variations: T[]
): T[] => {
  if (!parentImages || parentImages.length <= MAX_VARIATION_IMAGES || variations.length < 2) {
    return variations;
  }

  let changed = false;
  const result = variations.map((variation) => {
    const images = variation.images;
    if (!Array.isArray(images) || images.length !== parentImages.length ||
        !parentImages.every((image, index) => image === images[index])) return variation;
    changed = true;
    return { ...variation, images: images.slice(0, MAX_VARIATION_IMAGES) };
  });
  return changed ? result : variations;
};

/** Normalizes current and legacy image fields without losing unique URL order. */
export const parseVariationImages = (rawImageUrl: unknown, rawImages?: unknown): string[] => {
  const candidates: unknown[] = [];

  if (rawImages) {
    if (Array.isArray(rawImages)) candidates.push(...rawImages);
    else candidates.push(rawImages);
  }

  if (rawImageUrl) {
    if (Array.isArray(rawImageUrl)) candidates.push(...rawImageUrl);
    else candidates.push(rawImageUrl);
  }

  const result: string[] = [];
  const add = (value: unknown) => {
    const clean = String(value).trim().replace(/^['"]|['"]$/g, '');
    if (clean && !result.includes(clean)) result.push(clean);
  };

  candidates.forEach((item) => {
    if (!item) return;
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            parsed.forEach(add);
            return;
          }
        } catch {
          // A malformed legacy JSON value falls back to the comma-separated format.
        }
      }
      trimmed.split(',').forEach(add);
    } else if (typeof item === 'object') {
      const image = item as { url?: unknown; image_url?: unknown };
      add(image.url || image.image_url || item);
    }
  });

  return result;
};
