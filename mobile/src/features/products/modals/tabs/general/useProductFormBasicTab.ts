import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import {
  fetchMobileProductFormCategoryOptions,
  type MobileCategory,
} from '../../../services/categories/mobileCategoryService';
import {
  fetchMobileOpportunities,
  type MobileOpportunity,
} from '../../../services/catalog/mobileOpportunityService';
import {
  getProductCategoryRootNames,
  keepManualCategorySelection,
  matchCategoryByRules,
} from '../../../../../../../shared-utils/productCategoryResolution';
import { toTitleCase } from '../../../../../../../shared-utils/productText';
import { productTitleFieldsFromName } from '../../../../../../../shared-utils/productTitle';
import { getSelectedProductStockKind } from '../../../../../../../shared-utils/productSupplierStockOrigin';
import {
  filterOpportunitiesForProductKind,
  findSalvadoOpportunity,
} from '../../../../../../../shared-utils/productOpportunityRules';
import { inheritMobileSimpleVariationFromParent } from '../../../domain/productVariationParentSync';
import { getMobileVariationColorSummary } from '../../../domain/productCharacteristics';
import { filterProductFormCategories } from './productFormCategoryFiltering';
import { buildProductFormCategorySelection } from './productFormCategorySelection';

interface UseProductFormBasicTabParams {
  formData: any;
  setFormData: (fn: (prev: any) => any) => void;
  isExistingProduct: boolean;
  onNameValidationCleared?: () => void;
  onCategoryValidationCleared?: () => void;
  onCategoryNamesResolved?: (categoryIds: string[], names: string[]) => void;
  onFieldBlur?: (fieldName: string) => void;
}

const resolveCategoryIds = (data: { categoryIds?: unknown; categoryId?: unknown }): string[] => {
  if (Array.isArray(data.categoryIds) && data.categoryIds.length > 0) {
    return data.categoryIds;
  }
  return data.categoryId ? [String(data.categoryId)] : [];
};

/**
 * Centralizes state, catalog queries, category auto-detection and handlers for `ProductFormBasicTab`.
 */
export function useProductFormBasicTab({
  formData,
  setFormData,
  isExistingProduct,
  onNameValidationCleared,
  onCategoryValidationCleared,
  onCategoryNamesResolved,
  onFieldBlur,
}: UseProductFormBasicTabParams) {
  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [categoryHierarchyReady, setCategoryHierarchyReady] = useState(false);
  const [opportunities, setOpportunities] = useState<MobileOpportunity[]>([]);
  const [showOpportunityModal, setShowOpportunityModal] = useState(false);
  const [showCategoriesManager, setShowCategoriesManager] = useState(false);
  const autoAppliedNameRef = useRef('');

  useEffect(() => {
    if (!formData.hasVariations || !Array.isArray(formData.variations)) return;
    const colors = getMobileVariationColorSummary(formData.variations);
    if (colors && colors !== formData.colors) {
      setFormData((previous) => ({ ...previous, colors, noColors: false }));
    }
  }, [formData.hasVariations, formData.variations, formData.colors, setFormData]);

  const refreshCategories = useCallback(async () => {
    const { categoriesResult, environmentResult } =
      await fetchMobileProductFormCategoryOptions();

    if ('error' in categoriesResult) {
      console.warn('[ProductFormBasicTab] Erro ao carregar categorias:', categoriesResult.error);
      setCategoryHierarchyReady(false);
      Alert.alert(
        'Categorias indisponíveis',
        'Não foi possível atualizar as categorias. A lista anterior foi mantida.'
      );
      return;
    }

    const nextCategories = categoriesResult.data;
    if ('data' in environmentResult) {
      setCategories([
        ...nextCategories,
        ...environmentResult.data.map((environment) => ({
          id: environment.id,
          name: environment.name,
          type: 'environment',
          parents: [],
        })),
      ]);
      setCategoryHierarchyReady(true);
      return;
    }

    console.warn(
      '[ProductFormBasicTab] Erro ao carregar ambientes das categorias:',
      environmentResult.error
    );
    setCategoryHierarchyReady(false);
    Alert.alert(
      'Ambientes indisponíveis',
      'Não foi possível atualizar os vínculos das categorias. A lista anterior foi mantida.'
    );
  }, []);

  useEffect(() => {
    void refreshCategories();
    fetchMobileOpportunities().then(setOpportunities);
  }, [refreshCategories]);

  const setField = useCallback(
    (field: string, val: any) => setFormData((prev) => ({ ...prev, [field]: val })),
    [setFormData]
  );

  const filteredCategories = useMemo(
    () => filterProductFormCategories(categories),
    [categories]
  );

  const selectedCategoryIds = useMemo(
    () => resolveCategoryIds(formData),
    [formData.categoryIds, formData.categoryId]
  );
  const selectedCategoryKey = selectedCategoryIds.join('|');

  useEffect(() => {
    if (selectedCategoryIds.length === 0) return;
    const selectedCategoryNames = selectedCategoryIds
      .map((id) => categories.find((category) => category.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    if (selectedCategoryNames.length !== selectedCategoryIds.length) return;
    onCategoryNamesResolved?.(selectedCategoryIds, selectedCategoryNames);
  }, [categories, selectedCategoryIds, onCategoryNamesResolved]);

  useEffect(() => {
    if (!categoryHierarchyReady || selectedCategoryIds.length === 0) return;
    const availableEnvironments = getProductCategoryRootNames(selectedCategoryIds, categories);
    if (availableEnvironments.length === 0) return;

    setFormData((previous) => {
      if (resolveCategoryIds(previous).join('|') !== selectedCategoryKey) return previous;
      if (previous.environment) return previous;
      return { ...previous, environment: availableEnvironments[0] };
    });
  }, [categories, categoryHierarchyReady, selectedCategoryIds, selectedCategoryKey, setFormData]);

  const applySuggestedCategory = useCallback(
    (category: MobileCategory) => {
      setFormData((prev) => {
        const currentIds = resolveCategoryIds(prev);
        if (currentIds.length > 0) return prev;
        const categoryIds = keepManualCategorySelection(currentIds, category.id);
        const availableEnvironments = categoryHierarchyReady
          ? getProductCategoryRootNames(categoryIds, categories)
          : [];
        return {
          ...prev,
          categoryIds,
          categoryId: categoryIds[0] || '',
          category: category.name || '',
          categoryNames: category.name ? [category.name] : [],
          ...(categoryHierarchyReady
            ? {
                environment:
                  prev.environment && availableEnvironments.includes(prev.environment)
                    ? prev.environment
                    : availableEnvironments[0] || '',
              }
            : {}),
        };
      });
    },
    [categories, categoryHierarchyReady, setFormData]
  );

  useEffect(() => {
    const trimmedName = (formData.name || '').trim();
    if (!trimmedName || trimmedName.length < 3) return;
    if (resolveCategoryIds(formData).length > 0) return;
    if (autoAppliedNameRef.current === trimmedName) return;

    const timer = setTimeout(() => {
      const matchedCategory = matchCategoryByRules(trimmedName, filteredCategories);
      if (matchedCategory) {
        autoAppliedNameRef.current = trimmedName;
        applySuggestedCategory(matchedCategory as MobileCategory);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [formData.name, formData.categoryIds, formData.categoryId, filteredCategories, applySuggestedCategory]);

  const handleToggleCategory = useCallback(
    (cat: MobileCategory) => {
      const selection = buildProductFormCategorySelection({
        categoryIds: formData.categoryIds,
        categoryId: formData.categoryId,
        categoryIdToToggle: cat.id,
        categories,
        categoryHierarchy: categories,
        categoryHierarchyReady,
      });

      setFormData((prev) => ({
        ...prev,
        categoryIds: selection.nextIds,
        categoryId: selection.nextIds[0] || '',
        category: selection.categoryName,
        categoryNames: selection.categoryNames,
        ...(categoryHierarchyReady
          ? {
              environment:
                prev.environment && selection.availableEnvironments.includes(prev.environment)
                  ? prev.environment
                  : selection.availableEnvironments[0] || '',
            }
          : {}),
      }));
      if (selection.nextIds.length > 0) onCategoryValidationCleared?.();
    },
    [formData.categoryIds, formData.categoryId, categories, categoryHierarchyReady, setFormData, onCategoryValidationCleared]
  );

  const handleSelectOrigin = useCallback(
    (origin: 'normal' | 'salvado' | 'usado') => {
      const salvadoOpp = findSalvadoOpportunity(opportunities);
      setFormData((prev: any) => {
        const next = {
          ...prev,
          productKind: origin,
          condition: origin === 'salvado' ? 'salvado' : origin === 'usado' ? 'usado' : 'novo',
        };
        if (origin === 'salvado') {
          next.active = false;
          if (salvadoOpp) next.opportunityId = salvadoOpp.id;
        } else if (salvadoOpp && prev.opportunityId === salvadoOpp.id) {
          next.opportunityId = null;
        }
        return next;
      });
    },
    [opportunities, setFormData]
  );

  const variationCount = Array.isArray(formData.variations) ? formData.variations.length : 0;

  const handleSelectProductMode = useCallback(
    (hasVariations: boolean) => {
      if (!hasVariations && variationCount > 1) {
        Alert.alert(
          'Remova as variações extras',
          'Para tornar o produto simples, remova as variações extras na aba Variações. Ao restar uma, ela herdará a galeria completa de fotos.'
        );
        return;
      }
      setFormData((previous) => {
        const currentVariations = Array.isArray(previous.variations) ? previous.variations : [];
        const isConvertingSimpleProduct =
          hasVariations && !previous.hasVariations && currentVariations.length <= 1;
        const shouldInheritSimpleFields =
          !isExistingProduct &&
          !hasVariations &&
          Boolean(previous.hasVariations) &&
          currentVariations.length === 1;
        const shouldLinkSimpleGallery = !hasVariations && currentVariations.length === 1;
        return {
          ...previous,
          hasVariations,
          ...(isConvertingSimpleProduct ? { variableTechnicalFields: [] } : {}),
          ...(shouldLinkSimpleGallery
            ? {
                variations: [
                  shouldInheritSimpleFields
                    ? inheritMobileSimpleVariationFromParent(previous, currentVariations[0])
                    : {
                        ...currentVariations[0],
                        images: Array.isArray(previous.images) ? [...previous.images] : [],
                      },
                ],
              }
            : {}),
        };
      });
    },
    [variationCount, isExistingProduct, setFormData]
  );

  const handleNameChange = useCallback(
    (val: string) => {
      setFormData((prev) => ({
        ...prev,
        name: val,
        ...productTitleFieldsFromName(val),
      }));
    },
    [setFormData]
  );

  const handleNameBlur = useCallback(() => {
    onFieldBlur?.('name');
    if (String(formData.name || '').trim()) onNameValidationCleared?.();
    if (!formData.name) return;
    const formatted = toTitleCase(formData.name);
    if (formatted !== formData.name) {
      setFormData((prev) => ({
        ...prev,
        name: formatted,
        ...productTitleFieldsFromName(formatted),
      }));
    }
    if (selectedCategoryIds.length === 0) {
      const matchedCategory = matchCategoryByRules(formData.name, filteredCategories);
      if (matchedCategory) {
        autoAppliedNameRef.current = formData.name.trim();
        applySuggestedCategory(matchedCategory as MobileCategory);
      }
    }
  }, [
    onFieldBlur,
    formData.name,
    onNameValidationCleared,
    setFormData,
    selectedCategoryIds.length,
    filteredCategories,
    applySuggestedCategory,
  ]);

  const currentOrigin = getSelectedProductStockKind(formData.productKind);
  const selectedOpportunity = opportunities.find((o) => o.id === formData.opportunityId);
  const modalOpportunities = useMemo(
    () => filterOpportunitiesForProductKind(opportunities, formData.productKind),
    [opportunities, formData.productKind]
  );
  const isOpportunityDisabled =
    formData.itemType !== 'service' &&
    (!formData.productKind || formData.productKind === 'salvado');

  return {
    categories,
    filteredCategories,
    selectedCategoryIds,
    selectedOpportunity,
    modalOpportunities,
    showOpportunityModal,
    setShowOpportunityModal,
    showCategoriesManager,
    setShowCategoriesManager,
    refreshCategories,
    setField,
    handleToggleCategory,
    handleSelectOrigin,
    handleSelectProductMode,
    handleNameChange,
    handleNameBlur,
    isNormal: currentOrigin === 'normal',
    isSalvado: currentOrigin === 'salvado',
    isUsado: currentOrigin === 'usado',
    isMultiVariationMode: Boolean(formData.hasVariations) || variationCount > 1,
    isOpportunityDisabled,
  };
}
