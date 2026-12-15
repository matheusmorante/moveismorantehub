import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';

/**
 * Escreve JSON canônico em buffer de texto sem alocar objetos intermediários por `Object.fromEntries`,
 * reduzindo pressão de memória e GC em verificações frequentes do formulário.
 */
const appendCanonicalJson = (value: unknown, out: string[]): void => {
  if (value === null || value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    out.push('null');
    return;
  }
  if (typeof value !== 'object') {
    out.push(JSON.stringify(value));
    return;
  }
  if (Array.isArray(value)) {
    out.push('[');
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out.push(',');
      appendCanonicalJson(value[i], out);
    }
    out.push(']');
    return;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  out.push('{');
  let wroteEntry = false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const nested = record[key];
    if (nested === undefined || typeof nested === 'function' || typeof nested === 'symbol') {
      continue;
    }
    if (wroteEntry) out.push(',');
    out.push(JSON.stringify(key), ':');
    appendCanonicalJson(nested, out);
    wroteEntry = true;
  }
  out.push('}');
};

/** Serializa o estado relevante do formulário de produto para detecção determinística de alterações. */
export const serializeProductFormForDirtyCheck = (data: Partial<Product>): string => {
  const trackedData: Partial<Product> = { ...data };
  delete trackedData.availableEnvironments;
  delete trackedData.finalPurchasePrice;
  if (data.id) delete trackedData.stock;

  if (data.hasVariations && data.variations?.length) {
    const colorSet = new Set<string>();
    for (const variation of data.variations) {
      for (const attribute of variation.attributes || []) {
        if (
          attribute.name?.trim().toLocaleUpperCase('pt-BR') === 'COR' &&
          typeof attribute.value === 'string' &&
          attribute.value.trim()
        ) {
          colorSet.add(attribute.value.trim().toLocaleUpperCase('pt-BR'));
        }
      }
    }
    if (colorSet.size > 0) trackedData.colors = Array.from(colorSet).join(' / ');
  }

  if (data.variations) {
    trackedData.variations = data.variations.map((variation) => {
      const trackedVariation: Partial<Variation> = { ...variation };
      if (data.id) delete trackedVariation.stock;
      if (variation.syncUnitPrice) trackedVariation.unitPrice = 0;
      if (variation.syncCostPrice) trackedVariation.costPrice = 0;
      if (variation.syncPromoPrice !== false) trackedVariation.promoPrice = 0;
      if (variation.syncDescription) trackedVariation.description = '';
      if (variation.syncWidth) trackedVariation.width = 0;
      if (variation.syncHeight) trackedVariation.height = 0;
      if (variation.syncDepth) trackedVariation.depth = 0;
      if (variation.syncWeight) trackedVariation.weight = 0;
      if (variation.syncCondition) trackedVariation.condition = '';
      if (variation.syncFiscal) {
        trackedVariation.fiscal =
          variation.syncNcm === false && variation.fiscal
            ? { ncm: variation.fiscal.ncm }
            : undefined;
      }
      return trackedVariation as Variation;
    });
  }

  const parts: string[] = [];
  appendCanonicalJson(trackedData, parts);
  return parts.join('');
};
