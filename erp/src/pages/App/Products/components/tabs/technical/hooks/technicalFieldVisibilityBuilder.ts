import type Product from '@/pages/types/product.type';
import {
  TechnicalFieldDefinition,
  getCharacteristicDependencyState,
  isTechnicalFieldVariable,
} from '@/pages/utils/technicalValuesService';
import { isDependentCharacteristicVisible } from '../../../../../../../../../shared-utils/productCharacteristicDependencies';
import { getCharacteristicDependencies } from '../../../../../../../../../shared-utils/characteristicDependencyRules';
import { areTechnicalCharacteristicNamesEquivalent } from '../../../../../../../../../shared-utils/productTechnicalFieldScope';
import { normalizeSearchTerm } from '../rules/technicalTabUtils';
import {
  getDisplayedOptionalFields,
  getMatchingOptionalFields,
} from '../search/technicalSearchUtils';

/** Coleta recursivamente IDs de campos referenciados por regras de dependência ativas. */
export function collectDependencyReferenceIds(params: {
  allTechnicalFields: readonly TechnicalFieldDefinition[];
  applicableFields: TechnicalFieldDefinition[];
  applicableFieldsByName: Map<string, TechnicalFieldDefinition>;
  isFieldRequired: (field: TechnicalFieldDefinition) => boolean;
  isFieldSelected: (field: TechnicalFieldDefinition) => boolean;
  isFieldActive: (field: TechnicalFieldDefinition) => boolean;
}): Set<string> {
  const {
    allTechnicalFields,
    applicableFields,
    applicableFieldsByName,
    isFieldRequired,
    isFieldSelected,
    isFieldActive,
  } = params;

  const dependencyReferenceIds = new Set<string>();
  const addDependencyReferences = (field: TechnicalFieldDefinition, visited = new Set<string>()) => {
    if (visited.has(field.id)) return;
    const nextVisited = new Set(visited).add(field.id);
    for (const dependency of getCharacteristicDependencies(field)) {
      const reference = allTechnicalFields.find(
        (candidate) => candidate.id === dependency.referenceAttributeId
      );
      if (!reference || !applicableFieldsByName.has(normalizeSearchTerm(reference.name))) continue;
      dependencyReferenceIds.add(reference.id);
      addDependencyReferences(reference, nextVisited);
    }
  };

  applicableFields
    .filter((field) => isFieldRequired(field) || (isFieldSelected(field) && isFieldActive(field)))
    .forEach((field) => addDependencyReferences(field));

  return dependencyReferenceIds;
}

/** Resolve opcionais visíveis e resultados de busca sem duplicar grupos ou campos legados. */
export function resolveOptionalAndMatchingTechnicalFields(params: {
  allTechnicalFields: readonly TechnicalFieldDefinition[];
  sofaTechnicalFields: TechnicalFieldDefinition[];
  formData: Partial<Product>;
  categoryName: string;
  manualFieldNames: readonly string[];
  requiredFieldsOnly: boolean;
  technicalValues: Record<string, unknown>;
  isMultiVariationProduct: boolean;
  variableTechnicalFieldNames: readonly string[];
  dependencyVisibleRequiredFields: TechnicalFieldDefinition[];
  dependencyVisibleCatalogRequiredFields: TechnicalFieldDefinition[];
  dependencyVisibleOptionalFields: TechnicalFieldDefinition[];
  normalizedSearchTerm: string;
  normalizedDebouncedSearchTerm: string;
  matchingProductGroupFieldsCount: number;
  isFieldSelected: (field: TechnicalFieldDefinition) => boolean;
  isFieldActive: (field: TechnicalFieldDefinition) => boolean;
  isGloballySelected: (field: TechnicalFieldDefinition) => boolean;
}) {
  const {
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
    matchingProductGroupFieldsCount,
    isFieldSelected,
    isFieldActive,
    isGloballySelected,
  } = params;

  const isOptionalFieldActive = (field: TechnicalFieldDefinition): boolean => {
    const dependency = getCharacteristicDependencyState(field.name, technicalValues);
    if (!dependency.isDependent) {
      return (
        isGloballySelected(field) ||
        (isMultiVariationProduct &&
          isTechnicalFieldVariable(field.name, variableTechnicalFieldNames))
      );
    }

    const masterField = dependency.masterFieldLabel
      ? allTechnicalFields.find((candidate) =>
          areTechnicalCharacteristicNamesEquivalent(candidate.name, dependency.masterFieldLabel!)
        )
      : undefined;
    return isDependentCharacteristicVisible(dependency, {
      masterFieldExists: Boolean(masterField),
      masterIsVariable:
        isMultiVariationProduct && masterField
          ? isTechnicalFieldVariable(masterField.name, variableTechnicalFieldNames)
          : false,
      masterIsSelected: masterField ? isGloballySelected(masterField) : false,
    });
  };

  const filledOrManualOptionalFields = dependencyVisibleOptionalFields.filter(
    (field) =>
      (isFieldSelected(field) && isFieldActive(field)) ||
      manualFieldNames.includes(field.name) ||
      isOptionalFieldActive(field)
  );

  const displayedOptionalFields = getDisplayedOptionalFields({
    requiredFieldsOnly,
    optionalFields: dependencyVisibleOptionalFields,
    allTechnicalFields,
    filledOrManualOptionalFields,
    normalizedSearchTerm,
  });

  const matchingLegacyOptionalFields = getMatchingOptionalFields(
    sofaTechnicalFields.filter((field) => !field.groupId),
    [...dependencyVisibleRequiredFields, ...dependencyVisibleCatalogRequiredFields].filter(
      (field) => !field.groupId
    ),
    displayedOptionalFields,
    requiredFieldsOnly,
    normalizedSearchTerm,
    normalizedDebouncedSearchTerm,
    5,
    technicalValues,
    [categoryName],
    formData.categoryIds || []
  );

  const matchingOptionalFields = matchingLegacyOptionalFields.slice(
    0,
    Math.max(0, 5 - matchingProductGroupFieldsCount)
  );

  return { displayedOptionalFields, matchingOptionalFields };
}
