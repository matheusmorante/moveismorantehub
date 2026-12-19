import type React from 'react';
import { useCallback } from 'react';
import type Product from '@/pages/types/product.type';
import {
  getCharacteristicDependencyState,
  isQuantityCharacteristic,
  isTechnicalFieldVariable,
  resolveVariableTechnicalFieldNames,
  type TechnicalFieldDefinition,
} from '@/pages/utils/technicalValuesService';
import { getCharacteristicDependencies } from '../../../../../../../../../shared-utils/characteristicDependencyRules';
import { hasCharacteristicValue } from '../rules/technicalTabUtils';
import { applyTechnicalValueChangeToProduct } from '../sync/technicalSyncUtils';

interface UseCharacteristicScopeHandlersParams {
  readonly formData: Partial<Product>;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  readonly allTechnicalFields: TechnicalFieldDefinition[];
  readonly sofaTechnicalFields: TechnicalFieldDefinition[];
  readonly visibleFields: TechnicalFieldDefinition[];
  readonly setManualFieldNames: React.Dispatch<React.SetStateAction<string[]>>;
  readonly setCharacteristicSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  readonly onAddManualField: (field: TechnicalFieldDefinition) => void;
}

export function useCharacteristicScopeHandlers({
  formData,
  setFormData,
  allTechnicalFields,
  sofaTechnicalFields,
  visibleFields,
  setManualFieldNames,
  setCharacteristicSearchTerm,
  onAddManualField,
}: UseCharacteristicScopeHandlersParams) {
  const handleAddCharacteristicGroup = useCallback(
    (groupId: string, characteristicName?: string) => {
      if (!characteristicName) return;
      const groupFields = sofaTechnicalFields.filter(
        (field) => field.groupId === groupId && field.active !== false
      );
      const selectedFields = new Map<string, TechnicalFieldDefinition>();
      const visit = (field: TechnicalFieldDefinition) => {
        if (selectedFields.has(field.id)) return;
        selectedFields.set(field.id, field);
        const references = getCharacteristicDependencies(field)
          .map((dependency) =>
            sofaTechnicalFields.find((candidate) => candidate.id === dependency.referenceAttributeId)
          )
          .filter((candidate): candidate is TechnicalFieldDefinition => Boolean(candidate));
        const reference =
          references.find(
            (candidate) =>
              candidate.isRequired ||
              (formData.activeCharacteristicIds ?? formData.selectedCharacteristicIds ?? []).includes(
                candidate.id
              )
          ) ?? references[0];
        if (reference) visit(reference);
      };
      groupFields
        .filter((field) => !characteristicName || field.name === characteristicName)
        .forEach(visit);

      setFormData((prev) => {
        const selectedCharacteristicIds = new Set(prev.selectedCharacteristicIds || []);
        const activeCharacteristicIds = new Set(
          prev.activeCharacteristicIds ?? prev.selectedCharacteristicIds ?? []
        );
        const technicalValues = { ...(prev.technicalValues || {}) };
        for (const field of selectedFields.values()) {
          selectedCharacteristicIds.add(field.id);
          activeCharacteristicIds.add(field.id);
          if (!Object.prototype.hasOwnProperty.call(technicalValues, field.name)) {
            technicalValues[field.name] = field.dataType === 'boolean' ? null : '';
          }
        }
        const excludedDefaultCharacteristicIds = (prev.excludedDefaultCharacteristicIds || []).filter(
          (id) => !selectedFields.has(id)
        );
        return {
          ...prev,
          selectedCharacteristicIds: Array.from(selectedCharacteristicIds),
          activeCharacteristicIds: Array.from(activeCharacteristicIds),
          excludedDefaultCharacteristicIds,
          technicalValues,
        };
      });
      setCharacteristicSearchTerm('');
    },
    [
      sofaTechnicalFields,
      formData.activeCharacteristicIds,
      formData.selectedCharacteristicIds,
      setFormData,
      setCharacteristicSearchTerm,
    ]
  );

  const handleToggleCharacteristic = useCallback(
    (field: TechnicalFieldDefinition) => {
      if (field.characteristicToggleDisabled) return;
      setFormData((prev) => {
        const selectedIds = new Set(prev.selectedCharacteristicIds || []);
        const activeIds = new Set(
          prev.activeCharacteristicIds ?? prev.selectedCharacteristicIds ?? []
        );
        const technicalValues = { ...(prev.technicalValues || {}) };
        const isActive = activeIds.has(field.id);
        const excludedDefaultIds = new Set(prev.excludedDefaultCharacteristicIds || []);
        if (isActive) {
          selectedIds.delete(field.id);
          activeIds.delete(field.id);
          excludedDefaultIds.add(field.id);
        } else {
          selectedIds.add(field.id);
          activeIds.add(field.id);
          excludedDefaultIds.delete(field.id);
          if (
            field.dataType === 'boolean' &&
            (technicalValues[field.name] === undefined ||
              technicalValues[field.name] === null ||
              technicalValues[field.name] === '')
          ) {
            technicalValues[field.name] = null;
          }
        }
        return {
          ...prev,
          selectedCharacteristicIds: Array.from(selectedIds),
          activeCharacteristicIds: Array.from(activeIds),
          excludedDefaultCharacteristicIds: Array.from(excludedDefaultIds),
          technicalValues,
        };
      });
    },
    [setFormData]
  );

  const handleAddCharacteristicFromSearch = useCallback(
    (field: TechnicalFieldDefinition) => {
      if (!field.groupId && !field.dependency) {
        onAddManualField(field);
        return;
      }

      const selectedFields = new Map<string, TechnicalFieldDefinition>();
      const visit = (candidate: TechnicalFieldDefinition) => {
        if (selectedFields.has(candidate.id)) return;
        selectedFields.set(candidate.id, candidate);
        const references = getCharacteristicDependencies(candidate)
          .map((dependency) =>
            sofaTechnicalFields.find((item) => item.id === dependency.referenceAttributeId)
          )
          .filter((item): item is TechnicalFieldDefinition => Boolean(item));
        const reference =
          references.find(
            (item) =>
              item.isRequired ||
              (formData.activeCharacteristicIds ?? formData.selectedCharacteristicIds ?? []).includes(
                item.id
              )
          ) ?? references[0];
        if (reference) visit(reference);
      };
      visit(field);

      setFormData((prev) => {
        const selectedCharacteristicIds = new Set(prev.selectedCharacteristicIds || []);
        const activeCharacteristicIds = new Set(
          prev.activeCharacteristicIds ?? prev.selectedCharacteristicIds ?? []
        );
        const technicalValues = { ...(prev.technicalValues || {}) };
        for (const selected of selectedFields.values()) {
          selectedCharacteristicIds.add(selected.id);
          activeCharacteristicIds.add(selected.id);
          if (!Object.prototype.hasOwnProperty.call(technicalValues, selected.name)) {
            technicalValues[selected.name] = selected.dataType === 'boolean' ? null : '';
          }
        }
        const excludedDefaultCharacteristicIds = (prev.excludedDefaultCharacteristicIds || []).filter(
          (id) => !selectedFields.has(id)
        );
        return {
          ...prev,
          selectedCharacteristicIds: Array.from(selectedCharacteristicIds),
          activeCharacteristicIds: Array.from(activeCharacteristicIds),
          excludedDefaultCharacteristicIds,
          technicalValues,
        };
      });
      const legacyDependencyNames = Array.from(selectedFields.values())
        .filter((selected) => !selected.groupId)
        .map((selected) => selected.name);
      if (legacyDependencyNames.length > 0) {
        setManualFieldNames((previous) => Array.from(new Set([...previous, ...legacyDependencyNames])));
      }
      setCharacteristicSearchTerm('');
    },
    [
      onAddManualField,
      sofaTechnicalFields,
      formData.activeCharacteristicIds,
      formData.selectedCharacteristicIds,
      setFormData,
      setManualFieldNames,
      setCharacteristicSearchTerm,
    ]
  );

  const handleToggleVariableField = useCallback(
    (fieldName: string, scope?: 'not_inform' | 'global' | 'variation') => {
      if (scope === 'not_inform') {
        setManualFieldNames((prev) =>
          prev.filter(
            (name) =>
              name.trim().toLocaleLowerCase('pt-BR') !==
              fieldName.trim().toLocaleLowerCase('pt-BR')
          )
        );
      }

      setFormData((prev) => {
        const applicableField = visibleFields.find(
          (field) =>
            field.name.trim().toLocaleLowerCase('pt-BR') ===
            fieldName.trim().toLocaleLowerCase('pt-BR')
        );
        const isRequiredForCatalog = Boolean(applicableField?.isRequiredForCatalog);
        if (scope === 'not_inform' && (isRequiredForCatalog || applicableField?.isRequired))
          return prev;

        const variableFields = resolveVariableTechnicalFieldNames(
          prev.variableTechnicalFields,
          prev.variations || []
        );
        const isVariable = isTechnicalFieldVariable(fieldName, variableFields);
        const nextScope = scope || (isVariable ? 'global' : 'variation');
        const nextVariableFields =
          nextScope === 'variation'
            ? isVariable
              ? variableFields
              : [...variableFields, fieldName]
            : variableFields.filter((name) => !isTechnicalFieldVariable(fieldName, [name]));
        const next = { ...prev, variableTechnicalFields: nextVariableFields };
        const selectedCharacteristicIds = new Set(prev.selectedCharacteristicIds || []);
        const activeCharacteristicIds = new Set(
          prev.activeCharacteristicIds ?? prev.selectedCharacteristicIds ?? []
        );
        const excludedDefaultCharacteristicIds = new Set(prev.excludedDefaultCharacteristicIds || []);
        const characteristic = allTechnicalFields.find(
          (field) =>
            field.name.trim().toLocaleLowerCase('pt-BR') ===
            fieldName.trim().toLocaleLowerCase('pt-BR')
        );
        if (characteristic) {
          if (nextScope === 'not_inform') {
            selectedCharacteristicIds.delete(characteristic.id);
            activeCharacteristicIds.delete(characteristic.id);
            excludedDefaultCharacteristicIds.add(characteristic.id);
          } else {
            selectedCharacteristicIds.add(characteristic.id);
            activeCharacteristicIds.add(characteristic.id);
            excludedDefaultCharacteristicIds.delete(characteristic.id);
          }
        }
        const nextWithCharacteristicState = characteristic
          ? {
              ...next,
              selectedCharacteristicIds: Array.from(selectedCharacteristicIds),
              activeCharacteristicIds: Array.from(activeCharacteristicIds),
              excludedDefaultCharacteristicIds: Array.from(excludedDefaultCharacteristicIds),
            }
          : next;

        if (nextScope === 'not_inform') {
          const isRequired = Boolean(isRequiredForCatalog || applicableField?.isRequired);
          const dependency = getCharacteristicDependencyState(fieldName, prev.technicalValues || {});
          if (!isRequired && dependency.isDependent && !dependency.isDisabled) {
            return {
              ...nextWithCharacteristicState,
              technicalValues: {
                ...(prev.technicalValues || {}),
                [fieldName]: 'Não se aplica',
              },
            };
          }
          return applyTechnicalValueChangeToProduct(
            nextWithCharacteristicState,
            fieldName,
            'Não informar'
          );
        }

        if (nextScope === 'global') {
          const storedValue = prev.technicalValues?.[fieldName];
          const storedValueIsNotApplicable = [
            'não se aplica',
            'nao se aplica',
            'n/a',
            'não informar',
          ].includes(String(storedValue ?? '').trim().toLocaleLowerCase('pt-BR'));
          const hasConfiguredValue =
            (!storedValueIsNotApplicable && storedValue !== undefined && storedValue !== null) ||
            hasCharacteristicValue(
              { id: `scope-${fieldName}`, name: fieldName, dataType: 'text', options: [] },
              prev
            );
          return hasConfiguredValue
            ? nextWithCharacteristicState
            : isQuantityCharacteristic(fieldName)
              ? {
                  ...nextWithCharacteristicState,
                  technicalValues: { ...(next.technicalValues || {}), [fieldName]: '' },
                }
              : applyTechnicalValueChangeToProduct(
                  nextWithCharacteristicState,
                  fieldName,
                  applicableField?.dataType === 'boolean' ? null : ''
                );
        }

        return nextWithCharacteristicState;
      });
    },
    [allTechnicalFields, visibleFields, setFormData, setManualFieldNames]
  );

  const handleSetCharacteristicScope = useCallback(
    (field: TechnicalFieldDefinition, scope: 'not_inform' | 'global' | 'variation') => {
      if (scope === 'not_inform') {
        handleToggleVariableField(field.name, scope);
        return;
      }

      if (field.groupId) handleAddCharacteristicGroup(field.groupId, field.name);
      else onAddManualField(field);
      handleToggleVariableField(field.name, scope);
    },
    [onAddManualField, handleAddCharacteristicGroup, handleToggleVariableField]
  );

  return {
    handleAddCharacteristicGroup,
    handleToggleCharacteristic,
    handleAddCharacteristicFromSearch,
    handleToggleVariableField,
    handleSetCharacteristicScope,
  };
}
