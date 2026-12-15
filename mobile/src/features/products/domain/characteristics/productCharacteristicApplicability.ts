import { isCatalogCoreRequiredCharacteristicName } from '../../../../../../shared-utils/catalogPublication/characteristicValues';
import { isCatalogNeverRequiredCharacteristicName } from '../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isProductTechnicalAttributeRequiredByCategories } from '../../../../../../shared-utils/productCategoryRequiredAttributes';
import { isDiningSetCategoryName } from '../../../../../../shared-utils/productCategoryResolution';
import { resolveProductCharacteristicApplication } from '../../../../../../shared-utils/productCharacteristicApplications';
import { isCharacteristicDependent } from '../../../../../../shared-utils/productCharacteristicDependencies';
import {
  isConcretadaCharacteristic,
  isHasInoxBowlCharacteristic,
  isSinkCategory,
  isSinkMaterialCharacteristic,
  isStructureMaterialCharacteristic,
} from '../../../../../../shared-utils/productSinkCategoryRules';
import {
  isShelfWeightCapacityCharacteristic,
  isWeightCapacityCharacteristic,
  isWeightCharacteristicName,
} from '../../../../../../shared-utils/productTechnicalFieldRules';
import {
  DRESSER_OR_WARDROBE_REQUIRED_CHARACTERISTIC_NAMES,
  isDedicatedChairCountCharacteristic,
  isDresserDoorQuantityCharacteristic,
  isDresserDrawerQuantityCharacteristic,
  isDresserOrWardrobeCategoryName,
  isDresserOrWardrobeRequiredCharacteristic,
  isSofaCategoryName,
  isSofaRecliningCharacteristic,
  isSofaRequiredCharacteristic,
  isSofaRetractableCharacteristic,
  SOFA_REQUIRED_CHARACTERISTIC_NAMES,
} from '../../../../../../shared-utils/productTechnicalFieldScope';
import { deduplicateProductTechnicalValueAliasFields } from '../../../../../../shared-utils/productTechnicalValueAliases';
import { normalizeName } from '../productCharacteristicAttributes';
import type { ProductTechnicalField } from '../productCharacteristicDefinitions';
import { getTechnicalValue } from '../productCharacteristicValidation';
import {
  hasTechnicalValue,
  isDepthCharacteristic,
  isExcludedProductTechnicalField,
  isLengthCharacteristic,
  isProductTechnicalFieldApplicableByCategory,
  isProductTechnicalFieldRequired,
  isProductTechnicalFieldRequiredForCatalog,
} from './productCharacteristicPredicates';

/** Resolve a exclusividade mútua entre Profundidade e Comprimento. */
export const resolveActiveDepthOrLengthField = (
  depthField: ProductTechnicalField,
  lengthField: ProductTechnicalField,
  values: Record<string, unknown>,
  manualNames: ReadonlySet<string>
): string => {
  const depthValue = String(getTechnicalValue(values, depthField.name) ?? '').trim();
  const lengthValue = String(getTechnicalValue(values, lengthField.name) ?? '').trim();

  if (
    manualNames.has(normalizeName(lengthField.name)) &&
    !manualNames.has(normalizeName(depthField.name))
  ) {
    return normalizeName(lengthField.name);
  }
  if (
    manualNames.has(normalizeName(depthField.name)) &&
    !manualNames.has(normalizeName(lengthField.name))
  ) {
    return normalizeName(depthField.name);
  }
  if (lengthValue && !depthValue) return normalizeName(lengthField.name);
  if (depthValue && !lengthValue) return normalizeName(depthField.name);
  if (hasTechnicalValue(values, lengthField.name) && !hasTechnicalValue(values, depthField.name)) {
    return normalizeName(lengthField.name);
  }
  return normalizeName(depthField.name);
};

/** Mantém a mesma seleção de campos do ERP e a exclusividade Profundidade/Comprimento. */
export const getApplicableProductTechnicalFields = <T extends ProductTechnicalField>(
  allFields: readonly T[] = [],
  categoryIds: readonly string[] = [],
  values: Record<string, unknown> = {},
  manuallyAddedFieldNames: readonly string[] = [],
  categoryName = ''
): T[] => {
  const safeFields = Array.isArray(allFields) ? allFields : [];
  const activeCategories = new Set(categoryIds.map(String));
  const manualNames = new Set(manuallyAddedFieldNames.map(normalizeName));
  const isSink = isSinkCategory(categoryIds, safeFields);
  const isDresserOrWardrobeCategorySelected = isDresserOrWardrobeCategoryName(categoryName);
  const isDiningSetCategorySelected = isDiningSetCategoryName(categoryName);

  let applicable = safeFields.filter((field) => {
    if (isDedicatedChairCountCharacteristic(field.name) && !isDiningSetCategorySelected) return false;
    if (isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name)) {
      return false;
    }
    if (isSofaCategoryName(categoryName) && isSofaRequiredCharacteristic(field.name)) return false;
    const hasCatalogCategoryRequirement =
      !isCatalogNeverRequiredCharacteristicName(field.name) &&
      isProductTechnicalAttributeRequiredByCategories(field.requiredCategoryIds, categoryIds);
    if (hasCatalogCategoryRequirement) return true;
    if (isExcludedProductTechnicalField(field.name)) return false;
    if (isProductTechnicalFieldRequiredForCatalog(field, categoryIds, categoryName)) return true;
    if (isCatalogCoreRequiredCharacteristicName(field.name)) return true;
    if (!isProductTechnicalFieldApplicableByCategory(field, categoryIds, categoryName)) return false;
    if (
      Array.isArray(field.categoryApplications) &&
      resolveProductCharacteristicApplication(field, categoryIds) === 'unavailable' &&
      !isProductTechnicalFieldRequiredForCatalog(field, categoryIds, categoryName)
    ) {
      return false;
    }
    if (isSink && isStructureMaterialCharacteristic(field.name)) return false;
    if (
      !isSink &&
      (isSinkMaterialCharacteristic(field.name) ||
        isConcretadaCharacteristic(field.name) ||
        isHasInoxBowlCharacteristic(field.name))
    ) {
      return manualNames.has(normalizeName(field.name));
    }

    const hasExistingValue = hasTechnicalValue(values, field.name);
    const norm = normalizeName(field.name);

    if (
      isWeightCharacteristicName(field.name) ||
      isShelfWeightCapacityCharacteristic(field.name)
    ) {
      return true;
    }
    if (field.active === false) return hasExistingValue || manualNames.has(norm);
    if (isProductTechnicalFieldRequired(field, categoryIds, categoryName)) return true;
    if (hasExistingValue) return true;
    if (manualNames.has(norm)) return true;
    if (isCharacteristicDependent(field.name)) return true;
    return Boolean(field.categoryIds?.some((id: string) => activeCategories.has(String(id))));
  });

  if (isSofaCategoryName(categoryName)) {
    const sofaRequiredFields = SOFA_REQUIRED_CHARACTERISTIC_NAMES.map((name) => {
      const matches = isSofaRetractableCharacteristic(name)
        ? isSofaRetractableCharacteristic
        : isSofaRecliningCharacteristic;
      const existing = safeFields.find((field) => matches(field.name));
      return {
        ...existing,
        id: existing?.id || `sofa-required:${normalizeName(name)}`,
        name,
        data_type: 'boolean',
        options: existing?.options || [],
        active: true,
        isRequired: false,
        isRequiredForProduct: false,
        isRequiredForCatalog: true,
        categoryApplications: undefined,
        categoryIds: existing?.categoryIds || [...categoryIds],
      } as T;
    });
    applicable = [...applicable, ...sofaRequiredFields];
  }

  if (isDresserOrWardrobeCategorySelected) {
    const dresserRequiredFields = DRESSER_OR_WARDROBE_REQUIRED_CHARACTERISTIC_NAMES.map((name) => {
      const matches = isDresserDoorQuantityCharacteristic(name)
        ? isDresserDoorQuantityCharacteristic
        : isDresserDrawerQuantityCharacteristic;
      const existing = safeFields.find((field) => matches(field.name));
      return {
        ...existing,
        id: existing?.id || `dresser-required:${normalizeName(name)}`,
        name: existing?.name || name,
        data_type: 'integer',
        options: existing?.options || [],
        active: true,
        isRequired: true,
        isRequiredForProduct: true,
        isRequiredForCatalog: false,
        categoryApplications: undefined,
        categoryIds: existing?.categoryIds || [...categoryIds],
      } as T;
    });
    applicable = [...applicable, ...dresserRequiredFields];
  }

  const depthField = applicable.find((field) => isDepthCharacteristic(field.name));
  const lengthField = applicable.find((field) => isLengthCharacteristic(field.name));

  if (depthField && lengthField) {
    const activeName = resolveActiveDepthOrLengthField(depthField, lengthField, values, manualNames);
    applicable = applicable.filter((field) => {
      if (isDepthCharacteristic(field.name) || isLengthCharacteristic(field.name)) {
        return normalizeName(field.name) === activeName;
      }
      return true;
    });
  }

  return deduplicateProductTechnicalValueAliasFields(
    applicable.map((field) => ({
      ...field,
      isRequired: isProductTechnicalFieldRequired(field, categoryIds, categoryName),
      isRequiredForProduct: isProductTechnicalFieldRequired(field, categoryIds, categoryName),
      isRequiredForCatalog: isProductTechnicalFieldRequiredForCatalog(field, categoryIds, categoryName),
      decimal_places:
        isWeightCharacteristicName(field.name) ||
        isWeightCapacityCharacteristic(field.name) ||
        field.data_type === 'weight'
          ? 1
          : field.decimal_places,
    }))
  );
};
