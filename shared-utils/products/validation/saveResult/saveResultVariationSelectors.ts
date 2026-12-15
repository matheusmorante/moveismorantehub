import { getCompleteVariationName } from '../../variations/productVariationNameValidation';
import { isNonConventionalProduct } from '../../core/productActivationValidation';
import type { SaveResultProductLike, SaveResultVariationLike } from './saveResultTypes';

export const isActiveSaveResultVariation = (
  variation?: SaveResultVariationLike | null
): boolean =>
  Boolean(
    variation &&
      variation.deleted !== true &&
      !variation.mergedToVariationId &&
      !variation.merged_to_variation_id &&
      !variation.isMerged
  );

/** Returns usable non-deleted, non-merged variations preserving list order. */
export const getSaveResultVariations = <T extends SaveResultVariationLike>(
  product?: { variations?: T[] | null; allVariations?: T[] | null } | null
): T[] => {
  const source =
    Array.isArray(product?.variations) && product.variations.length > 0
      ? product.variations
      : Array.isArray(product?.allVariations)
        ? product.allVariations
        : [];
  return source.filter(isActiveSaveResultVariation);
};

/**
 * Exposes per-variation channel controls whenever the saved item (standard or
 * compound/composition) has two or more usable variations.
 */
export const isMultiVariationSaveResultProduct = (
  product?: { variations?: SaveResultVariationLike[] | null; allVariations?: SaveResultVariationLike[] | null } | null
): boolean => getSaveResultVariations(product).length >= 2;

export const getSaveResultVariationKey = (
  variation: SaveResultVariationLike | null | undefined,
  index: number
): string => {
  const id = variation?.id ? String(variation.id).trim() : '';
  if (id) return id;
  const sku = variation?.sku ? String(variation.sku).trim() : '';
  if (sku) return sku;
  return String(index);
};

export const matchesSaveResultVariation = (
  variation: SaveResultVariationLike | null | undefined,
  targetKey: string,
  index: number
): boolean => {
  if (!variation) return false;
  const normalizedTarget = String(targetKey);
  if (variation.id && String(variation.id) === normalizedTarget) return true;
  if (variation.sku && String(variation.sku) === normalizedTarget) return true;
  return getSaveResultVariationKey(variation, index) === normalizedTarget;
};

export const resolveSaveResultVariationLabel = (
  product: SaveResultProductLike | null | undefined,
  variation: SaveResultVariationLike | null | undefined,
  index: number
): string => {
  const parentName = String(product?.name || product?.title || '').trim();
  const resolved = getCompleteVariationName(variation || {}, parentName).trim();
  return resolved || `Variação ${index + 1}`;
};

export const resolveSaveResultVariationPrice = (
  product: SaveResultProductLike | null | undefined,
  variation: SaveResultVariationLike | null | undefined
): number => {
  const usesParentPrice =
    variation?.syncUnitPrice !== false && variation?.use_parent_price !== false;
  const rawPrice = usesParentPrice
    ? (product?.unitPrice ?? product?.price ?? variation?.unitPrice ?? variation?.price ?? 0)
    : (variation?.unitPrice ?? variation?.price ?? product?.unitPrice ?? product?.price ?? 0);
  const parsed = Number(rawPrice);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const isSaveResultVariationErpActive = (
  product: SaveResultProductLike | null | undefined,
  variation: SaveResultVariationLike | null | undefined
): boolean => {
  if (
    isNonConventionalProduct(product ?? undefined) ||
    isNonConventionalProduct(variation ?? undefined)
  ) {
    return false;
  }
  return variation?.active !== false;
};

export const isSaveResultVariationCatalogPublished = (
  variation: SaveResultVariationLike | null | undefined
): boolean => variation?.status === 'published';
