import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import {
  computeVariationName,
  getVariationAttributeValuesInNameOrder,
  getVariationNameAttributes,
} from '@/pages/utils/productService/productVariationDefaults';
import { getSimpleProductVariationTechnicalValues } from '../../../../../../../../shared-utils/simpleProductVariationTechnicalValues';

/** Compara valores rasos ou aninhados (arrays e dicionários de atributos) sem alocar JSON strings na RAM. */
export function areSyncValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    for (let i = 0; i < left.length; i++) {
      if (!areSyncValuesEqual(left[i], right[i])) return false;
    }
    return true;
  }

  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);

  for (let i = 0; i < leftKeys.length; i++) {
    const key = leftKeys[i];
    if (leftRecord[key] === undefined && rightRecord[key] === undefined) continue;
    if (!areSyncValuesEqual(leftRecord[key], rightRecord[key])) return false;
  }
  for (let i = 0; i < rightKeys.length; i++) {
    const key = rightKeys[i];
    if (rightRecord[key] !== undefined && !(key in leftRecord)) return false;
  }
  return true;
}

const normalizeNamePart = (value: string): string =>
  value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

const extractVariationNameSuffix = (currentName: string, prefixName: string): string =>
  currentName.toLocaleLowerCase('pt-BR').startsWith(prefixName.toLocaleLowerCase('pt-BR'))
    ? currentName.slice(prefixName.length).replace(/^[\s\-–—_:]+/u, '').trim()
    : '';

function resolveDerivedVariationName(
  variation: Variation,
  parentName: string,
  previousParentName: string,
  parentNameChanged: boolean
): string {
  const currentName = String(variation.name || '').trim();
  const variationNameAttributes = getVariationNameAttributes(variation.attributes || []);
  const currentNameSuffix = extractVariationNameSuffix(currentName, parentName);
  const inheritsPreviousParentName =
    parentNameChanged &&
    currentName.toLocaleLowerCase('pt-BR').startsWith(previousParentName.toLocaleLowerCase('pt-BR'));
  const previousParentNameSuffix = inheritsPreviousParentName
    ? extractVariationNameSuffix(currentName, previousParentName)
    : currentNameSuffix;
  const variationName = inheritsPreviousParentName
    ? [parentName, previousParentNameSuffix].filter(Boolean).join(' ')
    : computeVariationName(parentName, variationNameAttributes);

  const defaultName = computeVariationName(parentName, []);
  const nameFromVariationAttributes = computeVariationName(parentName, variation.attributes || []);
  const attributeNameSuffix = getVariationAttributeValuesInNameOrder(variation.attributes || []).join(' ');

  const nameIsGenerated =
    inheritsPreviousParentName ||
    !variation.name ||
    variation.name === 'Variação' ||
    variation.name === defaultName ||
    variation.name === nameFromVariationAttributes ||
    normalizeNamePart(currentNameSuffix) === normalizeNamePart(attributeNameSuffix);

  return nameIsGenerated ? variationName : variation.name;
}

/**
 * Propaga campos herdados do produto pai para cada variação sem serializações JSON custosas.
 */
export function computeSynchronizedParentVariations(params: {
  formData: Partial<Product>;
  parentName: string;
  previousParentName: string;
  parentNameChanged: boolean;
}): Variation[] | null {
  const { formData, parentName, previousParentName, parentNameChanged } = params;
  const currentVariations = formData.variations;
  if (!currentVariations?.length) return null;

  let anyUpdated = false;
  const nextVariations = currentVariations.map((variation) => {
    let updated = false;
    let nextVariation: Variation | null = null;
    const ensureMutable = (): Variation => {
      if (!nextVariation) nextVariation = { ...variation };
      updated = true;
      anyUpdated = true;
      return nextVariation;
    };

    const inherit = <K extends keyof Variation>(field: K, enabled: boolean, value: Variation[K]) => {
      if (enabled && variation[field] !== value) {
        ensureMutable()[field] = value;
      }
    };

    const nextUnitPrice = formData.unitPrice || 0;
    if (variation.syncUnitPrice && variation.unitPrice !== nextUnitPrice) {
      ensureMutable().unitPrice = nextUnitPrice;
    }
    const nextCostPrice = formData.costPrice || 0;
    if (variation.syncCostPrice && variation.costPrice !== nextCostPrice) {
      ensureMutable().costPrice = nextCostPrice;
    }
    if (variation.syncPromoPrice !== false && variation.promoPrice !== formData.promoPrice) {
      ensureMutable().promoPrice = formData.promoPrice;
    }

    const derivedName = resolveDerivedVariationName(
      variation,
      parentName,
      previousParentName,
      parentNameChanged
    );
    if (variation.name !== derivedName) {
      ensureMutable().name = derivedName;
    }

    inherit('description', Boolean(variation.syncDescription), formData.description);
    inherit('width', Boolean(variation.syncWidth), formData.width);
    inherit('height', Boolean(variation.syncHeight), formData.height);
    inherit('depth', Boolean(variation.syncDepth), formData.depth);
    inherit('weight', Boolean(variation.syncWeight), formData.weight);
    inherit('condition', Boolean(variation.syncCondition), formData.condition);

    if (variation.syncFiscal && !areSyncValuesEqual(variation.fiscal || {}, formData.fiscal || {})) {
      ensureMutable().fiscal = formData.fiscal ? { ...formData.fiscal } : undefined;
    }

    return updated && nextVariation ? nextVariation : variation;
  });

  return anyUpdated ? nextVariations : null;
}

/**
 * Monta patch de campos herdados pelo item único de um produto simples em criação,
 * evitando alocar novos objetos/arrays quando todos os valores já coincidem.
 */
export function buildSimpleVariationInheritedPatch(
  formData: Partial<Product>,
  variation: Variation
): Partial<Variation> | null {
  const parentName = formData.name || formData.title || formData.description || '';
  const targetTitle = formData.title || formData.name || '';
  const targetMarketplaceTitle = formData.marketplaceTitle || formData.title || formData.name || '';
  const targetFiscal = formData.fiscal || undefined;
  const targetImages = formData.images || [];
  const targetTechnicalValues = getSimpleProductVariationTechnicalValues({
    hasVariations: Boolean(formData.hasVariations),
    variationCount: formData.variations?.length || 0,
    parentTechnicalValues: formData.technicalValues,
    currentVariationTechnicalValues: variation.technicalValues,
  });

  const scalars: Array<[keyof Variation, unknown]> = [
    ['name', parentName],
    ['title', targetTitle],
    ['marketplaceTitle', targetMarketplaceTitle],
    ['barcode', formData.barcode || ''],
    ['stock', Number(formData.stock || 0)],
    ['unitPrice', Number(formData.unitPrice || 0)],
    ['promoPrice', Number(formData.promoPrice || 0)],
    ['costPrice', Number(formData.costPrice || 0)],
    ['condition', formData.condition || 'novo'],
    ['description', formData.description || ''],
    ['width', Number(formData.width || 0)],
    ['height', Number(formData.height || 0)],
    ['depth', Number(formData.depth || 0)],
    ['weight', Number(formData.weight || 0)],
    ['ipiPercent', Number(formData.ipiPercent || 0)],
    ['ipiType', formData.ipiType || 'percentage'],
    ['freightCost', Number(formData.freightCost || 0)],
    ['freightType', formData.freightType || 'fixed'],
    ['finalPurchasePrice', Number(formData.finalPurchasePrice || 0)],
    ['minStock', Number(formData.minStock || 0)],
    ['leadTime', Number(formData.leadTime || 0)],
    ['avgMonthlySales', Number(formData.avgMonthlySales || 0)],
    ['classification', formData.classification],
  ];

  const changed =
    scalars.some(([field, value]) => !Object.is(variation[field], value)) ||
    !areSyncValuesEqual(variation.fiscal, targetFiscal) ||
    !areSyncValuesEqual(variation.technicalValues, targetTechnicalValues) ||
    (Array.isArray(variation.attributes) ? variation.attributes.length > 0 : Boolean(variation.attributes)) ||
    !areSyncValuesEqual(variation.images, targetImages);

  if (!changed) return null;

  const patch: Partial<Variation> = {
    fiscal: targetFiscal ? { ...targetFiscal } : undefined,
    technicalValues: targetTechnicalValues,
    attributes: [],
    images: [...targetImages],
  };
  for (const [field, value] of scalars) {
    (patch as Record<string, unknown>)[field] = value;
  }
  return patch;
}
