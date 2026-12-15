import { isCatalogCoreRequiredCharacteristicName } from '../../../../../../shared-utils/catalogPublication/characteristicValues';
import { isCatalogNeverRequiredCharacteristicName } from '../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isProductTechnicalAttributeRequiredByCategories } from '../../../../../../shared-utils/productCategoryRequiredAttributes';
import { isDiningSetCategoryName } from '../../../../../../shared-utils/productCategoryResolution';
import {
  isOptionalCharacteristicAddedByDefault,
  resolveProductCharacteristicApplication,
} from '../../../../../../shared-utils/productCharacteristicApplications';
import {
  getCharacteristicDependencyState,
  isCharacteristicDependent,
  isDependentCharacteristicVisible,
} from '../../../../../../shared-utils/productCharacteristicDependencies';
import {
  isChairWeightCapacityCharacteristic,
  isShelfWeightCapacityCharacteristic,
  isWeightCapacityCharacteristic,
} from '../../../../../../shared-utils/productTechnicalFieldRules';
import {
  DRESSER_OR_WARDROBE_REQUIRED_CHARACTERISTIC_NAMES,
  getTechnicalFieldDisplayName,
  isCanonicalSofaRequiredCharacteristic,
  isDedicatedChairCountCharacteristic,
  isDresserOrWardrobeCategoryName,
  isDresserOrWardrobeRequiredCharacteristic,
  isSofaCategoryName,
  isSofaPillowsCharacteristic,
  isSofaRequiredCharacteristic,
} from '../../../../../../shared-utils/productTechnicalFieldScope';
import { getProductTechnicalValueCandidateKeys } from '../../../../../../shared-utils/productTechnicalValueAliases';
import { normalizeName } from '../productCharacteristicAttributes';
import {
  GLOBAL_REQUIRED_ATTRIBUTE_NAMES,
  MATTRESS_CATEGORY_ID,
  type ProductTechnicalField,
} from '../productCharacteristicDefinitions';
import { getTechnicalValue } from '../productCharacteristicValidation';
import { isMobileVariableTechnicalField } from '../productCharacteristicValues';

export const isDepthCharacteristic = (name: string): boolean => {
  const norm = normalizeName(name);
  return (
    norm === 'profundidade' ||
    norm === 'profundidade total' ||
    norm === 'profundidade do tampo da mesa'
  );
};

export const isLengthCharacteristic = (name: string): boolean => {
  const norm = normalizeName(name);
  return norm === 'comprimento' || norm === 'comprimento total';
};

export const isHeightCharacteristic = (name: string): boolean => {
  const norm = normalizeName(name);
  return norm === 'altura' || norm === 'altura total';
};

export const isWidthCharacteristic = (name: string): boolean => {
  const norm = normalizeName(name);
  return norm === 'largura' || norm === 'largura total' || norm === 'largura do tampo da mesa';
};

export const isThicknessCharacteristic = (name: string): boolean => {
  const norm = normalizeName(name);
  return (
    norm === 'espessura' ||
    norm === 'espessura do colchão' ||
    norm === 'espessura do tampo' ||
    norm === 'espessura do tampo da mesa'
  );
};

export const getProductTechnicalFieldDisplayName = (name: string): string =>
  isShelfWeightCapacityCharacteristic(name)
    ? 'Peso suportado por prateleira'
    : getTechnicalFieldDisplayName(name);

const isChairCategoryName = (name: string): boolean => {
  const normalized = String(name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
  return /(?:^|[^a-z0-9])cadeiras?(?=$|[^a-z0-9])/i.test(normalized);
};

export const isProductTechnicalFieldApplicableByCategory = (
  field: ProductTechnicalField,
  categoryIds: readonly string[] = [],
  categoryName = ''
): boolean => {
  if (!isChairWeightCapacityCharacteristic(field.name)) return true;
  if (isChairCategoryName(categoryName)) return true;
  const selectedCategoryIds = new Set(categoryIds.map(String));
  return Boolean(field.categoryIds?.some((id) => selectedCategoryIds.has(String(id))));
};

/** Esconde aliases legados isolados; os nomes canônicos de sofá entram pelo escopo da categoria. */
export const isExcludedProductTechnicalField = (name: string): boolean => {
  if (/^(?:linha|modelo)$/i.test(String(name || '').trim())) return true;
  if (!isSofaRequiredCharacteristic(name)) return false;
  return !isCanonicalSofaRequiredCharacteristic(name);
};

export const isMattressCategory = (
  categoryIds: readonly string[] = [],
  allFields?: readonly ProductTechnicalField[]
): boolean => {
  if (categoryIds.map(String).includes(MATTRESS_CATEGORY_ID)) return true;
  if (allFields) {
    const espessuraField = allFields.find(
      (f) => normalizeName(f.name) === 'espessura do colchão'
    );
    if (espessuraField?.categoryIds?.some((cid) => categoryIds.map(String).includes(String(cid)))) {
      return true;
    }
  }
  return false;
};

export const isRequiredCharacteristicName = (name: string): boolean => {
  if (isCatalogNeverRequiredCharacteristicName(name)) return false;
  if (isCatalogCoreRequiredCharacteristicName(name)) return false;
  const normalized = normalizeName(name);
  if (isLengthCharacteristic(name)) return true;
  if (
    normalized === 'modelo/linha' ||
    normalized === 'modelo / linha' ||
    normalized === 'linha/modelo' ||
    normalized === 'linha / modelo'
  ) {
    return true;
  }
  return GLOBAL_REQUIRED_ATTRIBUTE_NAMES.some(
    (requiredName) => normalizeName(requiredName) === normalized
  );
};

export const isProductTechnicalFieldRequired = (
  field: ProductTechnicalField,
  categoryIds: readonly string[] = [],
  categoryName = ''
): boolean => {
  if (isDedicatedChairCountCharacteristic(field.name) && !isDiningSetCategoryName(categoryName)) {
    return false;
  }
  if (isSofaCategoryName(categoryName) && isSofaPillowsCharacteristic(field.name)) return false;
  if (isSofaCategoryName(categoryName) && isSofaRequiredCharacteristic(field.name)) return false;
  if (isDresserOrWardrobeCategoryName(categoryName) && isDresserOrWardrobeRequiredCharacteristic(field.name)) {
    return true;
  }
  if (isCatalogNeverRequiredCharacteristicName(field.name)) return false;
  if (isCatalogCoreRequiredCharacteristicName(field.name)) return false;
  if (isWeightCapacityCharacteristic(field.name)) return false;
  if (Array.isArray(field.categoryApplications)) return field.isRequiredForProduct === true;
  return (
    (field.isRequiredForProduct ?? field.isRequired) === true ||
    isRequiredCharacteristicName(field.name)
  );
};

export const isProductTechnicalFieldRequiredForCatalog = (
  field: ProductTechnicalField,
  categoryIds: readonly string[] = [],
  categoryName = ''
): boolean =>
  !isCatalogNeverRequiredCharacteristicName(field.name) &&
  !isWeightCapacityCharacteristic(field.name) &&
  (isCatalogCoreRequiredCharacteristicName(field.name) ||
    (isSofaCategoryName(categoryName) && isSofaRequiredCharacteristic(field.name)) ||
    field.isRequiredForCatalog === true ||
    resolveProductCharacteristicApplication(field, categoryIds) === 'required' ||
    field.requiredForCategory === true ||
    isProductTechnicalAttributeRequiredByCategories(field.requiredCategoryIds, categoryIds));

export const hasTechnicalValue = (values: Record<string, unknown> = {}, name: string) => {
  const candidates = new Set(
    getProductTechnicalValueCandidateKeys(name).map((candidate) => normalizeName(candidate))
  );
  return Object.keys(values).some((key) => candidates.has(normalizeName(key)));
};

/** Visibilidade de uma característica dependente opcional, equivalente ao ERP. */
export const isDependentProductTechnicalFieldActive = (
  fieldName: string,
  allFields: readonly Pick<ProductTechnicalField, 'name'>[],
  technicalValues: Record<string, unknown>,
  variableFieldNames: readonly string[] = []
): boolean => {
  const dependency = getCharacteristicDependencyState(fieldName, technicalValues);
  if (!dependency.isDependent || !dependency.masterFieldLabel) return false;

  const normalizedMasterName = normalizeName(dependency.masterFieldLabel);
  const masterField = allFields.find(
    (field) => normalizeName(field.name) === normalizedMasterName
  );
  const masterValue = masterField
    ? getTechnicalValue(technicalValues, masterField.name)
    : undefined;

  return isDependentCharacteristicVisible(dependency, {
    masterFieldExists: Boolean(masterField),
    masterIsVariable: masterField
      ? isMobileVariableTechnicalField(masterField.name, variableFieldNames)
      : false,
    masterIsSelected: masterValue !== undefined && masterValue !== null,
  });
};

export const getDisplayedOptionalProductTechnicalFields = (
  optionalFields: readonly ProductTechnicalField[],
  allFields: readonly Pick<ProductTechnicalField, 'name'>[],
  technicalValues: Record<string, unknown>,
  dependencyValues: Record<string, unknown> = technicalValues,
  variableFieldNames: readonly string[] = [],
  manualFieldNames: readonly string[] = [],
  categoryIds: readonly string[] = []
): ProductTechnicalField[] =>
  optionalFields.filter((field) => {
    if (manualFieldNames.some((name) => normalizeName(name) === normalizeName(field.name))) {
      return true;
    }
    if (isCharacteristicDependent(field.name)) {
      return isDependentProductTechnicalFieldActive(
        field.name,
        allFields,
        dependencyValues,
        variableFieldNames
      );
    }

    if (isOptionalCharacteristicAddedByDefault(field, categoryIds)) return true;

    if (!hasTechnicalValue(technicalValues, field.name)) return false;
    const value = String(getTechnicalValue(technicalValues, field.name) ?? '')
      .trim()
      .toLocaleLowerCase('pt-BR');
    return !['não se aplica', 'nao se aplica', 'n/a'].includes(value);
  });

export { DRESSER_OR_WARDROBE_REQUIRED_CHARACTERISTIC_NAMES };
