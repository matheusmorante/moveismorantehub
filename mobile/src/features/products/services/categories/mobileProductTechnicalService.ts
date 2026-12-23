import { supabase } from '../../../../services/supabaseClient';
import { readProductTechnicalCategoryRows } from '../../../../../../shared-utils/productTechnicalCategoryRows';
import {
  isExcludedProductTechnicalField,
  isRequiredCharacteristicName,
  isWeightCharacteristicName,
} from '../../domain/productCharacteristics';
import { isWeightCapacityCharacteristic } from '../../../../../../shared-utils/productTechnicalFieldRules';
import { deduplicateProductTechnicalValueAliasFields } from '../../../../../../shared-utils/productTechnicalValueAliases';
import { isProductMeasureCharacteristic } from '../../../../../../shared-utils/productAiAttributeTypes';
import { sortProductCharacteristicGroups } from '../../../../../../shared-utils/productCharacteristicGroupOrder';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';

export interface MobileTechnicalFieldOption {
  readonly id: string;
  readonly value: string;
  readonly attribute_id: string;
}

export interface MobileProductTechnicalField {
  readonly id: string;
  readonly name: string;
  readonly active: boolean | null;
  readonly data_type: string | null;
  readonly decimal_places: 1 | 2 | 3 | null;
  readonly unit: string | null;
  readonly categoryIds: string[];
  readonly groupId?: string;
  readonly groupName?: string;
  readonly dependency?: {
    referenceAttributeId: string;
    operator:
      | 'contains'
      | 'not_contains'
      | 'equals'
      | 'not_equals'
      | 'greater_than'
      | 'greater_or_equal'
      | 'less_than'
      | 'less_or_equal';
    value: string;
  } | null;
  readonly dependencyAlternatives?: Array<NonNullable<MobileProductTechnicalField['dependency']>>;
  readonly dependencyLogic?: 'all' | 'any';
  readonly categoryApplications?: Array<{
    categoryId: string;
    application: 'unavailable' | 'optional' | 'required';
    showByDefault?: boolean;
  }>;
  readonly requiredCategoryIds?: string[];
  readonly isRequired: boolean;
  readonly isRequiredForProduct?: boolean;
  readonly isCustom: boolean;
  readonly options: MobileTechnicalFieldOption[];
}

interface TechnicalAttributeRow {
  readonly id: string;
  readonly name: string;
  readonly active: boolean | null;
  readonly data_type: string | null;
  readonly unit: string | null;
  readonly configuration?: Record<string, unknown> | null;
  readonly is_custom?: boolean | null;
  readonly decimal_places?: number | null;
  readonly group_id?: string | null;
  readonly dependency_attribute_id?: string | null;
  readonly dependency_operator?: string | null;
  readonly dependency_value?: string | null;
}

interface ProductCharacteristicGroupRow {
  readonly id: string;
  readonly name: string;
}

interface ProductCharacteristicDependencyRow {
  readonly attribute_id: string;
  readonly reference_attribute_id: string;
  readonly operator: NonNullable<MobileProductTechnicalField['dependency']>['operator'];
  readonly value: string;
}

const BASE_ATTRIBUTE_COLUMNS = ['id', 'name', 'active', 'data_type', 'unit'] as const;
const OPTIONAL_ATTRIBUTE_COLUMNS = [
  'configuration',
  'is_custom',
  'decimal_places',
  'group_id',
  'dependency_attribute_id',
  'dependency_operator',
  'dependency_value',
] as const;
const TECHNICAL_FIELDS_TIMEOUT_MS = 15_000;
const TECHNICAL_FIELDS_CACHE_TTL_MS = 5 * 60 * 1000;

interface TechnicalOptionRow extends MobileTechnicalFieldOption {
  readonly sort_order?: number | null;
  readonly active?: boolean | null;
}

const cachedMobileDefinitions = new Map<
  string,
  {
    data: MobileProductTechnicalField[];
    timestamp: number;
    categoryLinksVerified: boolean;
  }
>();
const inFlightMobileDefinitions = new Map<string, Promise<MobileProductTechnicalField[]>>();

let cachedMobileAttributes: { data: TechnicalAttributeRow[]; timestamp: number } | null = null;
let inFlightMobileAttributes: Promise<TechnicalAttributeRow[]> | null = null;
let cachedMobileOptions: { data: TechnicalOptionRow[]; timestamp: number } | null = null;
let inFlightMobileOptions: Promise<TechnicalOptionRow[]> | null = null;
let cachedMobileDependencies: {
  data: ProductCharacteristicDependencyRow[];
  timestamp: number;
} | null = null;
let inFlightMobileDependencies: Promise<ProductCharacteristicDependencyRow[]> | null = null;
let cachedMobileGroups: { data: ProductCharacteristicGroupRow[]; timestamp: number } | null = null;
let inFlightMobileGroups: Promise<ProductCharacteristicGroupRow[]> | null = null;

export const invalidateMobileProductTechnicalFieldsCache = () => {
  cachedMobileDefinitions.clear();
  inFlightMobileDefinitions.clear();
  cachedMobileAttributes = null;
  inFlightMobileAttributes = null;
  cachedMobileOptions = null;
  inFlightMobileOptions = null;
  cachedMobileDependencies = null;
  inFlightMobileDependencies = null;
  cachedMobileGroups = null;
  inFlightMobileGroups = null;
};

const isMissingRelationError = (error: { code?: string | null; message?: string | null }, relation: string) =>
  error.code === '42P01' ||
  error.code === 'PGRST205' ||
  (String(error.message ?? '').includes(relation) &&
    /(could not find|does not exist|not found)/i.test(String(error.message ?? '')));

const isMissingColumnError = (error: { code?: string | null; message?: string | null }) =>
  error.code === '42703' ||
  error.code === 'PGRST204' ||
  /column .* (does not exist|not found)|could not find .* column/i.test(String(error.message ?? ''));

const getMissingOptionalColumn = (error: { message?: string | null }, columns: readonly string[]) => {
  const message = String(error.message ?? '').toLocaleLowerCase('en-US');
  return columns.find((column) => message.includes(column.toLocaleLowerCase('en-US')));
};

const loadMobileGlobalAttributes = async (
  forceRefresh?: boolean
): Promise<TechnicalAttributeRow[]> => {
  const now = Date.now();
  if (!forceRefresh) {
    if (cachedMobileAttributes && now - cachedMobileAttributes.timestamp < TECHNICAL_FIELDS_CACHE_TTL_MS) {
      return cachedMobileAttributes.data;
    }
    if (inFlightMobileAttributes) {
      return inFlightMobileAttributes;
    }
  }

  const request = (async () => {
    try {
      let optionalColumns: string[] = [...OPTIONAL_ATTRIBUTE_COLUMNS];
      let attributes: TechnicalAttributeRow[] | null = null;
      for (;;) {
        const columns = [...BASE_ATTRIBUTE_COLUMNS, ...optionalColumns].join(', ');
        const attributeQuery = await withTimeout(
          supabase.from('attributes').select(columns).order('name'),
          TECHNICAL_FIELDS_TIMEOUT_MS,
          null,
          'mobile-product:technical-attributes',
        );
        if (!attributeQuery) throw new Error('Tempo esgotado ao carregar características técnicas.');
        if (!attributeQuery.error) {
          attributes = attributeQuery.data;
          break;
        }
        if (!isMissingColumnError(attributeQuery.error) || optionalColumns.length === 0) {
          throw attributeQuery.error;
        }
        const missingColumn = getMissingOptionalColumn(attributeQuery.error, optionalColumns);
        optionalColumns = missingColumn
          ? optionalColumns.filter((column) => column !== missingColumn)
          : optionalColumns.slice(0, -1);
      }
      const resolved = attributes ?? [];
      cachedMobileAttributes = { data: resolved, timestamp: Date.now() };
      return resolved;
    } finally {
      inFlightMobileAttributes = null;
    }
  })();

  inFlightMobileAttributes = request;
  return request;
};

const loadMobileGlobalOptions = async (
  forceRefresh?: boolean
): Promise<TechnicalOptionRow[]> => {
  const now = Date.now();
  if (!forceRefresh) {
    if (cachedMobileOptions && now - cachedMobileOptions.timestamp < TECHNICAL_FIELDS_CACHE_TTL_MS) {
      return cachedMobileOptions.data;
    }
    if (inFlightMobileOptions) {
      return inFlightMobileOptions;
    }
  }

  const request = (async () => {
    try {
      const optionsResult = await withTimeout(
        supabase
          .from('attribute_values')
          .select('id, attribute_id, value, sort_order, active')
          // Match the local rule (only false is inactive) before the 10,000-row cap.
          .or('active.is.null,active.eq.true')
          .limit(10000),
        TECHNICAL_FIELDS_TIMEOUT_MS,
        null,
        'mobile-product:technical-option-values',
      );
      if (!optionsResult) throw new Error('Tempo esgotado ao carregar relações das características.');

      const shouldRetryOptionsQuery = Boolean(
        optionsResult.error &&
          (optionsResult.error.code === '42703' ||
            optionsResult.error.message?.includes('sort_order') ||
            optionsResult.error.message?.includes('active'))
      );
      const missingOptionalOptionColumn = shouldRetryOptionsQuery
        ? getMissingOptionalColumn(optionsResult.error ?? {}, ['active', 'sort_order'])
        : undefined;
      const loadOptionsFallback = (includeActiveFilter: boolean) =>
        includeActiveFilter
          ? withTimeout(
              supabase
                .from('attribute_values')
                .select('id, attribute_id, value, active')
                .or('active.is.null,active.eq.true')
                .limit(10000),
              TECHNICAL_FIELDS_TIMEOUT_MS,
              null,
              'mobile-product:technical-option-values-fallback',
            )
          : withTimeout(
              supabase.from('attribute_values').select('id, attribute_id, value').limit(10000),
              TECHNICAL_FIELDS_TIMEOUT_MS,
              null,
              'mobile-product:technical-option-values-fallback',
            );
      // If only sort_order is missing, keep filtering by active in the reduced projection.
      // If the older schema also lacks active, retry the pre-existing compact fallback below.
      const fallbackUsesActiveFilter = missingOptionalOptionColumn === 'sort_order';
      const fallbackOptionsResult = shouldRetryOptionsQuery
        ? await loadOptionsFallback(fallbackUsesActiveFilter)
        : null;
      if (shouldRetryOptionsQuery && !fallbackOptionsResult) {
        throw new Error('Tempo esgotado ao carregar opções de características.');
      }
      const needsCompactLegacyFallback = Boolean(
        fallbackUsesActiveFilter &&
          fallbackOptionsResult?.error &&
          isMissingColumnError(fallbackOptionsResult.error) &&
          getMissingOptionalColumn(fallbackOptionsResult.error, ['active']) === 'active',
      );
      const compactLegacyFallbackResult = needsCompactLegacyFallback
        ? await loadOptionsFallback(false)
        : null;
      if (needsCompactLegacyFallback && !compactLegacyFallbackResult) {
        throw new Error('Tempo esgotado ao carregar opções de características.');
      }
      const resolvedFallbackOptionsResult =
        compactLegacyFallbackResult ?? fallbackOptionsResult;
      const optionResult = resolvedFallbackOptionsResult ?? optionsResult;

      if (optionResult.error) throw optionResult.error;
      const resolved = ((optionResult.data ?? []) as TechnicalOptionRow[]).filter(
        (option) => option.active !== false,
      );
      cachedMobileOptions = { data: resolved, timestamp: Date.now() };
      return resolved;
    } finally {
      inFlightMobileOptions = null;
    }
  })();

  inFlightMobileOptions = request;
  return request;
};

const loadMobileGlobalDependencies = async (
  forceRefresh?: boolean
): Promise<ProductCharacteristicDependencyRow[]> => {
  const now = Date.now();
  if (!forceRefresh) {
    if (
      cachedMobileDependencies &&
      now - cachedMobileDependencies.timestamp < TECHNICAL_FIELDS_CACHE_TTL_MS
    ) {
      return cachedMobileDependencies.data;
    }
    if (inFlightMobileDependencies) {
      return inFlightMobileDependencies;
    }
  }

  const request = (async () => {
    try {
      const dependenciesResult = await withTimeout(
        supabase
          .from('attribute_dependency_alternatives')
          .select('attribute_id, reference_attribute_id, operator, value')
          .limit(10000),
        TECHNICAL_FIELDS_TIMEOUT_MS,
        null,
        'mobile-product:technical-dependencies',
      );
      if (!dependenciesResult) {
        throw new Error('Tempo esgotado ao carregar relações das características.');
      }
      const dependenciesError = dependenciesResult.error;
      const dependencyAlternativesTableMissing = Boolean(
        dependenciesError && isMissingRelationError(dependenciesError, 'attribute_dependency_alternatives'),
      );
      if (dependenciesError && !dependencyAlternativesTableMissing) throw dependenciesError;
      const resolved = dependencyAlternativesTableMissing
        ? []
        : ((dependenciesResult.data ?? []) as ProductCharacteristicDependencyRow[]);
      cachedMobileDependencies = { data: resolved, timestamp: Date.now() };
      return resolved;
    } finally {
      inFlightMobileDependencies = null;
    }
  })();

  inFlightMobileDependencies = request;
  return request;
};

const loadMobileGlobalGroups = async (
  forceRefresh?: boolean
): Promise<ProductCharacteristicGroupRow[]> => {
  const now = Date.now();
  if (!forceRefresh) {
    if (cachedMobileGroups && now - cachedMobileGroups.timestamp < TECHNICAL_FIELDS_CACHE_TTL_MS) {
      return cachedMobileGroups.data;
    }
    if (inFlightMobileGroups) {
      return inFlightMobileGroups;
    }
  }

  const request = (async () => {
    try {
      const groupsResult = await withTimeout(
        supabase.from('attribute_groups').select('id, name').limit(10000),
        TECHNICAL_FIELDS_TIMEOUT_MS,
        null,
        'mobile-product:technical-groups',
      );
      if (!groupsResult) {
        throw new Error('Tempo esgotado ao carregar relações das características.');
      }
      const groupsError = groupsResult.error;
      const groupsTableMissing = Boolean(
        groupsError && isMissingRelationError(groupsError, 'attribute_groups'),
      );
      if (groupsError && !groupsTableMissing) throw groupsError;
      const resolved = groupsTableMissing
        ? []
        : sortProductCharacteristicGroups(
            ((groupsResult.data ?? []) as ProductCharacteristicGroupRow[]).map((group) => ({
              id: String(group.id),
              name: String(group.name),
            })),
          );
      cachedMobileGroups = { data: resolved, timestamp: Date.now() };
      return resolved;
    } finally {
      inFlightMobileGroups = null;
    }
  })();

  inFlightMobileGroups = request;
  return request;
};

export const fetchMobileProductTechnicalFields = async (
  fetchOptions: {
    categoryIds?: readonly string[];
    requireCategoryLinks?: boolean;
    includeOptionValues?: boolean;
    forceRefresh?: boolean;
  } = {}
): Promise<MobileProductTechnicalField[]> => {
  const categoryIds = fetchOptions.categoryIds === undefined
    ? undefined
    : [...new Set(fetchOptions.categoryIds.map((id) => id.trim()).filter(Boolean))].sort();
  const includeOptionValues = fetchOptions.includeOptionValues !== false;
  const cacheKey = JSON.stringify([includeOptionValues, categoryIds ?? 'all']);
  const now = Date.now();
  if (!fetchOptions.forceRefresh) {
    const cached = cachedMobileDefinitions.get(cacheKey);
    if (
      cached &&
      now - cached.timestamp < TECHNICAL_FIELDS_CACHE_TTL_MS &&
      (!fetchOptions.requireCategoryLinks || cached.categoryLinksVerified)
    ) {
      return cached.data;
    }
    const pending = inFlightMobileDefinitions.get(cacheKey);
    if (pending) {
      const inFlight = await pending;
      if (
        !fetchOptions.requireCategoryLinks ||
        cachedMobileDefinitions.get(cacheKey)?.categoryLinksVerified
      ) {
        return inFlight;
      }
      return fetchMobileProductTechnicalFields({ ...fetchOptions, forceRefresh: true });
    }
  }

  const fetchPromise = (async () => {
    try {
      const attributes = await loadMobileGlobalAttributes(fetchOptions.forceRefresh);
      const attributesWithDependencies = attributes.filter(
        (attribute) => attribute.dependency_attribute_id && attribute.dependency_operator && attribute.dependency_value != null,
      );
      const selectCategoryLinks = () => supabase
        .from('category_attributes')
        .select('attribute_id, category_id, is_required');
      const selectCategoryApplications = () => supabase
        .from('attribute_category_applications')
        .select('attribute_id, category_id, application, show_by_default');

      const [
        options,
        categoryLinksResult,
        categoryApplicationsResult,
        dependencyAlternatives,
        groups,
      ] = await Promise.all([
        includeOptionValues
          ? loadMobileGlobalOptions(fetchOptions.forceRefresh)
          : Promise.resolve<TechnicalOptionRow[]>([]),
        withTimeout(
          categoryIds === undefined
            ? selectCategoryLinks().limit(10000)
            : readProductTechnicalCategoryRows(categoryIds, (ids, from, to) =>
                selectCategoryLinks()
                  .in('category_id', ids)
                  .eq('is_required', true)
                  .order('attribute_id')
                  .order('category_id')
                  .range(from, to)
              ),
          TECHNICAL_FIELDS_TIMEOUT_MS,
          null,
          'mobile-product:technical-category-links',
        ),
        withTimeout(
          categoryIds === undefined
            ? selectCategoryApplications().limit(10000)
            : readProductTechnicalCategoryRows(categoryIds, (ids, from, to) =>
                selectCategoryApplications()
                  .in('category_id', ids)
                  .order('attribute_id')
                  .order('category_id')
                  .range(from, to)
              ),
          TECHNICAL_FIELDS_TIMEOUT_MS,
          null,
          'mobile-product:technical-category-applications',
        ),
        attributesWithDependencies.length
          ? loadMobileGlobalDependencies(fetchOptions.forceRefresh)
          : Promise.resolve<ProductCharacteristicDependencyRow[]>([]),
        attributes.some((attribute) => attribute.group_id)
          ? loadMobileGlobalGroups(fetchOptions.forceRefresh)
          : Promise.resolve<ProductCharacteristicGroupRow[]>([]),
      ]);
      if (!categoryLinksResult || !categoryApplicationsResult) {
        throw new Error('Tempo esgotado ao carregar relações das características.');
      }
      const { data: categoryLinks, error: categoryLinksError } = categoryLinksResult;
      const { data: rawCategoryApplications, error: categoryApplicationsError } = categoryApplicationsResult;
      const categoryApplicationsErrorMessage = String(categoryApplicationsError?.message || '');
      const categoryApplicationsTableMissing = Boolean(
        categoryApplicationsError &&
        (categoryApplicationsError.code === '42P01' ||
          categoryApplicationsError.code === 'PGRST205' ||
          (categoryApplicationsErrorMessage.includes('attribute_category_applications') &&
            /(could not find|does not exist|not found)/i.test(categoryApplicationsErrorMessage)))
      );
      if (categoryApplicationsError && !categoryApplicationsTableMissing) {
        throw categoryApplicationsError;
      }
      const categoryApplications = categoryApplicationsTableMissing
        ? undefined
        : rawCategoryApplications;
      const groupNamesById = new Map(groups.map((group) => [group.id, group.name]));
      if (categoryLinksError && fetchOptions.requireCategoryLinks) throw categoryLinksError;

      const FIRMNESS_OPTION_ORDER = ['macio', 'médio', 'firme'];

      const mappedFields: MobileProductTechnicalField[] = attributes
        .filter((attribute) => !isExcludedProductTechnicalField(attribute.name))
        .map((attribute) => {
          const normalizedName = String(attribute.name).trim().toLocaleLowerCase('pt-BR');
          const isWeight =
            isWeightCharacteristicName(attribute.name) ||
            isWeightCapacityCharacteristic(attribute.name) ||
            attribute.data_type === 'weight';
          const isMeasure = isProductMeasureCharacteristic(attribute.name);
          const isFirmnessField = normalizedName === 'nível de firmeza do estofamento';
          const links = (categoryLinks ?? []).filter((link) => link.attribute_id === attribute.id);
          const applications = categoryApplications?.filter(
            (application) => application.attribute_id === attribute.id
          );
          const values = (options ?? [])
            .filter((option) => option.attribute_id === attribute.id)
            .map((option) => ({
              ...option,
              sort_order: option.sort_order ?? null,
            }));
          const orderedValues = values.sort((left, right) => {
            if (left.sort_order != null || right.sort_order != null) {
              return (
                (left.sort_order ?? Number.MAX_SAFE_INTEGER) -
                (right.sort_order ?? Number.MAX_SAFE_INTEGER)
              );
            }
            if (isFirmnessField) {
              return (
                FIRMNESS_OPTION_ORDER.indexOf(left.value.trim().toLocaleLowerCase('pt-BR')) -
                FIRMNESS_OPTION_ORDER.indexOf(right.value.trim().toLocaleLowerCase('pt-BR'))
              );
            }
            return left.value.localeCompare(right.value, 'pt-BR', {
              numeric: true,
              sensitivity: 'base',
            });
          });
          const dependency =
            attribute.dependency_attribute_id &&
            attribute.dependency_operator &&
            attribute.dependency_value != null
              ? {
                  referenceAttributeId: String(attribute.dependency_attribute_id),
                  operator: attribute.dependency_operator as NonNullable<MobileProductTechnicalField['dependency']>['operator'],
                  value: String(attribute.dependency_value),
                }
              : null;
          const alternatives = dependencyAlternatives
            .filter((candidate) => candidate.attribute_id === attribute.id)
            .map((candidate) => ({
              referenceAttributeId: String(candidate.reference_attribute_id),
              operator: candidate.operator,
              value: String(candidate.value),
            }));
          const configuredDependencyLogic = attribute.configuration?.dependencyLogic;

          return {
            ...attribute,
            categoryIds: applications
              ? applications
                  .filter((application) => application.application !== 'unavailable')
                  .map((application) => String(application.category_id))
              : links.map((link) => String(link.category_id)),
            ...(applications
              ? {
                  categoryApplications: applications.map((application) => ({
                    categoryId: String(application.category_id),
                    application: application.application as 'unavailable' | 'optional' | 'required',
                    ...(application.show_by_default === true ? { showByDefault: true } : {}),
                  })),
                }
              : {}),
            requiredCategoryIds: links
              .filter(
                (link) =>
                  link.is_required &&
                  !isWeightCharacteristicName(attribute.name) &&
                  !isWeightCapacityCharacteristic(attribute.name)
              )
              .map((link) => link.category_id),
            decimal_places:
              isWeight
                ? 1
                : attribute.decimal_places === 1 ||
                    attribute.decimal_places === 2 ||
                    attribute.decimal_places === 3
                  ? attribute.decimal_places
                  : null,
            data_type: isMeasure
              ? 'measure'
              : isWeightCapacityCharacteristic(attribute.name)
                ? 'weight'
                : attribute.data_type,
            unit: attribute.unit || (isMeasure ? 'cm' : isWeight ? 'kg' : null),
            isRequired: isRequiredCharacteristicName(attribute.name),
            isRequiredForProduct: isRequiredCharacteristicName(attribute.name),
            isCustom: Boolean(attribute.is_custom),
            groupId: attribute.group_id ? String(attribute.group_id) : undefined,
            groupName: attribute.group_id ? groupNamesById.get(String(attribute.group_id)) : undefined,
            dependency,
            dependencyAlternatives: alternatives,
            dependencyLogic:
              configuredDependencyLogic === 'all' || configuredDependencyLogic === 'any'
                ? configuredDependencyLogic
                : undefined,
            options: orderedValues,
          };
        });

      const result = deduplicateProductTechnicalValueAliasFields<MobileProductTechnicalField>(mappedFields);
      cachedMobileDefinitions.set(cacheKey, {
        data: result,
        timestamp: Date.now(),
        categoryLinksVerified: !categoryLinksError && !categoryApplicationsError,
      });
      return result;
    } finally {
      inFlightMobileDefinitions.delete(cacheKey);
    }
  })();

  inFlightMobileDefinitions.set(cacheKey, fetchPromise);
  return fetchPromise;
};
