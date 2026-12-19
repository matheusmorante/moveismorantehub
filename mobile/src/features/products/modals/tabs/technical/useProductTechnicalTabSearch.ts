import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { matchesSearchText } from '../../../../../../../shared-utils/core/searchText';
import { isQuantityCharacteristic } from '../../../../../../../shared-utils/productCharacteristicDependencies';
import {
  getMobileProductTechnicalSearchMatches,
  getProductTechnicalDependencyChain,
  hasTechnicalValue,
  isExcludedProductTechnicalField,
  isProductTechnicalFieldRequired,
  isProductTechnicalFieldRequiredForCatalog,
} from '../../../domain/productCharacteristics';
import type { MobileProductTechnicalField } from '../../../services/categories/mobileProductTechnicalService';
import { normalizeName, normalizeSearchTerm } from './productTechnicalTabFieldVisibility';

interface UseProductTechnicalTabSearchParams {
  parentData?: any;
  requiredFieldsOnly: boolean;
  isSimpleProduct: boolean;
  visibleTechnicalFields: MobileProductTechnicalField[];
  selectedOptionalFields: MobileProductTechnicalField[];
  ownTechnicalValues: Record<string, any>;
  categoryIds: string[];
  selectedCategoryName: string;
  isVariableField: (name: string) => boolean;
  setManualFieldNames: React.Dispatch<React.SetStateAction<string[]>>;
  setTechnicalValue: (fieldName: string, value: any) => void;
}

export function useProductTechnicalTabSearch({
  parentData,
  requiredFieldsOnly,
  isSimpleProduct,
  visibleTechnicalFields,
  selectedOptionalFields,
  ownTechnicalValues,
  categoryIds,
  selectedCategoryName,
  isVariableField,
  setManualFieldNames,
  setTechnicalValue,
}: UseProductTechnicalTabSearchParams) {
  const [characteristicSearchTerm, setCharacteristicSearchTerm] = useState('');
  const [debouncedCharacteristicSearchTerm, setDebouncedCharacteristicSearchTerm] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCharacteristicSearchTerm(characteristicSearchTerm);
    }, 300);
    return () => clearTimeout(timer);
  }, [characteristicSearchTerm]);

  const searchableOptionalFields = useMemo(() => {
    const selectedNames = new Set(selectedOptionalFields.map((field) => normalizeName(field.name)));
    return visibleTechnicalFields.filter(
      (field) =>
        field.active !== false &&
        (!parentData || isVariableField(field.name)) &&
        !isProductTechnicalFieldRequired(field, categoryIds, selectedCategoryName) &&
        !isProductTechnicalFieldRequiredForCatalog(field, categoryIds, selectedCategoryName) &&
        !isExcludedProductTechnicalField(field.name) &&
        !selectedNames.has(normalizeName(field.name))
    );
  }, [
    parentData,
    visibleTechnicalFields,
    selectedOptionalFields,
    categoryIds,
    selectedCategoryName,
    isVariableField,
  ]);

  const normalizedSearchTerm = normalizeSearchTerm(characteristicSearchTerm);
  const normalizedDebouncedSearchTerm = normalizeSearchTerm(debouncedCharacteristicSearchTerm);
  const matchingOptionalFields =
    !requiredFieldsOnly &&
    normalizedSearchTerm.length >= 3 &&
    normalizedSearchTerm === normalizedDebouncedSearchTerm
      ? getMobileProductTechnicalSearchMatches(
          searchableOptionalFields,
          normalizedDebouncedSearchTerm
        )
      : [];
  const isPersistedGroupNameSearch = matchingOptionalFields.some(
    (field) =>
      field.groupName && matchesSearchText(field.groupName, normalizedDebouncedSearchTerm)
  );

  const addSearchResultField = (field: MobileProductTechnicalField) => {
    const fieldsToActivate = isSimpleProduct
      ? getProductTechnicalDependencyChain(field, visibleTechnicalFields)
      : [field];
    const names = fieldsToActivate.map((candidate) => candidate.name);
    setManualFieldNames((previous: string[]) =>
      names.reduce<string[]>(
        (next, name) =>
          next.some((current) => normalizeName(current) === normalizeName(name))
            ? next
            : [...next, name],
        [...previous]
      )
    );
    fieldsToActivate.forEach((candidate) => {
      const isReference = candidate.id !== field.id;
      if (isReference && hasTechnicalValue(ownTechnicalValues, candidate.name)) return;
      setTechnicalValue(
        candidate.name,
        candidate.data_type === 'boolean'
          ? null
          : isQuantityCharacteristic(candidate.name)
            ? null
            : ''
      );
    });
    setCharacteristicSearchTerm('');
  };

  return {
    characteristicSearchTerm,
    setCharacteristicSearchTerm,
    normalizedSearchTerm,
    normalizedDebouncedSearchTerm,
    matchingOptionalFields,
    isPersistedGroupNameSearch,
    addSearchResultField,
  };
}
