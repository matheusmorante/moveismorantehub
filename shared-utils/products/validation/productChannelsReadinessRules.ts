import { checkProductErpLegibility, hasProductVariationPhotos } from '../core/productErpLegibility';
import { getProductKind } from '../suppliers/productStockOrigin';
import {
  checkEcomLegibility,
  getProductCategoryIds,
} from '../../catalogPublication/catalogPublicationValidation';
import {
  getSaveResultVariations,
  isMultiVariationSaveResultProduct,
  type SaveResultProductLike,
} from './productSaveResultRules';
import {
  buildGlobalErpRequirementItems,
  buildSimpleCatalogItems,
  evaluateVariationChannelsReadiness,
  isOwnProductionProduct,
  normalizeNumericProduct,
} from './channels/channelsReadinessHelpers';
import type {
  BuildProductChannelsReadinessOptions,
  ProductChannelsReadinessSummary,
  VariationChannelsReadiness,
} from './channels/channelsReadinessTypes';

export type {
  BuildProductChannelsReadinessOptions,
  ChannelRequirementCheck,
  ProductChannelsReadinessSummary,
  VariationChannelsReadiness,
} from './channels/channelsReadinessTypes';

/**
 * Consolida a prontidão do cadastro nos canais ERP Interno e Catálogo Digital
 * (visão global para itens simples/1 variação e visão individual por variação
 * para produtos e composições com 2 ou mais variações).
 */
export const buildProductChannelsReadinessSummary = (
  rawProduct: SaveResultProductLike | null | undefined,
  options: BuildProductChannelsReadinessOptions = {}
): ProductChannelsReadinessSummary => {
  const product = normalizeNumericProduct(rawProduct || {});
  const isService =
    options.isService ?? (product.itemType === 'service' || product.item_type === 'service');
  const isSalvado = getProductKind(product) === 'salvado';
  const isStockistOnly = Boolean(options.isStockistOnly);
  const hideCatalogPublicationStatus = Boolean(options.hideCatalogPublicationStatus);
  const showErpChannel = !isSalvado;
  const showCatalogChannel = !isStockistOnly && !hideCatalogPublicationStatus;
  const isMultiVariation = isMultiVariationSaveResultProduct(product);
  const isOwnProduction = isOwnProductionProduct(product);

  const erpGlobal = checkProductErpLegibility(product);
  const hasVariationPhotos = hasProductVariationPhotos(product);
  const erpItems = buildGlobalErpRequirementItems(
    erpGlobal.checks,
    hasVariationPhotos,
    isOwnProduction
  );

  const categoryRequirements = options.categoryRequirements || [];
  const characteristicGroups = options.characteristicGroups;
  const categoryRequirementsVerified = options.categoryRequirementsVerified !== false;
  const catalogEvaluationProduct: SaveResultProductLike = {
    ...product,
    isDraft: false,
    status: product.status === 'draft' ? 'hidden' : product.status,
  };

  const ecomGlobal = checkEcomLegibility(catalogEvaluationProduct, categoryRequirements, {
    characteristicGroups,
    categoryRequirementsVerified,
  });
  const catalogItems = buildSimpleCatalogItems(
    ecomGlobal.checks,
    ecomGlobal.missingCategoryCharacteristics,
    isService
  );

  const usableVariations = getSaveResultVariations(product);
  const variations: VariationChannelsReadiness[] = isMultiVariation
    ? usableVariations.map((variation, index) =>
        evaluateVariationChannelsReadiness({
          product,
          catalogEvaluationProduct,
          variation,
          index,
          erpChecks: erpGlobal.checks,
          isOwnProduction,
          isService,
          categoryRequirements,
          characteristicGroups,
          categoryRequirementsVerified,
        })
      )
    : [];

  const erpReady = isMultiVariation
    ? variations.length > 0 && variations.every((v) => v.erpReady)
    : erpGlobal.isLegible;

  const catalogReady = isMultiVariation
    ? variations.length > 0 && variations.every((v) => v.catalogReady)
    : ecomGlobal.isLegible;

  const hasCategory = getProductCategoryIds(product).length > 0;
  const erpStatusLabel = erpReady ? 'Pronto' : 'Pendente';
  const catalogStatusLabel =
    product.status === 'published'
      ? 'Publicado'
      : hasCategory && catalogReady
        ? 'Pronto'
        : 'Pendente';

  const allChannelsReady =
    (!showErpChannel || erpReady) && (!showCatalogChannel || catalogReady);

  return {
    isMultiVariation,
    isService,
    isSalvado,
    showErpChannel,
    showCatalogChannel,
    erpReady,
    catalogReady,
    erpStatusLabel,
    catalogStatusLabel,
    allChannelsReady,
    erpItems,
    catalogItems,
    variations,
  };
};
