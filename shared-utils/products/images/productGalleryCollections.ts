import { normalizeProductVariationName } from '../variations/productVariationNameValidation';
import { moveProductImage, normalizeProductGalleryImages } from './productImageOrdering';
import { parseVariationImages } from './productVariationImages';

export const ALL_GALLERY_COLLECTION_ID = 'all' as const;

const PLACEHOLDER_SUFFIXES = new Set([
  'produto',
  'variacao',
  'nova variacao',
]);

export interface GalleryVariationLike {
  readonly id?: string | null;
  readonly name?: string | null;
  readonly title?: string | null;
  readonly images?: readonly string[] | null;
  readonly image_url?: string | null;
  readonly imageUrl?: string | null;
}

export interface ProductGalleryCollection {
  readonly id: string;
  readonly kind: 'all' | 'variation';
  readonly label: string;
  readonly images: readonly string[];
  readonly coverUrl: string | null;
  readonly variationIndex?: number;
}

const normalizeComparisonKey = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();

const isPlaceholderComplement = (suffix: string): boolean => {
  const key = normalizeComparisonKey(suffix);
  return !key || PLACEHOLDER_SUFFIXES.has(key) || /^variacao\s+\d+$/.test(key);
};

const getVariationImageList = (variation: GalleryVariationLike): string[] =>
  Array.from(
    new Set([
      ...parseVariationImages(variation.image_url, variation.images),
      ...parseVariationImages(variation.imageUrl),
    ])
  );

/**
 * Resolves the collection label for a variation: uses the full variation name when it has
 * a meaningful complement beyond the parent name, or "Variação N" otherwise.
 */
export function resolveGalleryVariationLabel(
  variation: GalleryVariationLike,
  parentName: string | null | undefined,
  variationIndex: number
): string {
  const fallback = `Variação ${variationIndex + 1}`;
  const parent = String(parentName || '').trim();
  const rawName = String(variation.name || variation.title || '').trim();
  if (!rawName) return fallback;

  const lowerParent = parent.toLocaleLowerCase('pt-BR');
  const lowerName = rawName.toLocaleLowerCase('pt-BR');
  const hasParentPrefix =
    Boolean(lowerParent) &&
    lowerName.startsWith(lowerParent) &&
    (rawName.length === parent.length || /^[\s\-_:]+/u.test(rawName.slice(parent.length)));

  const complement = hasParentPrefix
    ? rawName.slice(parent.length).replace(/^[\s\-_:]+/u, '').trim()
    : rawName;

  if (isPlaceholderComplement(complement)) {
    return fallback;
  }

  return hasParentPrefix ? normalizeProductVariationName(parent, rawName) : rawName;
}

/**
 * Builds gallery collection cards ("Todos" + one per variation) when a product has
 * more than one variation. Returns an empty array for simple or single-variation products.
 */
export function buildProductGalleryCollections(product: {
  readonly name?: string | null;
  readonly description?: string | null;
  readonly images?: readonly string[] | null;
  readonly variations?: readonly GalleryVariationLike[] | null;
}): ProductGalleryCollection[] {
  const variations = Array.isArray(product.variations) ? product.variations : [];
  if (variations.length <= 1) return [];

  const parentImages = Array.from(new Set(normalizeProductGalleryImages(product.images)));
  const parentName = String(product.name || product.description || '').trim();

  return [
    {
      id: ALL_GALLERY_COLLECTION_ID,
      kind: 'all',
      label: 'Todos',
      images: parentImages,
      coverUrl: parentImages[0] ?? null,
    },
    ...variations.map((variation, index): ProductGalleryCollection => {
      const variationImages = getVariationImageList(variation);
      return {
        id: String(variation.id || `variation-${index}`),
        kind: 'variation',
        label: resolveGalleryVariationLabel(variation, parentName, index),
        images: variationImages,
        coverUrl: variationImages[0] ?? null,
        variationIndex: index,
      };
    }),
  ];
}

/** Reorders images inside a single variation without affecting parent order or sibling variations. */
export function reorderVariationGalleryImages<
  T extends { readonly variations?: readonly GalleryVariationLike[] | null },
>(
  product: T,
  variationIndex: number,
  fromIndex: number,
  toIndex: number
): T {
  const variations = product.variations;
  if (!Array.isArray(variations) || variationIndex < 0 || variationIndex >= variations.length) {
    return product;
  }

  const target = variations[variationIndex];
  const currentImages = getVariationImageList(target);
  const nextImages = moveProductImage(currentImages, fromIndex, toIndex);
  if (nextImages === currentImages) return product;

  const updatedVariations = variations.map((variation, idx) => {
    if (idx !== variationIndex) return variation;
    return {
      ...variation,
      images: nextImages,
      ...(variation.image_url !== undefined
        ? { image_url: nextImages.length > 0 ? nextImages.join(',') : null }
        : {}),
      ...(variation.imageUrl !== undefined
        ? { imageUrl: nextImages.length > 0 ? nextImages.join(',') : null }
        : {}),
    };
  });

  return { ...product, variations: updatedVariations } as T;
}

/** Formats the photo counter label displayed under gallery collection cards. */
export function formatGalleryPhotoCount(count: number): string {
  return count === 1 ? '1 foto' : `${count} fotos`;
}
