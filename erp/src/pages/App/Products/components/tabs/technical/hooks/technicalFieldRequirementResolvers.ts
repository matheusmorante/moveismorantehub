import type Product from '@/pages/types/product.type';
import {
  TechnicalFieldDefinition,
  getApplicableTechnicalFields,
  isYesNoValueActive,
  isTechnicalFieldVariable,
} from '@/pages/utils/technicalValuesService';
import { isCatalogNeverRequiredCharacteristicName } from '../../../../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import {
  isDresserOrWardrobeRequiredCharacteristic,
  areTechnicalCharacteristicNamesEquivalent,
} from '../../../../../../../../../shared-utils/productTechnicalFieldScope';
import { normalizeSearchTerm, isOptionalFieldSelected } from '../rules/technicalTabUtils';
import {
  SOFA_ONLY_DIMENSION_DEFAULTS,
  SOFA_RETRACTABLE_FIELD,
  isRetractableCharacteristic,
  isOpenClosedSofaDepth,
} from './sofaTechnicalConstants';

/** Monta a coleção aplicável de campos técnicos para a categoria, incluindo regras especiais de sofá. */
export function buildApplicableTechnicalFieldSet(params: {
  allTechnicalFields: readonly TechnicalFieldDefinition[];
  sofaTechnicalFields: TechnicalFieldDefinition[];
  formData: Partial<Product>;
  categoryName: string;
  manualFieldNames: readonly string[];
  requiredFieldsOnly: boolean;
  isSofaCategorySelected: boolean;
  hasSelectedCategoryApplication: (field: TechnicalFieldDefinition) => boolean;
  isCatalogRequiredForSelectedCategory: (field: TechnicalFieldDefinition) => boolean;
}) {
  const {
    allTechnicalFields,
    sofaTechnicalFields,
    formData,
    categoryName,
    manualFieldNames,
    requiredFieldsOnly,
    isSofaCategorySelected,
    hasSelectedCategoryApplication,
    isCatalogRequiredForSelectedCategory,
  } = params;

  const retractableField =
    sofaTechnicalFields.find(
      (field) => isRetractableCharacteristic(field.name) && field.active !== false
    ) ||
    (allTechnicalFields.some((field) => isRetractableCharacteristic(field.name))
      ? undefined
      : SOFA_RETRACTABLE_FIELD);

  const retractableValue = Object.entries(formData.technicalValues || {}).find(([name]) =>
    isRetractableCharacteristic(name)
  )?.[1];
  const isSofaRetractableActive = isSofaCategorySelected && isYesNoValueActive(retractableValue);

  const applicableFieldsForCategory = getApplicableTechnicalFields(
    sofaTechnicalFields,
    formData.categoryIds || [],
    formData.technicalValues || {},
    manualFieldNames,
    [categoryName]
  );

  const applicableFieldsByName = new Map<string, TechnicalFieldDefinition>(
    applicableFieldsForCategory.map((field): [string, TechnicalFieldDefinition] => [
      normalizeSearchTerm(field.name),
      { ...field, isRequiredForCatalog: isCatalogRequiredForSelectedCategory(field) },
    ])
  );

  if (isSofaCategorySelected && retractableField) {
    applicableFieldsByName.set(normalizeSearchTerm(retractableField.name), {
      ...retractableField,
      isRequired: false,
      isRequiredForProductEntry: false,
      isRequiredForCatalog: true,
    });

    if (isSofaRetractableActive) {
      SOFA_ONLY_DIMENSION_DEFAULTS.filter((field) => isOpenClosedSofaDepth(field.name)).forEach(
        (defaultField) => {
          const registered = allTechnicalFields.find(
            (candidate) =>
              normalizeSearchTerm(candidate.name) === normalizeSearchTerm(defaultField.name)
          );
          if (registered && hasSelectedCategoryApplication(registered)) return;
          const field =
            sofaTechnicalFields.find(
              (candidate) =>
                normalizeSearchTerm(candidate.name) === normalizeSearchTerm(defaultField.name)
            ) || defaultField;
          applicableFieldsByName.set(normalizeSearchTerm(field.name), {
            ...field,
            isRequired: false,
            isRequiredForProductEntry: false,
            isRequiredForCatalog: true,
          });
        }
      );
    }
  }

  const applicableFields = Array.from(applicableFieldsByName.values()).map((field) => {
    if (!isSofaCategorySelected || hasSelectedCategoryApplication(field)) return field;
    if (isOpenClosedSofaDepth(field.name)) {
      return {
        ...field,
        isRequired: false,
        isRequiredForProductEntry: false,
        isRequiredForCatalog: isSofaRetractableActive,
      };
    }
    if (isRetractableCharacteristic(field.name)) {
      return {
        ...field,
        isRequired: false,
        isRequiredForProductEntry: false,
        isRequiredForCatalog: true,
      };
    }
    return field;
  });

  const categoryVisibleFields = requiredFieldsOnly
    ? applicableFields.filter((field) => field.isRequired || field.isRequiredForCatalog)
    : applicableFields;

  return {
    applicableFieldsByName,
    applicableFields,
    categoryVisibleFields,
    requiredFields: categoryVisibleFields.filter((field) => field.isRequired),
    catalogRequiredFields: categoryVisibleFields.filter(
      (field) => field.isRequiredForCatalog && !field.isRequired
    ),
    optionalFields: categoryVisibleFields.filter(
      (field) => !field.groupId && !field.isRequired && !field.isRequiredForCatalog
    ),
  };
}

/** Cria predicados de obrigatoriedade e armazenamento em produto/variações para campos técnicos. */
export function createTechnicalFieldRequirementPredicates(params: {
  formData: Partial<Product>;
  technicalValues: Record<string, unknown>;
  variableTechnicalFieldNames: readonly string[];
  isDresserOrWardrobeCategorySelected: boolean;
  applicableFieldsByName: Map<string, TechnicalFieldDefinition>;
  isCatalogRequiredForSelectedCategory: (field: TechnicalFieldDefinition) => boolean;
}) {
  const {
    formData,
    technicalValues,
    variableTechnicalFieldNames,
    isDresserOrWardrobeCategorySelected,
    applicableFieldsByName,
    isCatalogRequiredForSelectedCategory,
  } = params;

  const isFieldRequiredForProductEntry = (field: TechnicalFieldDefinition) => {
    if (
      isCatalogNeverRequiredCharacteristicName(field.name) &&
      !(isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name))
    ) {
      return false;
    }
    const categoryField = applicableFieldsByName.get(normalizeSearchTerm(field.name));
    const fieldRequiredForProduct = Array.isArray(field.categoryApplications)
      ? field.isRequiredForProductEntry
      : field.isRequired;
    return Boolean(
      fieldRequiredForProduct ||
        field.isRequiredForProductEntry ||
        categoryField?.isRequired ||
        categoryField?.isRequiredForProductEntry ||
        (isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name))
    );
  };

  const isFieldRequiredForCatalog = (field: TechnicalFieldDefinition) => {
    if (
      isCatalogNeverRequiredCharacteristicName(field.name) &&
      !(isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name))
    ) {
      return false;
    }
    const categoryField = applicableFieldsByName.get(normalizeSearchTerm(field.name));
    return Boolean(
      field.isRequiredForCatalog ||
        isCatalogRequiredForSelectedCategory(field) ||
        categoryField?.isRequiredForCatalog
    );
  };

  const isFieldRequired = (field: TechnicalFieldDefinition) =>
    isFieldRequiredForProductEntry(field) || isFieldRequiredForCatalog(field);

  const isFieldRequiredForProductEntryLabel = (field: TechnicalFieldDefinition) => {
    if (
      isCatalogNeverRequiredCharacteristicName(field.name) &&
      !(isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name))
    ) {
      return false;
    }
    return Boolean(
      field.isRequiredForProductEntry ||
        applicableFieldsByName.get(normalizeSearchTerm(field.name))?.isRequiredForProductEntry ||
        (isDresserOrWardrobeCategorySelected && isDresserOrWardrobeRequiredCharacteristic(field.name))
    );
  };

  const isNotInformValue = (value: unknown) =>
    typeof value === 'string' &&
    ['não informar', 'nao informar', 'não se aplica', 'nao se aplica', 'n/a'].includes(
      normalizeSearchTerm(value)
    );

  const hasStoredField = (field: TechnicalFieldDefinition) => {
    const hasActiveValue = (values?: Record<string, unknown>) =>
      Object.entries(values || {}).some(
        ([name, value]) =>
          areTechnicalCharacteristicNamesEquivalent(name, field.name) && !isNotInformValue(value)
      );
    return (
      hasActiveValue(technicalValues) ||
      (formData.variations || []).some(
        (variation) =>
          hasActiveValue(variation.technicalValues) ||
          (variation.attributes || []).some(
            (attribute) =>
              areTechnicalCharacteristicNamesEquivalent(attribute.name, field.name) &&
              !isNotInformValue(attribute.value)
          )
      ) ||
      isTechnicalFieldVariable(field.name, variableTechnicalFieldNames)
    );
  };

  const hasExplicitValue = (field: TechnicalFieldDefinition) => {
    const entry = Object.entries(technicalValues).find(([name]) =>
      areTechnicalCharacteristicNamesEquivalent(name, field.name)
    );
    if (!entry) return false;
    const value = entry[1];
    if (typeof value === 'string') {
      const normalizedValue = normalizeSearchTerm(value);
      if (!normalizedValue) return !field.isRequired && !field.isRequiredForCatalog;
      return !['nao se aplica', 'n/a', 'nao informar'].includes(normalizedValue);
    }
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== null;
  };

  const isGloballySelected = (field: TechnicalFieldDefinition) =>
    hasExplicitValue(field) || isOptionalFieldSelected(field, formData, []);

  return {
    isFieldRequiredForProductEntry,
    isFieldRequiredForCatalog,
    isFieldRequired,
    isFieldRequiredForProductEntryLabel,
    hasStoredField,
    isGloballySelected,
  };
}
