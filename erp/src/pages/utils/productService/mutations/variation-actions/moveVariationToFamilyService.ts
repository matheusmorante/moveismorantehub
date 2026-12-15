import { supabase } from '@/pages/utils/supabaseConfig';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  sameFamilyAttributes,
  toFamilyAttributes,
  variationFamilyAckSchema,
  variationFamilyCommandSchema,
  VariationFamilyUnconfirmedError,
} from '../../../../../../../shared-utils/variationFamilyFormSchemas';
import { LOCAL_STORAGE_KEY, notifySubscribers } from '../../drafts/productLocalCache';
import { MAX_VARIATION_IMAGES, parseVariationImages } from '../../mapping/productImageHelpers';

/** Move uma variação para outra família (produto pai) com confirmação pós-RPC e vínculo de imagens. */
export const moveVariationToFamily = async (
  variationId: string,
  targetFamilyId: string,
  attributes: { name: string; value: string; showName?: boolean }[],
  name: string,
  imageUrls: string[],
  sourceParentId?: string,
  stillCurrent: () => boolean = () => true
): Promise<{ newSku: string; sourceParentRemoved: boolean }> => {
  const command = variationFamilyCommandSchema.parse({
    sourceId: variationId,
    familyId: targetFamilyId,
    sourceParentId,
    attributes,
    name,
    images: imageUrls,
  });
  const variationImages = Array.from(new Set(command.images));
  if (variationImages.length > MAX_VARIATION_IMAGES) {
    throw new Error(`Cada variação pode vincular no máximo ${MAX_VARIATION_IMAGES} fotos.`);
  }

  const check = () => {
    if (!stillCurrent()) throw new Error('A mudança de família perdeu o contexto.');
  };
  check();
  let dispatched = false;
  let moved = false;
  try {
    dispatched = true;
    const response = await withTimeout(
      supabase.rpc('move_variation_to_parent', {
        p_variation_id: command.sourceId,
        p_target_parent_id: command.familyId,
        p_attributes: command.attributes,
        p_name: command.name,
        p_images: variationImages,
        p_source_parent_id: command.sourceParentId,
      }),
      20000,
      null,
      'mover-variacao:rpc'
    );
    if (!response) throw new VariationFamilyUnconfirmedError();
    const { data, error, status } = response;
    if (error) {
      if (status === 0 || status >= 500 || !error.code || error.code === '40003' || error.code.startsWith('08')) {
        throw new VariationFamilyUnconfirmedError();
      }
      dispatched = false;
      throw new Error('Não foi possível mover a variação. Confira os dados, o destino e as permissões.');
    }
    const result = variationFamilyAckSchema.parse(data);
    check();

    const confirmation = await withTimeout(
      supabase
        .from('product_variations')
        .select('id, product_id, sku, name, attributes, image_url, images')
        .eq('id', command.sourceId)
        .single(),
      10000,
      null,
      'mover-variacao:confirmar'
    );
    const row = confirmation?.data;
    const storedAttributes = toFamilyAttributes(row?.attributes);
    const storedImages = parseVariationImages(row?.image_url, row?.images);
    if (
      !confirmation ||
      confirmation.error ||
      row?.id !== command.sourceId ||
      row.product_id !== command.familyId ||
      row.sku !== result.newSku ||
      row.name !== command.name ||
      !sameFamilyAttributes(command.attributes, storedAttributes) ||
      command.attributes.some(
        (attribute) =>
          attribute.showName !== undefined &&
          !storedAttributes.some(
            (stored) =>
              stored.name.trim().toLocaleLowerCase('pt-BR') === attribute.name.toLocaleLowerCase('pt-BR') &&
              (stored.showName ?? true) === attribute.showName
          )
      ) ||
      storedImages.length !== variationImages.length ||
      variationImages.some((url) => !storedImages.includes(url))
    ) {
      throw new VariationFamilyUnconfirmedError();
    }
    moved = true;
    check();

    if (result.sourceParentRemoved) {
      const parent = await withTimeout(
        supabase.from('products').select('id, deleted').eq('id', command.sourceParentId).maybeSingle(),
        10000,
        null,
        'mover-variacao:confirmar-origem'
      );
      if (
        !parent ||
        parent.error ||
        (parent.data && (parent.data.id !== command.sourceParentId || parent.data.deleted !== true))
      ) {
        throw new VariationFamilyUnconfirmedError();
      }
    }
    check();

    if (variationImages.length > 0) {
      const photos = await withTimeout(
        supabase
          .from('product_images')
          .select('image_url')
          .eq('product_id', command.familyId)
          .in('image_url', variationImages),
        10000,
        null,
        'mover-variacao:fotos-destino'
      );
      if (!photos || photos.error || !Array.isArray(photos.data)) {
        throw new VariationFamilyUnconfirmedError();
      }
      const existingUrls = new Set(photos.data.map((img) => img.image_url));
      const newImages = variationImages.filter((url) => !existingUrls.has(url));
      if (newImages.length > 0) {
        const imageRecords = newImages.map((url) => ({
          product_id: command.familyId,
          image_url: url,
          is_main: false,
        }));
        check();
        const inserted = await withTimeout(
          supabase.from('product_images').insert(imageRecords).select('product_id, image_url'),
          10000,
          null,
          'mover-variacao:vincular-fotos'
        );
        if (
          !inserted ||
          inserted.error ||
          !Array.isArray(inserted.data) ||
          inserted.data.length !== newImages.length ||
          newImages.some(
            (url) =>
              !inserted.data.some((image) => image.product_id === command.familyId && image.image_url === url)
          )
        ) {
          throw new VariationFamilyUnconfirmedError();
        }
      }
    }

    check();
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    notifySubscribers();
    return result;
  } catch (error) {
    if (dispatched) {
      throw moved
        ? new VariationFamilyUnconfirmedError(
            'A variação foi movida, mas nem todas as etapas foram confirmadas. Confira o cadastro antes de repetir.'
          )
        : new VariationFamilyUnconfirmedError();
    }
    throw error;
  }
};
