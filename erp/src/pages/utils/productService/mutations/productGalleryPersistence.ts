import { supabase } from '@/pages/utils/supabaseConfig';
import { normalizeProductGalleryImages } from '../../../../../../shared-utils/productImageOrdering';

export { normalizeProductGalleryImages };

/**
 * Substitui atomicamente os registros de `product_images` pela lista atual de URLs do produto.
 */
export const syncProductGalleryImages = async (
  productId: string,
  imageUrls: readonly string[]
): Promise<void> => {
  const { error } = await supabase.rpc('replace_product_images', {
    p_product_id: productId,
    p_image_urls: normalizeProductGalleryImages(imageUrls),
  });
  if (error) throw error;
};
