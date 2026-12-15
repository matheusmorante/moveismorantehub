import { supabase } from '@/pages/utils/supabaseConfig';
import { toTitleCase } from '../../../textUtils';
import { isSalvadoProduct } from '../../productKindRules';
import {
  isVariationSkuUniqueConstraintError,
  resolveVariationSkuForPersistence,
} from '../../queries/productVariationSkuAvailabilityService';
import { isUuidPattern } from './variationParentResolver';

/** Normaliza atributos, identidade e nomes de uma variação individual antes da persistência. */
export function buildNormalizedVariationForPersistence(
  productId: string,
  parent: any,
  variations: any[],
  variation: any
) {
  const rawVarId = variation.variationId || variation.id;
  const variationId =
    rawVarId && String(rawVarId).includes('_') && String(rawVarId).startsWith(String(productId))
      ? String(rawVarId).split('_').slice(1).join('_')
      : rawVarId;
  const targetIdStr = variationId ? String(variationId).toLowerCase() : '';
  const varIndex = variations.findIndex((v: any) => {
    const vIdStr = v.id ? String(v.id).toLowerCase() : '';
    return targetIdStr && vIdStr && targetIdStr === vIdStr;
  });

  if (varIndex === -1 && !isUuidPattern(variationId)) {
    const skuHint = variation.sku ? ` (sku="${variation.sku}")` : '';
    console.error(
      `[saveVariation] Falha de identidade: variação sem UUID válido${skuHint}.`,
      `productId=${productId}`,
      `rawVarId=${rawVarId}`,
      'Registre este caso para saneamento do cadastro legado.'
    );
  }

  const cleanAttrs = (variation.attributes || []).map((attr: any) => ({
    ...attr,
    name: toTitleCase(attr.name),
    value: toTitleCase(attr.value),
  }));

  const variationToSave = {
    ...variation,
    id:
      (isUuidPattern(variationId) ? variationId : null) ||
      (varIndex !== -1 ? variations[varIndex].id : crypto.randomUUID()),
    name: toTitleCase(variation.name || parent.name || ''),
    ...(variation.title ? { title: toTitleCase(variation.title) } : {}),
    ...(variation.marketplaceTitle ? { marketplaceTitle: toTitleCase(variation.marketplaceTitle) } : {}),
    attributes: cleanAttrs,
  };
  delete (variationToSave as any).variationId;
  return { varIndex, variationToSave };
}

/** Mescla a variação salva na lista existente evitando duplicidades por UUID. */
export function mergeAndDeduplicateVariations(
  variations: any[],
  varIndex: number,
  variationToSave: any
): any[] {
  const newVariations = [...variations];
  if (varIndex === -1) newVariations.push(variationToSave);
  else newVariations[varIndex] = { ...newVariations[varIndex], ...variationToSave };

  const seenIds = new Set<string>();
  const deduplicated: any[] = [];
  for (const item of newVariations) {
    const idKey = String(item.id || '').toLowerCase();
    if (idKey && seenIds.has(idKey)) continue;
    if (idKey) seenIds.add(idKey);
    deduplicated.push(item);
  }
  return deduplicated;
}

/** Constrói o registro relacional de `product_variations` pronto para upsert. */
export function buildVariationDbRecord(
  productId: string,
  parent: any,
  variationToSave: any,
  effectiveImages: any[]
) {
  const attributesToSave = ((variationToSave.attributes as any[]) || [])
    .filter((attr: any) => attr.name && attr.value)
    .map((attr: any) => ({
      name: attr.name,
      value: attr.value,
      showName: attr.showName ?? true,
    }));

  return {
    id: variationToSave.id,
    product_id: productId,
    name: variationToSave.name,
    sku: variationToSave.sku,
    price:
      variationToSave.syncUnitPrice !== false
        ? parent.unitPrice
          ? Number(parent.unitPrice)
          : 0
        : variationToSave.unitPrice !== undefined && variationToSave.unitPrice !== null
          ? Number(variationToSave.unitPrice)
          : 0,
    stock: isSalvadoProduct(parent)
      ? null
      : variationToSave.stock
        ? parseInt(String(variationToSave.stock), 10)
        : 0,
    image_url: effectiveImages.length > 0 ? effectiveImages.join(',') : null,
    attributes: attributesToSave,
    combo_items: Array.isArray(variationToSave.comboItems) ? variationToSave.comboItems : [],
    promo_price:
      variationToSave.syncPromoPrice !== false
        ? parent.promoPrice
          ? Number(parent.promoPrice)
          : null
        : variationToSave.promoPrice !== undefined && variationToSave.promoPrice !== null
          ? Number(variationToSave.promoPrice)
          : null,
    description: variationToSave.syncDescription !== false ? null : variationToSave.description || null,
    width: variationToSave.width ? String(variationToSave.width) : null,
    depth: variationToSave.depth ? String(variationToSave.depth) : null,
    height: variationToSave.height ? String(variationToSave.height) : null,
    use_parent_price: variationToSave.syncUnitPrice !== false,
    use_parent_promo_price: variationToSave.syncPromoPrice !== false,
    use_parent_dimensions: variationToSave.syncWidth !== false,
    use_parent_description: variationToSave.syncDescription !== false,
    use_parent_name: true,
    status: variationToSave.status || parent.status || 'hidden',
    active:
      variationToSave.active !== undefined ? Boolean(variationToSave.active) : parent.active !== false,
  };
}

/** Executa upsert em `product_variations` com retentativa automática quando um SKU gerado colide. */
export async function upsertVariationRecordWithSkuRetry(params: {
  varRecord: any;
  variationToSave: any;
  deduplicatedVariations: any[];
  parentCode: string;
  siblingVariations: any[];
  skuResolution: { sku: string; generated: boolean };
}): Promise<void> {
  const { varRecord, variationToSave, deduplicatedVariations, parentCode, siblingVariations, skuResolution } = params;
  let currentSku = skuResolution.sku;
  let upsertErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    varRecord.sku = currentSku;
    const result = await supabase.from('product_variations').upsert(varRecord);
    upsertErr = result.error;
    if (!upsertErr) return;

    if (!skuResolution.generated || !isVariationSkuUniqueConstraintError(upsertErr) || attempt === 2) {
      if (isVariationSkuUniqueConstraintError(upsertErr)) {
        throw new Error(
          `O SKU automático "${currentSku}" continua em conflito. Informe outro SKU e tente salvar novamente.`
        );
      }
      throw upsertErr;
    }

    const nextSku = await resolveVariationSkuForPersistence({
      parentCode,
      variationId: String(variationToSave.id),
      requestedSku: '',
      siblingVariations: [...siblingVariations, { sku: currentSku }],
    });
    currentSku = nextSku.sku;
    variationToSave.sku = currentSku;
    const idx = deduplicatedVariations.findIndex((item: any) => String(item.id) === String(variationToSave.id));
    if (idx !== -1) deduplicatedVariations[idx] = { ...deduplicatedVariations[idx], sku: currentSku };
  }

  if (upsertErr) throw upsertErr;
}
