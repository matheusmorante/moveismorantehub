import type Product from '@/pages/types/product.type';
import type { CharacteristicGroup as PersistedCharacteristicGroup } from '@/pages/types/variation.type';
import {
  TechnicalFieldDefinition,
  groupTechnicalFields,
  mergeCharacteristicGroups,
  resolveVariableTechnicalFieldNames,
} from '@/pages/utils/technicalValuesService';
import { normalizeSearchTerm } from '../rules/technicalTabUtils';
import type { getMatchingTopicGroups } from '../search/technicalSearchUtils';
import { createTechnicalFieldDependencyResolver } from './technicalFieldDependencyResolver';
import { resolveTechnicalCategoryFields } from './technicalCategoryFieldResolver';
import {
  buildMatchingProductGroupFields,
  buildProductCharacteristicGroupViews,
} from './technicalFieldGroupBuilder';
import {
  buildApplicableTechnicalFieldSet,
  createTechnicalFieldRequirementPredicates,
} from './technicalFieldRequirementResolvers';
import {
  collectDependencyReferenceIds,
  resolveOptionalAndMatchingTechnicalFields,
} from './technicalFieldVisibilityBuilder';

export interface UseTechnicalFieldApplicabilityParams {
  readonly allTechnicalFields: readonly TechnicalFieldDefinition[];
  readonly characteristicGroups: readonly PersistedCharacteristicGroup[];
  readonly formData: Partial<Product>;
  readonly categoryName?: string;
  readonly manualFieldNames: readonly string[];
  readonly requiredFieldsOnly?: boolean;
  readonly selectedCharacteristicIds?: readonly string[];
  readonly activeCharacteristicIds?: readonly string[];
  readonly characteristicSearchTerm: string;
  readonly debouncedCharacteristicSearchTerm: string;
}

export const useTechnicalFieldApplicability = ({
  allTechnicalFields,
  characteristicGroups,
  formData,
  categoryName = '',
  manualFieldNames,
  requiredFieldsOnly = false,
  selectedCharacteristicIds = [],
  activeCharacteristicIds,
  characteristicSearchTerm,
  debouncedCharacteristicSearchTerm,
}: UseTechnicalFieldApplicabilityParams) => {
  const {
    isSofaCategorySelected,
    isDresserOrWardrobeCategorySelected,
    sofaTechnicalFields,
    hasSelectedCategoryApplication,
    isCatalogRequiredForSelectedCategory,
  } = resolveTechnicalCategoryFields(allTechnicalFields, formData, categoryName);

  const {
    applicableFieldsByName,
    applicableFields,
    categoryVisibleFields,
    requiredFields,
    catalogRequiredFields,
    optionalFields,
  } = buildApplicableTechnicalFieldSet({
    allTechnicalFields,
    sofaTechnicalFields,
    formData,
    categoryName,
    manualFieldNames,
    requiredFieldsOnly,
    isSofaCategorySelected,
    hasSelectedCategoryApplication,
    isCatalogRequiredForSelectedCategory,
  });

  const normalizedSearchTerm = normalizeSearchTerm(characteristicSearchTerm);
  const normalizedDebouncedSearchTerm = normalizeSearchTerm(debouncedCharacteristicSearchTerm);
  const isMultiVariationProduct =
    Boolean(formData.hasVariations) || (formData.variations || []).length > 1;
  const technicalValues = formData.technicalValues || {};
  const variableTechnicalFieldNames = resolveVariableTechnicalFieldNames(
    formData.variableTechnicalFields,
    formData.variations || []
  );
  const selectedFieldIds = new Set(selectedCharacteristicIds);
  const activeFieldIds = new Set(activeCharacteristicIds ?? selectedCharacteristicIds);

  const {
    isFieldRequiredForProductEntry,
    isFieldRequiredForCatalog,
    isFieldRequired,
    isFieldRequiredForProductEntryLabel,
    hasStoredField,
    isGloballySelected,
  } = createTechnicalFieldRequirementPredicates({
    formData,
    technicalValues,
    variableTechnicalFieldNames,
    isDresserOrWardrobeCategorySelected,
    applicableFieldsByName,
    isCatalogRequiredForSelectedCategory,
  });

  const isFieldSelected = (field: TechnicalFieldDefinition) =>
    selectedFieldIds.has(field.id) ||
    (!Array.isArray(formData.selectedCharacteristicIds) && hasStoredField(field));
  const isFieldActive = (field: TechnicalFieldDefinition) =>
    activeFieldIds.has(field.id) ||
    (!Array.isArray(formData.activeCharacteristicIds) && hasStoredField(field));

  const isFieldDependencySatisfied = createTechnicalFieldDependencyResolver({
    allTechnicalFields,
    formData,
    technicalValues,
    isMultiVariationProduct,
    variableTechnicalFieldNames,
    isDependencyReferenceGroupActive: (field) => {
      const categoryField = applicableFieldsByName.get(normalizeSearchTerm(field.name));
      return categoryField ? isFieldRequired(categoryField) || isFieldActive(field) : false;
    },
  });

  const dependencyReferenceIds = collectDependencyReferenceIds({
    allTechnicalFields,
    applicableFields,
    applicableFieldsByName,
    isFieldRequired,
    isFieldSelected,
    isFieldActive,
  });

  const dependencyAwareFields = categoryVisibleFields.filter(
    (field) => isFieldDependencySatisfied(field).satisfied
  );
  const dependencyVisibleReferenceFields = applicableFields
    .filter((field) => dependencyReferenceIds.has(field.id) && isFieldDependencySatisfied(field).satisfied)
    .map((field) => {
      const required = isFieldRequired(field);
      return {
        ...field,
        isRequired: isFieldRequiredForProductEntry(field),
        isRequiredForCatalog: isFieldRequiredForCatalog(field),
        isRequiredForProductEntry: isFieldRequiredForProductEntryLabel(field),
        characteristicActive: required || isFieldActive(field),
        characteristicToggleDisabled: required,
      };
    });

  const dependencyVisibleRequiredFields = requiredFields
    .filter((field) => isFieldDependencySatisfied(field).satisfied)
    .filter((field, index, fields) => fields.findIndex((candidate) => candidate.id === field.id) === index);
  const dependencyVisibleCatalogRequiredFields = catalogRequiredFields.filter(
    (field) => isFieldDependencySatisfied(field).satisfied
  );
  const requiredFieldGroups = groupTechnicalFields([
    ...dependencyVisibleRequiredFields,
    ...dependencyVisibleCatalogRequiredFields,
  ].filter((field) => !field.groupId));
  const dependencyVisibleOptionalFields = optionalFields.filter(
    (field) => isFieldDependencySatisfied(field).satisfied
  );

  const groupViews = buildProductCharacteristicGroupViews({
    characteristicGroups,
    sofaTechnicalFields,
    applicableFieldsByName,
    dependencyReferenceIds,
    formData,
    variableTechnicalFieldNames,
    isMultiVariationProduct,
    isCatalogRequiredForSelectedCategory,
    hasStoredField,
    isFieldRequired,
    isFieldRequiredForProductEntry,
    isFieldRequiredForCatalog,
    isFieldRequiredForProductEntryLabel,
    isFieldSelected,
    isFieldActive,
    isFieldDependencySatisfied,
  });

  const productGroupSections = groupViews.filter((group) => group.fields.length > 0);
  const matchingGroups: ReturnType<typeof getMatchingTopicGroups> = [];
  const canSearchProductGroups =
    !requiredFieldsOnly &&
    normalizedSearchTerm.length >= 3 &&
    normalizedSearchTerm === normalizedDebouncedSearchTerm;

  const { matchingProductGroups, matchingProductGroupFields } = buildMatchingProductGroupFields({
    groupViews,
    canSearchProductGroups,
    normalizedDebouncedSearchTerm,
    isMultiVariationProduct,
    variableTechnicalFieldNames,
    hasStoredField,
    isFieldRequired,
    isFieldRequiredForProductEntry,
    isFieldRequiredForCatalog,
    isFieldRequiredForProductEntryLabel,
    isFieldSelected,
    isFieldActive,
  });

  const { displayedOptionalFields, matchingOptionalFields } =
    resolveOptionalAndMatchingTechnicalFields({
      allTechnicalFields,
      sofaTechnicalFields,
      formData,
      categoryName,
      manualFieldNames,
      requiredFieldsOnly,
      technicalValues,
      isMultiVariationProduct,
      variableTechnicalFieldNames,
      dependencyVisibleRequiredFields,
      dependencyVisibleCatalogRequiredFields,
      dependencyVisibleOptionalFields,
      normalizedSearchTerm,
      normalizedDebouncedSearchTerm,
      matchingProductGroupFieldsCount: matchingProductGroupFields.length,
      isFieldSelected,
      isFieldActive,
      isGloballySelected,
    });

  const legacyVisibleFields = [
    ...dependencyAwareFields,
    ...dependencyVisibleRequiredFields,
    ...(!requiredFieldsOnly ? dependencyVisibleReferenceFields : []),
  ].filter(
    (field, index, fields) =>
      !field.groupId && fields.findIndex((candidate) => candidate.id === field.id) === index
  );
  const visibleFields = [
    ...productGroupSections.flatMap((group) => group.fields),
    ...(requiredFieldsOnly ? legacyVisibleFields : [...legacyVisibleFields, ...displayedOptionalFields]),
  ].filter((field, index, fields) => fields.findIndex((candidate) => candidate.id === field.id) === index);

  const fieldGroups = requiredFieldsOnly
    ? requiredFieldGroups
    : mergeCharacteristicGroups([
        ...requiredFieldGroups,
        ...groupTechnicalFields([
          ...dependencyVisibleReferenceFields.filter((field) => !field.groupId),
          ...displayedOptionalFields,
        ]),
      ]);

  return {
    isSofaCategorySelected,
    sofaTechnicalFields,
    visibleFields,
    requiredFields: dependencyVisibleRequiredFields,
    requiredFieldGroups,
    optionalFields: dependencyVisibleOptionalFields,
    displayedOptionalFields,
    productGroupSections,
    matchingProductGroups,
    matchingProductGroupFields,
    matchingOptionalFields,
    matchingGroups,
    fieldGroups,
    normalizedSearchTerm,
    normalizedDebouncedSearchTerm,
  };
};
