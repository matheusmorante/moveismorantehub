import React, { useEffect, useState } from 'react';
import type Product from '@/pages/types/product.type';
import type { CharacteristicGroup as PersistedCharacteristicGroup } from '@/pages/types/variation.type';
import { fetchCharacteristicGroups } from '@/pages/utils/characteristicGroupService';
import type { TechnicalFieldDefinition } from '@/pages/utils/technicalValuesService';
import { isOptionalCharacteristicAddedByDefault } from '../../../../../../../../../shared-utils/products/categories/productCharacteristicApplications';
import { fetchTechnicalFieldDefinitions } from '../../../../services/technicalFieldService';
import { getSavedCharacteristicIds } from '../rules/productCharacteristicGroupRules';
import { populateInitialTechnicalValues } from '../sync/technicalSyncUtils';
import { useCharacteristicScopeHandlers } from './useCharacteristicScopeHandlers';
import { useSofaDescriptionSync } from './useSofaDescriptionSync';
import { useTechnicalFieldActions } from './useTechnicalFieldActions';
import { useTechnicalFieldApplicability } from './useTechnicalFieldApplicability';

export interface UseProductTechnicalTabParams {
  readonly formData: Partial<Product>;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  readonly categoryName?: string;
  readonly requiredFieldsOnly?: boolean;
}

export const useProductTechnicalTab = ({
  formData,
  setFormData,
  categoryName = '',
  requiredFieldsOnly = false,
}: UseProductTechnicalTabParams) => {
  const [refreshKey, setRefreshKey] = useState(0);
  const [isAttributeModalOpen, setIsAttributeModalOpen] = useState(false);
  const [allTechnicalFields, setAllTechnicalFields] = useState<TechnicalFieldDefinition[]>([]);
  const [characteristicGroups, setCharacteristicGroups] = useState<PersistedCharacteristicGroup[]>([]);
  const [manualFieldNames, setManualFieldNames] = useState<string[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);
  const [characteristicSearchTerm, setCharacteristicSearchTerm] = useState('');
  const [debouncedCharacteristicSearchTerm, setDebouncedCharacteristicSearchTerm] = useState('');
  const categoryIdsKey = JSON.stringify(
    [...new Set(formData.categoryIds ?? [])].filter(Boolean).sort()
  );

  // Debounce do termo de pesquisa de características
  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => setDebouncedCharacteristicSearchTerm(characteristicSearchTerm),
      300
    );
    return () => window.clearTimeout(timeoutId);
  }, [characteristicSearchTerm]);

  // Carregar Informações Técnicas cadastradas e seus vínculos de categoria
  useEffect(() => {
    let isMounted = true;

    const loadFields = async () => {
      setLoadingFields(true);
      try {
        const categoryIds: string[] = JSON.parse(categoryIdsKey);
        const [mapped, groupData] = await Promise.all([
          fetchTechnicalFieldDefinitions('product-form', { categoryIds }),
          fetchCharacteristicGroups(),
        ]);
        if (!isMounted) return;

        const fieldsWithGroupNames = mapped.map((field) => ({
          ...field,
          groupName: groupData.groups.find((group) => group.id === field.groupId)?.name,
        }));
        setCharacteristicGroups(groupData.groups);
        setAllTechnicalFields(fieldsWithGroupNames);
        setFormData((prev) => {
          const populated = populateInitialTechnicalValues(prev, fieldsWithGroupNames);
          const inferredCharacteristicIds = getSavedCharacteristicIds(fieldsWithGroupNames, populated);
          const excludedDefaultIds = new Set(populated.excludedDefaultCharacteristicIds || []);
          const defaultIds = fieldsWithGroupNames
            .filter(
              (field) =>
                field.active !== false &&
                isOptionalCharacteristicAddedByDefault(field, populated.categoryIds || []) &&
                !excludedDefaultIds.has(field.id)
            )
            .map((field) => field.id);
          return {
            ...populated,
            selectedCharacteristicIds: Array.from(
              new Set([...(populated.selectedCharacteristicIds ?? inferredCharacteristicIds), ...defaultIds])
            ),
            activeCharacteristicIds: Array.from(
              new Set([
                ...(populated.activeCharacteristicIds ??
                  populated.selectedCharacteristicIds ??
                  inferredCharacteristicIds),
                ...defaultIds,
              ])
            ),
          };
        });
      } catch (err) {
        console.error('Erro ao carregar Características:', err);
      } finally {
        if (isMounted) setLoadingFields(false);
      }
    };

    loadFields();

    return () => {
      isMounted = false;
    };
  }, [refreshKey, categoryIdsKey, setFormData]);

  // Sub-hook: Resolução de campos aplicáveis, visibilidade e agrupamento
  const applicability = useTechnicalFieldApplicability({
    allTechnicalFields,
    characteristicGroups,
    formData,
    categoryName,
    selectedCharacteristicIds: formData.selectedCharacteristicIds,
    activeCharacteristicIds: formData.activeCharacteristicIds,
    manualFieldNames,
    requiredFieldsOnly,
    characteristicSearchTerm,
    debouncedCharacteristicSearchTerm,
  });

  // Sub-hook: Sincronização inteligente de características a partir da descrição de sofás
  useSofaDescriptionSync({
    formData,
    setFormData,
    isSofaCategorySelected: applicability.isSofaCategorySelected,
    allTechnicalFields,
  });

  // Sub-hook: Manipuladores de valor e adição/remoção manual de características.
  const actions = useTechnicalFieldActions({
    allTechnicalFields,
    manualFieldNames,
    setFormData,
    setManualFieldNames,
    setCharacteristicSearchTerm,
  });

  const scopeHandlers = useCharacteristicScopeHandlers({
    formData,
    setFormData,
    allTechnicalFields,
    sofaTechnicalFields: applicability.sofaTechnicalFields,
    visibleFields: applicability.visibleFields,
    setManualFieldNames,
    setCharacteristicSearchTerm,
    onAddManualField: actions.handleAddManualField,
  });

  const openAttributeModal = () => setIsAttributeModalOpen(true);
  const closeAttributeModal = () => {
    setIsAttributeModalOpen(false);
    setRefreshKey((prev) => prev + 1);
  };

  return {
    loadingFields,
    visibleFields: applicability.visibleFields,
    displayedOptionalFields: applicability.displayedOptionalFields,
    fieldGroups: applicability.fieldGroups,
    requiredFieldGroups: applicability.requiredFieldGroups,
    manualFieldNames,
    characteristicSearchTerm,
    debouncedCharacteristicSearchTerm,
    normalizedSearchTerm: applicability.normalizedSearchTerm,
    normalizedDebouncedSearchTerm: applicability.normalizedDebouncedSearchTerm,
    matchingOptionalFields: applicability.matchingOptionalFields,
    matchingGroups: applicability.matchingGroups,
    productGroupSections: applicability.productGroupSections,
    matchingProductGroups: applicability.matchingProductGroups,
    matchingProductGroupFields: applicability.matchingProductGroupFields,
    characteristicGroups,
    isAttributeModalOpen,
    setCharacteristicSearchTerm,
    handleFieldChange: actions.handleFieldChange,
    handleTechnicalValueChange: actions.handleTechnicalValueChange,
    handleToggleVariableField: scopeHandlers.handleToggleVariableField,
    handleAddManualField: actions.handleAddManualField,
    handleAddGroup: actions.handleAddGroup,
    handleAddCharacteristicGroup: scopeHandlers.handleAddCharacteristicGroup,
    handleToggleCharacteristic: scopeHandlers.handleToggleCharacteristic,
    handleSetCharacteristicScope: scopeHandlers.handleSetCharacteristicScope,
    handleAddCharacteristicFromSearch: scopeHandlers.handleAddCharacteristicFromSearch,
    openAttributeModal,
    closeAttributeModal,
  };
};
