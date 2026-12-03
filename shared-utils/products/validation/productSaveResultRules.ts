import { getCompleteVariationName } from '../variations/productVariationNameValidation';
import {
  isNonConventionalProduct,
  type ProductActivationProduct,
  type ProductActivationVariation,
} from '../core/productActivationValidation';
import { validateCatalogPublication } from '../../catalogPublication/catalogPublicationValidation';
import type {
  CatalogCharacteristicCheckOptions,
  CatalogCharacteristicRequirement,
} from '../../catalogPublication/types';

export type SaveResultCatalogStatus = 'published' | 'hidden';

export interface SaveResultVariationLike extends ProductActivationVariation, Record<string, any> {
  sku?: string | null;
  name?: string | null;
  active?: boolean | null;
  status?: string | null;
  deleted?: boolean | null;
  mergedToVariationId?: string | null;
  merged_to_variation_id?: string | null;
  isMerged?: boolean | null;
  stock?: number | null;
  unitPrice?: number | null;
  price?: number | null;
  use_parent_price?: boolean | null;
}

export interface SaveResultProductLike extends ProductActivationProduct, Record<string, any> {
  name?: string | null;
  description?: string | null;
  title?: string | null;
  marketplaceTitle?: string | null;
  active?: boolean | null;
  status?: string | null;
  itemType?: string | null;
  unitPrice?: number | null;
  price?: number | null;
  variations?: SaveResultVariationLike[] | null;
  allVariations?: SaveResultVariationLike[] | null;
  activeVariationsCount?: number | null;
}

export interface SaveResultVariationCatalogReadiness {
  readonly isValid: boolean;
  readonly errorMessage?: string;
  readonly missingItems: string[];
}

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

export const extractCatalogReadinessMissingItems = (errorMessage?: string): string[] => {
  if (!errorMessage) return [];
  const bulletLines = errorMessage
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('•'))
    .map((line) => line.replace(/^•\s*/, '').trim())
    .filter(Boolean);
  if (bulletLines.length > 0) return bulletLines;
  const clean = errorMessage
    .replace('Não foi possível publicar no Catálogo Digital.', '')
    .replace('Não foi possível publicar esta variação no Catálogo Digital.', '')
    .trim();
  return clean ? [clean] : [];
};

export const evaluateSaveResultVariationCatalogReadiness = (
  product: SaveResultProductLike,
  variation: SaveResultVariationLike,
  categoryRequirements: readonly CatalogCharacteristicRequirement[] = [],
  options: CatalogCharacteristicCheckOptions = {}
): SaveResultVariationCatalogReadiness => {
  const validation = validateCatalogPublication(
    product,
    variation,
    true,
    categoryRequirements,
    options
  );
  return {
    isValid: validation.isValid,
    errorMessage: validation.errorMessage,
    missingItems: validation.isValid
      ? []
      : extractCatalogReadinessMissingItems(validation.errorMessage),
  };
};

const NUMERIC_OPTIONAL_SCHEMA_KEYS = [
  'promoPrice',
  'costPrice',
  'freightCost',
  'ipiPercent',
  'finalPurchasePrice',
  'minStock',
  'leadTime',
  'avgMonthlySales',
  'width',
  'height',
  'depth',
  'weight',
  'pkgWidth',
  'pkgHeight',
  'pkgDepth',
] as const;

const sanitizeOptionalNumericFields = (record: Record<string, any>): Record<string, any> => {
  const cleaned: Record<string, any> = { ...record };
  for (const key of NUMERIC_OPTIONAL_SCHEMA_KEYS) {
    const rawValue = cleaned[key];
    if (rawValue === null || rawValue === '' || rawValue === undefined) {
      delete cleaned[key];
      continue;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      delete cleaned[key];
      continue;
    }
    cleaned[key] = parsed;
  }
  return cleaned;
};

export interface SavedProductSchemaInput extends Record<string, any> {
  id: string;
  name: string;
  unitPrice: number;
  active?: boolean;
  isDraft?: boolean;
  status?: 'draft' | 'published' | 'hidden';
}

/**
 * Normaliza o registro salvo (ERP ou Mobile) antes de submetê-lo ao `savedProductFormSchema`
 * com React Hook Form + zodResolver.
 */
export const buildSavedProductSchemaInput = (
  product: SaveResultProductLike
): SavedProductSchemaInput => ({
  ...sanitizeOptionalNumericFields(product || {}),
  id: String(product?.id || '').trim(),
  name: String(product?.name || product?.title || '').trim(),
  unitPrice: Math.max(0, Number(product?.unitPrice ?? product?.price ?? 0) || 0),
  active: typeof product?.active === 'boolean' ? product.active : undefined,
  isDraft: typeof product?.isDraft === 'boolean' ? product.isDraft : undefined,
  status:
    product?.status === 'draft' || product?.status === 'published' || product?.status === 'hidden'
      ? product.status
      : undefined,
  variations: Array.isArray(product?.variations)
    ? product.variations.map((variation, index) => ({
        ...sanitizeOptionalNumericFields(variation || {}),
        id: String(variation?.id || getSaveResultVariationKey(variation, index)),
        sku: String(variation?.sku || ''),
        name: String(variation?.name || product?.name || `Variação ${index + 1}`),
        stock:
          variation?.stock === null || variation?.stock === undefined
            ? null
            : Math.max(0, Number(variation.stock) || 0),
        unitPrice: Math.max(
          0,
          Number(variation?.unitPrice ?? variation?.price ?? product?.unitPrice ?? 0) || 0
        ),
        active: variation?.active !== false,
        attributes: Array.isArray(variation?.attributes) ? variation.attributes : [],
        ...(Array.isArray(variation?.comboItems)
          ? {
              comboItems: variation.comboItems.map((item: any) => ({
                ...item,
                productId: String(item?.productId || ''),
                variationId: item?.variationId ? String(item.variationId) : undefined,
                quantity: Math.max(0, Number(item?.quantity) || 0),
                description: String(item?.description || ''),
                unitPrice: Math.max(0, Number(item?.unitPrice) || 0),
                stock: Math.max(0, Number(item?.stock) || 0),
              })),
            }
          : {}),
      }))
    : undefined,
});

