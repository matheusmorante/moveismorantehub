import { isNonConventionalProduct } from '../../core/productActivationValidation';
import type {
  SaveResultCatalogStatus,
  SaveResultProductLike,
  SaveResultVariationLike,
} from './saveResultTypes';
import {
  isActiveSaveResultVariation,
  matchesSaveResultVariation,
} from './saveResultVariationSelectors';

const mapVariationList = (
  variations: SaveResultVariationLike[] | null | undefined,
  updater: (variation: SaveResultVariationLike, index: number) => SaveResultVariationLike
): SaveResultVariationLike[] =>
  Array.isArray(variations) ? variations.map(updater) : [];

const countActiveVariations = (
  product: SaveResultProductLike,
  variations: SaveResultVariationLike[]
): number =>
  variations.filter(
    (variation) =>
      isActiveSaveResultVariation(variation) &&
      !isNonConventionalProduct(product) &&
      !isNonConventionalProduct(variation) &&
      variation.active !== false
  ).length;

export const applyVariationErpActiveChange = <TProduct extends SaveResultProductLike>(
  product: TProduct,
  variationKey: string,
  nextActive: boolean
): TProduct => {
  const productNonConventional = isNonConventionalProduct(product);
  const updateList = (list?: SaveResultVariationLike[] | null) =>
    mapVariationList(list, (variation, index) => {
      if (!matchesSaveResultVariation(variation, variationKey, index)) return variation;
      const resolvedActive =
        productNonConventional || isNonConventionalProduct(variation) ? false : nextActive;
      return { ...variation, active: resolvedActive };
    });

  const nextVariations = updateList(product.variations);
  const nextAllVariations = Array.isArray(product.allVariations)
    ? updateList(product.allVariations)
    : undefined;
  const referenceVariations =
    nextVariations.length > 0 ? nextVariations : nextAllVariations || [];
  const activeCount = countActiveVariations(product, referenceVariations);
  const parentActive = productNonConventional ? false : activeCount > 0;

  return {
    ...product,
    active: parentActive,
    variations: nextVariations,
    ...(nextAllVariations ? { allVariations: nextAllVariations } : {}),
    ...(typeof product.activeVariationsCount === 'number'
      ? { activeVariationsCount: activeCount }
      : {}),
  };
};

export const applyProductErpActiveChange = <TProduct extends SaveResultProductLike>(
  product: TProduct,
  nextActive: boolean
): TProduct => {
  const resolvedActive = isNonConventionalProduct(product) ? false : nextActive;
  const updateList = (list?: SaveResultVariationLike[] | null) =>
    mapVariationList(list, (variation) => ({
      ...variation,
      active: isNonConventionalProduct(variation) ? false : resolvedActive,
    }));

  const nextVariations = updateList(product.variations);
  const nextAllVariations = Array.isArray(product.allVariations)
    ? updateList(product.allVariations)
    : undefined;
  const referenceVariations =
    nextVariations.length > 0 ? nextVariations : nextAllVariations || [];
  const activeCount = countActiveVariations(product, referenceVariations);

  return {
    ...product,
    active: resolvedActive,
    variations: nextVariations,
    ...(nextAllVariations ? { allVariations: nextAllVariations } : {}),
    ...(typeof product.activeVariationsCount === 'number'
      ? { activeVariationsCount: activeCount }
      : {}),
  };
};

export const applyVariationCatalogStatusChange = <TProduct extends SaveResultProductLike>(
  product: TProduct,
  variationKey: string,
  nextStatus: SaveResultCatalogStatus
): TProduct => {
  const updateList = (list?: SaveResultVariationLike[] | null) =>
    mapVariationList(list, (variation, index) =>
      matchesSaveResultVariation(variation, variationKey, index)
        ? { ...variation, status: nextStatus }
        : variation
    );

  const nextVariations = updateList(product.variations);
  const nextAllVariations = Array.isArray(product.allVariations)
    ? updateList(product.allVariations)
    : undefined;
  const referenceVariations =
    nextVariations.length > 0 ? nextVariations : nextAllVariations || [];
  const hasPublishedVariation = referenceVariations
    .filter(isActiveSaveResultVariation)
    .some((variation) => variation.status === 'published');

  return {
    ...product,
    status: hasPublishedVariation ? 'published' : 'hidden',
    variations: nextVariations,
    ...(nextAllVariations ? { allVariations: nextAllVariations } : {}),
  };
};

export const applyProductCatalogStatusChange = <TProduct extends SaveResultProductLike>(
  product: TProduct,
  nextStatus: SaveResultCatalogStatus
): TProduct => {
  const updateList = (list?: SaveResultVariationLike[] | null) =>
    mapVariationList(list, (variation) => ({ ...variation, status: nextStatus }));

  const nextVariations = updateList(product.variations);
  const nextAllVariations = Array.isArray(product.allVariations)
    ? updateList(product.allVariations)
    : undefined;

  return {
    ...product,
    status: nextStatus,
    variations: nextVariations,
    ...(nextAllVariations ? { allVariations: nextAllVariations } : {}),
  };
};
