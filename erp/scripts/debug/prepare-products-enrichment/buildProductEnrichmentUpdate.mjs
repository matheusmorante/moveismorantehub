import {
  extractBrand,
  extractDimensions,
  extractDoorType,
  extractDoors,
  extractDrawers,
  extractMirror,
  extractModel,
  extractSlideType,
  extractStructure,
} from './productAttributeExtractors.mjs';

const OPTIONAL_TECH_FIELDS = [
  ['espessura', 'Espessura do MDF/MDP'],
  ['cabideiro', 'Material do cabideiro'],
  ['puxadores', 'Material dos puxadores'],
  ['pes', 'Material dos pés'],
  ['pesRegulaveis', 'Pés reguláveis'],
  ['acabamento', 'Acabamento'],
  ['tampo', 'Acompanha tampo'],
  ['pia', 'Acompanha pia / cuba'],
];

function validExistingValue(value) {
  return value && value !== 'Não se aplica' ? value : null;
}

function validDimensionValue(value) {
  return value && value !== '0' ? value : null;
}

function buildVariationColorUpdates(product) {
  const variationSqls = [];
  for (const v of product.variations) {
    const currentAttrs = v.attributes || {};
    if (currentAttrs.Cor) continue;

    let color = null;
    const vName = v.name || '';
    if (vName.includes(product.name)) {
      color = vName.replace(product.name, '').trim();
    } else {
      const parts = vName.split(' ');
      const lastPart = parts[parts.length - 1];
      if (lastPart.includes('/') || parts.length > 2) {
        color = parts.slice(-2).join(' ');
      }
    }
    if (color) {
      color = color.replace(/^[-\s]+/, '').trim();
      variationSqls.push({
        id: v.id,
        name: v.name,
        color,
        attributes: { ...currentAttrs, Cor: color },
      });
    }
  }
  return variationSqls;
}

/** Constrói o pacote de atualizações técnicas e de variações para um produto. */
export function buildProductEnrichmentUpdate(product, manualOverrides) {
  const override = manualOverrides[product.id] || {};
  const currentTv = product.techVals || {};

  const doors = override.portas || currentTv['Quantidade de portas'] || extractDoors(product);
  const drawers =
    override.gavetas || currentTv['Quantidade de gavetas'] || extractDrawers(product) || '0 gavetas';
  const dims = extractDimensions(product);
  const brand = override.marca || validExistingValue(currentTv['Marca']) || extractBrand(product);
  const model = override.modelo || validExistingValue(currentTv['Modelo']) || extractModel(product);
  const structure =
    override.estrutura || validExistingValue(currentTv['Material da estrutura']) || extractStructure(product);
  const doorType =
    override.tipoPortas || validExistingValue(currentTv['Tipo de portas']) || extractDoorType(product);
  const slideType =
    override.corredica || validExistingValue(currentTv['Tipo/material da corrediça']) || extractSlideType(product);
  const existingMirror = currentTv['Possui espelho?'] ?? currentTv['Possui espelho'];
  const needsMirror =
    product.categoryNames.includes('Guarda-Roupas') || product.categoryNames.includes('Cômodas');
  const mirror =
    override.espelho || validExistingValue(existingMirror) || (needsMirror ? extractMirror(product) : null);

  const altura =
    override.altura || validDimensionValue(currentTv['Altura']) || dims.altura || validDimensionValue(product.height);
  const largura =
    override.largura || validDimensionValue(currentTv['Largura']) || dims.largura || validDimensionValue(product.width);
  const profundidade =
    override.profundidade ||
    validDimensionValue(currentTv['Profundidade']) ||
    dims.profundidade ||
    validDimensionValue(product.depth);

  const newTv = {
    ...currentTv,
    'Cor': currentTv['Cor'] ?? null,
    'Marca': brand,
    'Modelo': model,
    'Altura': String(altura || ''),
    'Largura': String(largura || ''),
    'Profundidade': String(profundidade || ''),
    'Material da estrutura': structure,
    'Tipo de portas': doors === '0 portas' ? null : doorType,
    'Quantidade de portas': doors,
    'Quantidade de gavetas': drawers,
    'Tipo/material da corrediça': drawers === '0 gavetas' ? null : slideType,
  };

  if (mirror) newTv['Possui espelho?'] = mirror;
  if (override.peso || (currentTv['Peso'] && currentTv['Peso'] !== 0)) {
    newTv['Peso'] = override.peso || currentTv['Peso'];
  }
  for (const [overrideKey, label] of OPTIONAL_TECH_FIELDS) {
    if (override[overrideKey] || currentTv[label]) {
      newTv[label] = override[overrideKey] || currentTv[label];
    }
  }

  for (const key of Object.keys(newTv)) {
    if (newTv[key] === 'Não se aplica' || (newTv[key] === null && key !== 'Cor')) {
      delete newTv[key];
    }
  }

  return {
    productId: product.id,
    productName: product.name,
    targetCategoryId: override.targetCategoryId,
    removeCategoryIds: override.removeCategoryIds,
    newTv,
    variationSqls: buildVariationColorUpdates(product),
  };
}
