/**
 * productCharacteristics.ts
 *
 * Fachada canônica de domínio para gestão, validação, serialização e agrupamento
 * de características e especificações técnicas de produtos no aplicativo mobile.
 */

export * from '../productCharacteristicDefinitions';
export * from '../productCharacteristicValues';
export {
  isConfiguredProductTechnicalDependencySatisfied,
  isConfiguredFamilyProductTechnicalDependencySatisfied,
  getProductTechnicalDependencyChain,
} from '../productCharacteristicDependencyResolution';
export { isWeightCharacteristicName } from '../../../../../../shared-utils/productTechnicalFieldRules';
export {
  getMissingRequiredCharacteristics,
  getMissingRequiredDimensions,
  getTechnicalValue,
} from '../productCharacteristicValidation';
export {
  normalizeName,
  getProductCharacteristicAttributes,
  getMobileVariationColorSummary,
  upsertProductCharacteristicAttribute,
  removeProductCharacteristicAttribute,
} from '../productCharacteristicAttributes';
export { getDimensionSortRank, groupProductTechnicalFields } from '../productCharacteristicGrouping';
export { getMobileProductTechnicalSearchMatches } from '../productCharacteristicSearch';
export {
  isDepthCharacteristic,
  isLengthCharacteristic,
  isHeightCharacteristic,
  isWidthCharacteristic,
  isThicknessCharacteristic,
  getProductTechnicalFieldDisplayName,
  isProductTechnicalFieldApplicableByCategory,
  isExcludedProductTechnicalField,
  isMattressCategory,
  isRequiredCharacteristicName,
  isProductTechnicalFieldRequired,
  isProductTechnicalFieldRequiredForCatalog,
  hasTechnicalValue,
  isDependentProductTechnicalFieldActive,
  getDisplayedOptionalProductTechnicalFields,
} from './productCharacteristicPredicates';
export {
  resolveActiveDepthOrLengthField,
  getApplicableProductTechnicalFields,
} from './productCharacteristicApplicability';
