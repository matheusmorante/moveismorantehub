import { checkEcomLegibility } from '../../../catalogPublication/catalogPublicationValidation';
import type {
  CatalogCharacteristicGroup,
  CatalogCharacteristicRequirement,
} from '../../../catalogPublication/types';
import { parseVariationImages } from '../../images/productVariationImages';
import {
  evaluateSaveResultVariationCatalogReadiness,
  getSaveResultVariationKey,
  resolveSaveResultVariationLabel,
  resolveSaveResultVariationPrice,
  type SaveResultProductLike,
  type SaveResultVariationLike,
} from '../productSaveResultRules';
import type {
  ChannelRequirementCheck,
  VariationChannelsReadiness,
} from './channelsReadinessTypes';

const toFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(',', '.');
    if (!cleaned) return undefined;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
};

const normalizeNumericFields = (source: Record<string, any>): Record<string, any> => {
  const unitPrice = toFiniteNumber(source.unitPrice ?? source.unit_price ?? source.price);
  const promoPrice = toFiniteNumber(source.promoPrice ?? source.promo_price);
  const width = toFiniteNumber(source.width ?? source.width_cm);
  const height = toFiniteNumber(source.height ?? source.height_cm);
  const depth = toFiniteNumber(source.depth ?? source.depth_cm);
  return {
    ...source,
    ...(unitPrice !== undefined ? { unitPrice } : {}),
    ...(promoPrice !== undefined ? { promoPrice } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(depth !== undefined ? { depth } : {}),
  };
};

export const normalizeNumericProduct = (product: SaveResultProductLike): SaveResultProductLike => ({
  ...normalizeNumericFields(product),
  unitPrice: toFiniteNumber(product.unitPrice ?? product.unit_price ?? product.price) ?? 0,
  variations: Array.isArray(product.variations)
    ? product.variations.map((v) => normalizeNumericFields(v))
    : product.variations,
});

export const isOwnProductionProduct = (product: SaveResultProductLike): boolean =>
  product.merchandiseOrigin === 'own_production' ||
  product.isOwnProduction === true ||
  product.fiscal?.merchandiseOrigin === 'own_production';

export const buildGlobalErpRequirementItems = (
  erpChecks: Record<string, boolean>,
  hasVariationPhotos: boolean,
  isOwnProduction: boolean
): ChannelRequirementCheck[] => [
  {
    id: 'name',
    label: 'Nome do Produto (Mínimo 2 letras)',
    ready: Boolean(erpChecks.description),
    fieldKey: 'name',
    mobileTab: 'geral',
  },
  {
    id: 'unitPrice',
    label: 'Preço de Venda > R$ 0 (ou Variações)',
    ready: Boolean(erpChecks.unitPrice),
    fieldKey: 'unitPrice',
    mobileTab: 'estoque',
  },
  {
    id: 'categories',
    label: 'Pelo menos 1 Categoria',
    ready: Boolean(erpChecks.categories),
    fieldKey: 'categories',
    mobileTab: 'geral',
  },
  {
    id: 'supplier',
    label: isOwnProduction ? 'Fabricação Própria (Dispensado)' : 'Pelo menos 1 Fornecedor',
    ready: Boolean(erpChecks.supplier),
    fieldKey: 'mainSupplierId',
    mobileTab: 'estoque',
  },
  {
    id: 'origin',
    label: 'Origem do Estoque Convencional',
    ready: Boolean(erpChecks.origin),
    fieldKey: 'productKind',
    mobileTab: 'geral',
  },
  {
    id: 'variationPhotos',
    label: 'Fotos das Variações (mín. 1 vinculada por variação)',
    ready: hasVariationPhotos,
    fieldKey: 'variations',
    mobileTab: 'variacoes',
  },
];

export const buildSimpleCatalogItems = (
  checks: Record<string, boolean>,
  missingCharacteristics: readonly string[],
  isService: boolean
): ChannelRequirementCheck[] => [
  {
    id: 'marketplaceTitle',
    label: 'Nome do Produto',
    ready: Boolean(checks.marketplaceTitle),
    fieldKey: 'name',
    mobileTab: 'geral',
  },
  {
    id: 'descriptionText',
    label: 'Descrição do Produto',
    ready: Boolean(checks.description),
    fieldKey: 'descriptionText',
    mobileTab: 'description',
  },
  {
    id: 'unitPrice',
    label: 'Preço de Venda > R$ 0',
    ready: Boolean(checks.unitPrice),
    fieldKey: 'unitPrice',
    mobileTab: 'estoque',
  },
  {
    id: 'images',
    label: 'Pelo menos 1 Foto principal',
    ready: Boolean(checks.images),
    fieldKey: 'images',
    mobileTab: 'fotos',
  },
  {
    id: 'categories',
    label: 'Pelo menos 1 Categoria',
    ready: Boolean(checks.categories),
    fieldKey: 'categories',
    mobileTab: 'geral',
  },
  ...(!isService
    ? [
        {
          id: 'dimensions',
          label: 'Ao menos uma dimensão ativa; todas as ativas > 0',
          ready: Boolean(checks.dimensions),
          fieldKey: 'dimensions',
          mobileTab: 'technical' as const,
        },
      ]
    : []),
  {
    id: 'categoryCharacteristics',
    label:
      missingCharacteristics.length > 0
        ? `Características obrigatórias (${missingCharacteristics.slice(0, 2).join(', ')}${missingCharacteristics.length > 2 ? '...' : ''})`
        : 'Características obrigatórias da categoria',
    ready: Boolean(checks.categoryCharacteristics),
    fieldKey: 'technical',
    mobileTab: 'technical',
  },
];

const buildVariationCatalogProjection = (
  parent: SaveResultProductLike,
  variation: SaveResultVariationLike,
  index: number
): Record<string, any> => {
  const varImages = parseVariationImages(variation.image_url, variation.images);
  const parentImages = parseVariationImages(parent.image_url, parent.images);
  const usesParentDesc =
    variation.syncDescription !== false && variation.use_parent_description !== false;
  const effectiveDesc = usesParentDesc
    ? (parent.ecommerceDescription || parent.ecommerce_description || parent.description || variation.description)
    : (variation.ecommerceDescription || variation.description || parent.ecommerceDescription || parent.description);

  return {
    ...parent,
    name: resolveSaveResultVariationLabel(parent, variation, index),
    title: resolveSaveResultVariationLabel(parent, variation, index),
    marketplaceTitle: variation.marketplaceTitle || parent.marketplaceTitle,
    description: effectiveDesc,
    ecommerceDescription: effectiveDesc,
    unitPrice: resolveSaveResultVariationPrice(parent, variation),
    promoPrice:
      variation.syncPromoPrice !== false && variation.syncUnitPrice !== false
        ? parent.promoPrice
        : (variation.promoPrice ?? parent.promoPrice),
    width: variation.syncWidth === false ? variation.width : (parent.width ?? variation.width),
    height: variation.syncHeight === false ? variation.height : (parent.height ?? variation.height),
    depth: variation.syncDepth === false ? variation.depth : (parent.depth ?? variation.depth),
    technicalValues: {
      ...(parent.technicalValues || parent.technical_values || {}),
      ...(variation.technicalValues || variation.technical_values || {}),
    },
    images: varImages.length > 0 ? varImages : parentImages,
    hasVariations: false,
    has_variations: false,
    variations: [variation],
    product_variations: [],
    allVariations: [],
  };
};

export const evaluateVariationChannelsReadiness = (params: {
  product: SaveResultProductLike;
  catalogEvaluationProduct: SaveResultProductLike;
  variation: SaveResultVariationLike;
  index: number;
  erpChecks: Record<string, boolean>;
  isOwnProduction: boolean;
  isService: boolean;
  categoryRequirements: readonly CatalogCharacteristicRequirement[];
  characteristicGroups?: readonly CatalogCharacteristicGroup[];
  categoryRequirementsVerified: boolean;
}): VariationChannelsReadiness => {
  const {
    product,
    catalogEvaluationProduct,
    variation,
    index,
    erpChecks,
    isOwnProduction,
    isService,
    categoryRequirements,
    characteristicGroups,
    categoryRequirementsVerified,
  } = params;

  const key = getSaveResultVariationKey(variation, index);
  const label = resolveSaveResultVariationLabel(product, variation, index);
  const varPrice = resolveSaveResultVariationPrice(product, variation);
  const hasVarOwnPhoto = parseVariationImages(variation.image_url, variation.images).length > 0;
  const hasValidVarName = label.trim().length >= 2 && Boolean(erpChecks.description);
  const hasValidVarPrice = varPrice > 0;

  const varErpItems: ChannelRequirementCheck[] = [
    { id: 'name', label: 'Nome do Produto e Variação', ready: hasValidVarName, fieldKey: 'variations', mobileTab: 'variacoes' },
    { id: 'unitPrice', label: 'Preço da Variação > R$ 0', ready: hasValidVarPrice, fieldKey: 'variations', mobileTab: 'variacoes' },
    { id: 'categories', label: 'Pelo menos 1 Categoria', ready: Boolean(erpChecks.categories), fieldKey: 'categories', mobileTab: 'geral' },
    { id: 'supplier', label: isOwnProduction ? 'Fabricação Própria (Dispensado)' : 'Fornecedor Principal', ready: Boolean(erpChecks.supplier), fieldKey: 'mainSupplierId', mobileTab: 'estoque' },
    { id: 'origin', label: 'Origem do Estoque Convencional', ready: Boolean(erpChecks.origin), fieldKey: 'productKind', mobileTab: 'geral' },
    { id: 'variationPhotos', label: 'Foto própria vinculada à variação', ready: hasVarOwnPhoto, fieldKey: 'variations', mobileTab: 'variacoes' },
  ];

  const erpReady =
    hasValidVarName &&
    hasValidVarPrice &&
    Boolean(erpChecks.categories) &&
    Boolean(erpChecks.supplier) &&
    Boolean(erpChecks.origin);

  const varProjection = buildVariationCatalogProjection(catalogEvaluationProduct, variation, index);
  const ecomVar = checkEcomLegibility(varProjection, categoryRequirements, {
    characteristicGroups,
    categoryRequirementsVerified,
  });
  const publicationCheck = evaluateSaveResultVariationCatalogReadiness(
    catalogEvaluationProduct,
    variation,
    categoryRequirements,
    { characteristicGroups, categoryRequirementsVerified }
  );
  const varCatalogItems = buildSimpleCatalogItems(
    { ...ecomVar.checks, unitPrice: varPrice > 0 },
    ecomVar.missingCategoryCharacteristics,
    isService
  ).map((item) =>
    item.id === 'unitPrice' || item.id === 'images'
      ? { ...item, fieldKey: 'variations', mobileTab: 'variacoes' as const }
      : item
  );

  return {
    key,
    label,
    sku: String(variation.sku || ''),
    erpReady,
    catalogReady: publicationCheck.isValid && ecomVar.isLegible && varPrice > 0,
    erpItems: varErpItems,
    catalogItems: varCatalogItems,
    missingCatalogCharacteristics: ecomVar.missingCategoryCharacteristics,
  };
};
