function extractPhotoUrl(entry: unknown): string | null {
  if (typeof entry === 'string') return entry;
  if (Array.isArray(entry)) return typeof entry[1] === 'string' ? entry[1] : null;
  if (entry && typeof entry === 'object') {
    const obj = entry as { url?: unknown; image_url?: unknown };
    if (typeof obj.url === 'string') return obj.url;
    if (typeof obj.image_url === 'string') return obj.image_url;
  }
  return null;
}

function appendUniqueUrl(target: string[], url: string | null): void {
  if (url && !target.includes(url)) {
    target.push(url);
  }
}

/**
 * Collects all distinct image URLs available across a product and its variations.
 */
export function collectAvailableProductPhotos(product: any): string[] {
  const photos: string[] = [];
  if (!product || typeof product !== 'object') return photos;

  if (Array.isArray(product.images)) {
    product.images.forEach((img: unknown) => appendUniqueUrl(photos, extractPhotoUrl(img)));
  }
  if (typeof product.image_url === 'string') {
    appendUniqueUrl(photos, product.image_url);
  }
  if (Array.isArray(product.photos)) {
    product.photos.forEach((photo: unknown) => appendUniqueUrl(photos, extractPhotoUrl(photo)));
  }
  if (Array.isArray(product.product_images)) {
    product.product_images.forEach((img: any) => {
      appendUniqueUrl(photos, typeof img === 'string' ? img : img?.image_url || img?.url || null);
    });
  }

  const variations = Array.isArray(product.variations)
    ? product.variations
    : Array.isArray(product.product_variations)
      ? product.product_variations
      : [];

  variations.forEach((variation: any) => {
    const variationImages = Array.isArray(variation?.images) ? variation.images : [];
    variationImages.forEach((img: unknown) => appendUniqueUrl(photos, extractPhotoUrl(img)));
    if (typeof variation?.image_url === 'string') {
      appendUniqueUrl(photos, variation.image_url);
    }
  });

  return photos;
}
