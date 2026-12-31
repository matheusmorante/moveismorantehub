import type { ProductWithImageReferences } from './productImageOperations';

export type ProductImageRow = {
  image_url?: string | null;
  is_main?: boolean | null;
  sort_order?: number | null;
  created_at?: string | null;
  id?: string | null;
};

/**
 * Ordena linhas de `product_images` respeitando `sort_order`, `is_main`,
 * a posição de fallback em `products.images` e critérios determinísticos de desempate.
 */
export function sortProductImageRows<T extends ProductImageRow>(
  rows: readonly T[],
  fallbackOrderedUrls?: readonly string[]
): T[] {
  const fallbackIndex = new Map<string, number>();
  if (Array.isArray(fallbackOrderedUrls)) {
    fallbackOrderedUrls.forEach((rawUrl, index) => {
      const normalized = String(rawUrl || '').trim();
      if (normalized && !fallbackIndex.has(normalized)) {
        fallbackIndex.set(normalized, index);
      }
    });
  }

  return [...rows].sort((a, b) => {
    const aOrder = typeof a.sort_order === 'number' && Number.isFinite(a.sort_order) ? a.sort_order : null;
    const bOrder = typeof b.sort_order === 'number' && Number.isFinite(b.sort_order) ? b.sort_order : null;
    if (aOrder !== null && bOrder !== null && aOrder !== bOrder) return aOrder - bOrder;
    if (aOrder !== null && bOrder === null) return -1;
    if (aOrder === null && bOrder !== null) return 1;

    const aMain = a.is_main ? 1 : 0;
    const bMain = b.is_main ? 1 : 0;
    if (aMain !== bMain) return bMain - aMain;

    if (fallbackIndex.size > 0) {
      const aFallback = fallbackIndex.get(String(a.image_url || '').trim());
      const bFallback = fallbackIndex.get(String(b.image_url || '').trim());
      if (aFallback !== undefined && bFallback !== undefined && aFallback !== bFallback) {
        return aFallback - bFallback;
      }
      if (aFallback !== undefined && bFallback === undefined) return -1;
      if (aFallback === undefined && bFallback !== undefined) return 1;
    }

    const aCreated = a.created_at ? String(a.created_at) : '';
    const bCreated = b.created_at ? String(b.created_at) : '';
    if (aCreated !== bCreated) return aCreated.localeCompare(bCreated);

    const aId = a.id ? String(a.id) : '';
    const bId = b.id ? String(b.id) : '';
    return aId.localeCompare(bId);
  });
}

/**
 * Normaliza a lista de URLs da galeria de um produto, removendo entradas vazias e preservando a ordem.
 */
export function normalizeProductGalleryImages(images: unknown): string[] {
  return Array.isArray(images)
    ? images.map((url) => String(url || '').trim()).filter(Boolean)
    : [];
}

export function moveProductImage(images: string[], fromIndex: number, toIndex: number): string[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= images.length ||
    toIndex >= images.length
  ) {
    return images;
  }

  const orderedImages = [...images];
  const [image] = orderedImages.splice(fromIndex, 1);
  orderedImages.splice(toIndex, 0, image);
  return orderedImages;
}

/** Reorders the parent gallery and keeps a single variation's inherited gallery aligned. */
export function moveProductImageGlobally<T extends ProductWithImageReferences>(
  product: T,
  fromIndex: number,
  toIndex: number
): T {
  const currentImages = Array.isArray(product.images) ? product.images : [];
  const images = moveProductImage(currentImages, fromIndex, toIndex);
  if (images === currentImages) return product;

  const variations = product.variations?.length === 1
    ? [{ ...product.variations[0], images: [...images] }]
    : product.variations;

  return {
    ...product,
    images,
    ...(variations !== undefined ? { variations } : {}),
  } as T;
}

export function setProductCoverImage(images: string[], imageIndex: number): string[] {
  if (imageIndex <= 0 || imageIndex >= images.length) return images;
  return moveProductImage(images, imageIndex, 0);
}

export function setProductSecondaryImage(images: string[], imageIndex: number): string[] {
  if (imageIndex <= 1 || imageIndex >= images.length) return images;
  return moveProductImage(images, imageIndex, 1);
}
