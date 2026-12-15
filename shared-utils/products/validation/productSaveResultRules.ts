export type {
  SaveResultCatalogStatus,
  SaveResultProductLike,
  SaveResultVariationCatalogReadiness,
  SaveResultVariationLike,
  SavedProductSchemaInput,
} from './saveResult/saveResultTypes';

export {
  getSaveResultVariationKey,
  getSaveResultVariations,
  isActiveSaveResultVariation,
  isMultiVariationSaveResultProduct,
  isSaveResultVariationCatalogPublished,
  isSaveResultVariationErpActive,
  matchesSaveResultVariation,
  resolveSaveResultVariationLabel,
  resolveSaveResultVariationPrice,
} from './saveResult/saveResultVariationSelectors';

export {
  applyProductCatalogStatusChange,
  applyProductErpActiveChange,
  applyVariationCatalogStatusChange,
  applyVariationErpActiveChange,
} from './saveResult/saveResultStatusMutations';

export {
  buildSavedProductSchemaInput,
  evaluateSaveResultVariationCatalogReadiness,
  extractCatalogReadinessMissingItems,
} from './saveResult/saveResultSchemaNormalization';
