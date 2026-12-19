import { isOptionalCharacteristicAddedByDefault } from '../../../../../../../shared-utils/products/categories/productCharacteristicApplications';
import type React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import {
  getDisplayedOptionalProductTechnicalFields,
  isConfiguredProductTechnicalDependencySatisfied,
  isConfiguredFamilyProductTechnicalDependencySatisfied,
  getTechnicalValue,
  groupProductTechnicalFields,
  hasTechnicalValue,
  isProductTechnicalFieldRequired,
  isProductTechnicalFieldRequiredForCatalog,
} from '../../../domain/productCharacteristics';
import { isCharacteristicDependent } from '../../../../../../../shared-utils/productCharacteristicDependencies';
import type { MobileProductTechnicalField } from '../../../services/categories/mobileProductTechnicalService';
import { ProductAiCharacteristicsAssistant } from '../../components/ProductAiCharacteristicsAssistant';
import { ProductTechnicalFieldsLoadStatus } from './ProductTechnicalFieldsLoadStatus';
import { ProductTechnicalFieldSearchControl } from './ProductTechnicalFieldSearchControl';
import { ProductTechnicalFieldItem } from './ProductTechnicalFieldItem';
import { useProductTechnicalFieldsLoader } from './useProductTechnicalFieldsLoader';
import { useProductTechnicalValueHandlers } from './useProductTechnicalValueHandlers';
import {
  normalizeName,
  normalizeSearchTerm,
  resolveVisibleProductTechnicalFields,
} from './productTechnicalTabFieldVisibility';
import { resolveConfiguredProductTechnicalDependencyReferenceIds } from './productTechnicalTabDependencyReferences';
import { useProductTechnicalTabValues } from './useProductTechnicalTabValues';
import { useProductTechnicalTabSearch } from './useProductTechnicalTabSearch';
import { styles } from './productFormTechnicalTab.styles';
import { splitDiningSetMeasurementGroup } from '../../../../../../../shared-utils/products/technical/diningSetMeasurementGroups';

interface Props {
  formData: any;
  setFormData: (fn: (prev: any) => any) => void;
  dark: boolean;
  parentData?: any;
  requiredFieldsOnly?: boolean;
  isSingleVariation?: boolean;
}

export const ProductFormTechnicalTab: React.FC<Props> = ({
  formData,
  setFormData,
  dark,
  parentData,
  requiredFieldsOnly = false,
  isSingleVariation = false,
}) => {
  const [technicalFields, setTechnicalFields] = useState<MobileProductTechnicalField[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);
  const [technicalFieldsError, setTechnicalFieldsError] = useState<string | null>(null);
  const [technicalFieldsRefreshKey, setTechnicalFieldsRefreshKey] = useState(0);
  const [manualFieldNames, setManualFieldNames] = useState<string[]>([]);
  const [visibleDependencyReason, setVisibleDependencyReason] = useState<string | null>(null);
  const {
    parentTechnicalValues,
    variableTechnicalFieldNames,
    isVariableField,
    isVariationEditing,
    ownTechnicalValues,
    dependencyValues,
    categoryIds,
    selectedCategoryName,
    isSimpleProduct,
  } = useProductTechnicalTabValues({ formData, parentData, technicalFields });

  useProductTechnicalFieldsLoader({
    categoryIds,
    isVariationEditing,
    refreshKey: technicalFieldsRefreshKey,
    setTechnicalFields,
    setLoadingFields,
    setTechnicalFieldsError,
  });

  const {
    setTechnicalValue,
    removeManualVariationField,
    setFieldScope,
    toggleDepthLength,
  } = useProductTechnicalValueHandlers({
    setFormData,
    setManualFieldNames,
    parentData,
    technicalFields,
    ownTechnicalValues,
    parentTechnicalValues,
    categoryIds,
    selectedCategoryName,
  });

  const visibleTechnicalFields = useMemo(() => {
    return resolveVisibleProductTechnicalFields({
      technicalFields,
      categoryIds,
      parentTechnicalValues,
      ownTechnicalValues,
      manualFieldNames,
      selectedCategoryName,
      requiredFieldsOnly,
      parentData,
      isVariableField,
    });
  }, [
    technicalFields,
    categoryIds,
    selectedCategoryName,
    ownTechnicalValues,
    parentTechnicalValues,
    manualFieldNames,
    requiredFieldsOnly,
    parentData,
    variableTechnicalFieldNames,
    isVariableField,
  ]);

  const isFieldRequired = useCallback(
    (field: MobileProductTechnicalField) =>
      isProductTechnicalFieldRequired(field, categoryIds, selectedCategoryName),
    [categoryIds, selectedCategoryName]
  );

  const isConfiguredFieldDependencySatisfied = useCallback(
    (field: MobileProductTechnicalField) => {
      if (parentData) return true;
      if (isSimpleProduct) {
        return isConfiguredProductTechnicalDependencySatisfied(
          field,
          visibleTechnicalFields,
          dependencyValues
        );
      }

      return isConfiguredFamilyProductTechnicalDependencySatisfied(
        field,
        visibleTechnicalFields,
        dependencyValues,
        formData.variations || [],
        variableTechnicalFieldNames
      );
    },
    [
      parentData,
      isSimpleProduct,
      visibleTechnicalFields,
      dependencyValues,
      formData.variations,
      variableTechnicalFieldNames,
    ]
  );

  const configuredDependencyReferenceIds = useMemo(() => {
    return resolveConfiguredProductTechnicalDependencyReferenceIds({
      isSimpleProduct,
      visibleTechnicalFields,
      ownTechnicalValues,
      manualFieldNames,
      isFieldRequired,
      categoryIds,
      selectedCategoryName,
      dependencyValues,
    });
  }, [
    isSimpleProduct,
    visibleTechnicalFields,
    ownTechnicalValues,
    manualFieldNames,
    isFieldRequired,
    categoryIds,
    selectedCategoryName,
    dependencyValues,
  ]);

  const requiredFieldGroups = useMemo(
    () => {
      const productRequired = visibleTechnicalFields.filter(
        (field) => isFieldRequired(field) && isConfiguredFieldDependencySatisfied(field)
      );
      const catalogRequired = visibleTechnicalFields.filter(
        (field) =>
          !isFieldRequired(field) &&
          isConfiguredFieldDependencySatisfied(field) &&
          isProductTechnicalFieldRequiredForCatalog(
            field,
            categoryIds,
            selectedCategoryName
          )
      );
      return groupProductTechnicalFields([...productRequired, ...catalogRequired]);
    },
    [visibleTechnicalFields, categoryIds, selectedCategoryName, isFieldRequired, isConfiguredFieldDependencySatisfied]
  );
  const optionalTechnicalFields = useMemo(
    () =>
      visibleTechnicalFields.filter(
        (field) =>
          !isFieldRequired(field) &&
          !isProductTechnicalFieldRequiredForCatalog(
            field,
            categoryIds,
            selectedCategoryName
          )
      ),
    [visibleTechnicalFields, categoryIds, selectedCategoryName, isFieldRequired]
  );
  const selectedOptionalFields = useMemo(() => {
    if (!parentData) {
      const displayed = getDisplayedOptionalProductTechnicalFields(
        optionalTechnicalFields,
        technicalFields,
        ownTechnicalValues,
        dependencyValues,
        variableTechnicalFieldNames,
        manualFieldNames,
        categoryIds
      ) as MobileProductTechnicalField[];
      const displayedIds = new Set(
        displayed
          .filter(isConfiguredFieldDependencySatisfied)
          .map((field) => field.id)
      );
      return optionalTechnicalFields.filter(
        (field) =>
          isConfiguredFieldDependencySatisfied(field) &&
          (displayedIds.has(field.id) || (isSimpleProduct && configuredDependencyReferenceIds.has(field.id)))
      );
    }

    return optionalTechnicalFields.filter((field) => {
      const parentValue = String(getTechnicalValue(parentTechnicalValues, field.name) ?? '')
        .trim();
      const ownValue = String(getTechnicalValue(ownTechnicalValues, field.name) ?? '')
        .trim();
      const normalizedOwnValue = normalizeSearchTerm(ownValue);
      const hasSelectedParentValue =
        hasTechnicalValue(parentTechnicalValues, field.name) &&
        !['nao se aplica', 'n/a'].includes(normalizeSearchTerm(parentValue));
      const hasSelectedOwnValue =
        hasTechnicalValue(ownTechnicalValues, field.name) &&
        !['nao se aplica', 'n/a', 'nao informar'].includes(normalizedOwnValue);
      return (
        manualFieldNames.some((name) => normalizeName(name) === normalizeName(field.name)) ||
        (isVariableField(field.name) && isOptionalCharacteristicAddedByDefault(field, categoryIds)) ||
        hasSelectedOwnValue ||
        hasSelectedParentValue ||
        isCharacteristicDependent(field.name)
      );
    });
  }, [
    parentData,
    optionalTechnicalFields,
    ownTechnicalValues,
    parentTechnicalValues,
    dependencyValues,
    technicalFields,
    variableTechnicalFieldNames,
    manualFieldNames,
    isSimpleProduct,
    isConfiguredFieldDependencySatisfied,
    configuredDependencyReferenceIds,
    categoryIds,
    isVariableField,
  ]);
  const {
    characteristicSearchTerm,
    setCharacteristicSearchTerm,
    normalizedSearchTerm,
    normalizedDebouncedSearchTerm,
    matchingOptionalFields,
    isPersistedGroupNameSearch,
    addSearchResultField,
  } = useProductTechnicalTabSearch({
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
  });
  const selectedOptionalGroupedFields = selectedOptionalFields.filter(
    (field) => Boolean(field.groupName?.trim()),
  );
  const selectedOptionalUngroupedFields = selectedOptionalFields.filter(
    (field) => !field.groupName?.trim(),
  );
  const displayMeasurementGroups = <TField extends { name: string },>(
    groups: readonly { title: string; fields: TField[] }[],
  ) =>
    groups.flatMap((group) => splitDiningSetMeasurementGroup(group, selectedCategoryName));
  const fieldGroups = [
    ...displayMeasurementGroups(requiredFieldGroups),
    ...(!requiredFieldsOnly
      ? displayMeasurementGroups(groupProductTechnicalFields(selectedOptionalGroupedFields))
      : []),
    ...(!requiredFieldsOnly && selectedOptionalUngroupedFields.length > 0
      ? [{ title: 'Características secundárias adicionadas', fields: selectedOptionalUngroupedFields }]
      : []),
  ];

  const characteristicSearchControl =
    !parentData && !requiredFieldsOnly ? (
      <ProductTechnicalFieldSearchControl
        dark={dark}
        characteristicSearchTerm={characteristicSearchTerm}
        onSearchTermChange={setCharacteristicSearchTerm}
        normalizedSearchTerm={normalizedSearchTerm}
        normalizedDebouncedSearchTerm={normalizedDebouncedSearchTerm}
        matchingOptionalFields={matchingOptionalFields}
        isPersistedGroupNameSearch={isPersistedGroupNameSearch}
        onAddSearchResultField={addSearchResultField}
      />
    ) : null;

  return (
    <View style={styles.container}>
      {!parentData && !requiredFieldsOnly && (
        <ProductAiCharacteristicsAssistant
          formData={formData}
          setFormData={setFormData}
          availableAttributes={technicalFields}
          categoryName={String(formData.categoryName || formData.category || '')}
          dark={dark}
        />
      )}
      <ProductTechnicalFieldsLoadStatus
        error={technicalFieldsError}
        loading={loadingFields}
        dark={dark}
        onRetry={() => setTechnicalFieldsRefreshKey((key) => key + 1)}
      />
      {loadingFields ? (
        null
      ) : visibleTechnicalFields.length === 0 ? (
        <>
          {(!isVariationEditing || (requiredFieldsOnly && !technicalFieldsError)) && (
            <View style={[styles.card, dark && styles.darkCard]}>
              <Text style={[styles.helper, dark && styles.dimText]}>
                {isVariationEditing
                  ? 'Nenhuma característica cadastrada.'
                  : 'Selecione uma categoria para ver as características aplicáveis.'}
              </Text>
            </View>
          )}
          {characteristicSearchControl}
        </>
      ) : (
        <>
          {fieldGroups.map((group, groupIndex) => (
            <View key={group.title}>
              {groupIndex === requiredFieldGroups.length && characteristicSearchControl}
              <View style={[styles.card, dark && styles.darkCard]}>
                <Text style={[styles.groupTitle, dark && styles.dimText]}>{group.title}</Text>
                {group.fields.map((field: any) => (
                  <ProductTechnicalFieldItem
                    key={field.id}
                    field={field}
                    formData={formData}
                    setFormData={setFormData}
                    parentData={parentData}
                    dark={dark}
                    isSimpleProduct={isSimpleProduct}
                    isSingleVariation={isSingleVariation}
                    categoryIds={categoryIds}
                    selectedCategoryName={selectedCategoryName}
                    ownTechnicalValues={ownTechnicalValues}
                    parentTechnicalValues={parentTechnicalValues}
                    dependencyValues={dependencyValues}
                    variableTechnicalFieldNames={variableTechnicalFieldNames}
                    manualFieldNames={manualFieldNames}
                    visibleDependencyReason={visibleDependencyReason}
                    setVisibleDependencyReason={setVisibleDependencyReason}
                    isFieldRequired={isFieldRequired}
                    isVariableField={isVariableField}
                    onSetTechnicalValue={setTechnicalValue}
                    onRemoveManualVariationField={removeManualVariationField}
                    onSetFieldScope={setFieldScope}
                    onToggleDepthLength={toggleDepthLength}
                  />
                ))}
              </View>
            </View>
          ))}
          {fieldGroups.length === requiredFieldGroups.length && characteristicSearchControl}
        </>
      )}
    </View>
  );
};
