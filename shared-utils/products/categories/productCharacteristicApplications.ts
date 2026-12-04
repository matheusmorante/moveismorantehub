import {
  isAlwaysAddedOptionalIdentityCharacteristicName,
  isCatalogNeverRequiredCharacteristicName,
} from '../../catalogPublication/requiredCharacteristicPolicy';

export type ProductCharacteristicApplication = 'unavailable' | 'optional' | 'required';

export interface ProductCategoryApplicationField {
  readonly name?: string;
  readonly categoryApplications?: readonly {
    readonly categoryId: string;
    readonly application: ProductCharacteristicApplication;
    readonly showByDefault?: boolean;
  }[];
  readonly categoryIds?: readonly string[];
  readonly requiredProductCategoryIds?: readonly string[];
  readonly isRequired?: boolean;
}

/** Optional characteristics configured to appear when any selected category applies. */
export const isOptionalCharacteristicAddedByDefault = (
  field: ProductCategoryApplicationField,
  categoryIds: readonly string[],
): boolean => {
  const selected = new Set(categoryIds.map(String));
  if (selected.size > 0 && field.name && isAlwaysAddedOptionalIdentityCharacteristicName(field.name)) {
    return true;
  }
  return field.categoryApplications?.some((item) =>
    selected.has(String(item.categoryId)) &&
    item.application === 'optional' &&
    item.showByDefault === true
  ) ?? false;
};

/** Resolve one characteristic's applicability for the product's selected categories. */
export const resolveProductCharacteristicApplication = (
  field: ProductCategoryApplicationField,
  categoryIds: readonly string[],
): ProductCharacteristicApplication => {
  const selectedCategories = new Set(categoryIds.map(String));
  const configuredApplications = field.categoryApplications?.filter((item) =>
    selectedCategories.has(String(item.categoryId))
  ) ?? [];
  const neverRequired = Boolean(
    field.name && isCatalogNeverRequiredCharacteristicName(field.name)
  );

  if (field.name && isAlwaysAddedOptionalIdentityCharacteristicName(field.name)) return 'optional';

  if (configuredApplications.length > 0) {
    if (configuredApplications.some((item) => item.application === 'required')) {
      return neverRequired ? 'optional' : 'required';
    }
    if (configuredApplications.some((item) => item.application === 'optional')) return 'optional';
  }

  if (Array.isArray(field.categoryApplications)) {
    // A newly added category without an explicit row keeps the ERP's optional default.
    if (selectedCategories.size > configuredApplications.length) return 'optional';
    return 'unavailable';
  }

  if (field.requiredProductCategoryIds?.some((id) => selectedCategories.has(String(id)))) {
    return neverRequired ? 'optional' : 'required';
  }
  if (field.categoryIds?.some((id) => selectedCategories.has(String(id)))) return 'optional';
  if (field.isRequired) return neverRequired ? 'optional' : 'required';

  return 'unavailable';
};
