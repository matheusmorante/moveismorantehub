import { withCatalogAttributesLoadTimeout } from '../../../../../../../shared-utils/catalogAttributesLoadTimeout';
import { inferAttributeDataType } from '../../../../../../../shared-utils/attributeDataType';
import { normalizeCharacteristicFillConfiguration } from '../../../../../../../shared-utils/characteristicFormRules';
import { isCatalogNeverRequiredCharacteristicName } from '../../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { buildAccentInsensitiveWordsRegex, matchesSearchText } from '../../../../../../../shared-utils/core/searchText';
import { isCategoryAttributeSelectable } from '../../../../../../../shared-utils/categoryAttributeSelection';
import { supabase } from '../../../../../services/supabaseClient';
import { isWeightCharacteristicName } from '../../../domain/productCharacteristics';
import {
  fetchAllAttributeRows,
  isMissingColumn,
  type MobileAttribute,
  type MobileAttributeValue,
} from './mobileAttributeTypes';

const fetchAttributeRows = async () => {
  const fetchWithColumns = (columns: string) => fetchAllAttributeRows((firstRow, lastRow) =>
    supabase
      .from('attributes')
      .select(columns)
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(firstRow, lastRow)
  );

  const optionalColumns = ['configuration', 'decimal_places', 'is_custom', 'is_globally_required'];
  let columns = ['id', 'name', 'active', 'data_type', 'unit', ...optionalColumns];
  let query = await fetchWithColumns(columns.join(', '));
  while (query.error) {
    const missingColumn = optionalColumns.find(
      (column) => columns.includes(column) && isMissingColumn(query.error, column)
    );
    if (!missingColumn) break;
    columns = columns.filter((column) => column !== missingColumn);
    query = await fetchWithColumns(columns.join(', '));
  }
  if (query.error) throw query.error;
  return query.data;
};

const fetchAttributeValues = async (attributeId?: string) => {
  const fetchWithColumns = (columns: string) => fetchAllAttributeRows((firstRow, lastRow) => {
    let query = supabase
      .from('attribute_values')
      .select(columns);
    if (attributeId) query = query.eq('attribute_id', attributeId);
    return query.order('id', { ascending: true }).range(firstRow, lastRow);
  });

  let columns = ['id', 'attribute_id', 'value', 'sort_order', 'active'];
  let query = await fetchWithColumns(columns.join(', '));
  for (const optionalColumn of ['sort_order', 'active']) {
    if (!isMissingColumn(query.error, optionalColumn)) continue;
    columns = columns.filter((column) => column !== optionalColumn);
    query = await fetchWithColumns(columns.join(', '));
  }
  if (query.error) throw query.error;
  return query.data;
};

const fetchAttributeValueSummaries = async () => {
  const fetchWithColumns = (columns: string) => fetchAllAttributeRows((firstRow, lastRow) =>
    supabase
      .from('attribute_values')
      .select(columns)
      .order('id', { ascending: true })
      .range(firstRow, lastRow)
  );
  let query = await fetchWithColumns('attribute_id, active');
  if (isMissingColumn(query.error, 'active')) {
    query = await fetchWithColumns('attribute_id');
  }
  if (query.error) throw query.error;
  return query.data;
};

const mapMobileAttributeOptions = (rows: any[], attributeId: string): MobileAttributeValue[] => {
  const options: MobileAttributeValue[] = rows
    .filter((value: any) => String(value.attribute_id) === attributeId)
    .map((value: any) => ({
      id: String(value.id),
      value: String(value.value),
      attribute_id: String(value.attribute_id),
      sortOrder: Number.isInteger(value.sort_order) ? value.sort_order : undefined,
      active: value.active !== false,
    }));
  return options.some((option) => option.sortOrder !== undefined)
    ? options.sort(
        (left, right) =>
          (left.sortOrder ?? Number.MAX_SAFE_INTEGER) - (right.sortOrder ?? Number.MAX_SAFE_INTEGER)
      )
    : options.sort((left, right) => left.value.localeCompare(right.value, 'pt-BR', {
        numeric: true,
        sensitivity: 'base',
      }));
};

export const fetchMobileAttributeOptions = async (attributeId: string): Promise<MobileAttributeValue[]> =>
  mapMobileAttributeOptions(
    await withCatalogAttributesLoadTimeout(
      fetchAttributeValues(attributeId),
      'mobile:product-attributes:options',
    ),
    attributeId,
  );

const fetchMobileAttributesWithOptionMode = async (
  includeOptionValues: boolean,
): Promise<MobileAttribute[]> => {
  const [attributes, values, categoriesResult] = await withCatalogAttributesLoadTimeout(
    Promise.all([
      fetchAttributeRows(),
      includeOptionValues ? fetchAttributeValues() : fetchAttributeValueSummaries(),
      fetchAllAttributeRows((firstRow, lastRow) =>
        supabase
          .from('category_attributes')
          .select('attribute_id, category_id, is_required')
          .order('attribute_id', { ascending: true })
          .order('category_id', { ascending: true })
          .range(firstRow, lastRow)
      ),
    ]),
    'mobile:product-attributes:catalog',
  );

  if (categoriesResult.error) {
    console.warn(
      '[MobileAttributeService] Aviso ao buscar vínculos de categorias:',
      categoriesResult.error
    );
  }

  const attributeRows = attributes ?? [];
  const valueRows = values ?? [];
  const optionCounts = new Map<string, { optionCount: number; activeOptionCount: number }>();
  for (const value of valueRows) {
    const attributeId = String(value.attribute_id);
    const count = optionCounts.get(attributeId) ?? { optionCount: 0, activeOptionCount: 0 };
    count.optionCount += 1;
    if (value.active !== false) count.activeOptionCount += 1;
    optionCounts.set(attributeId, count);
  }
  const mapped: MobileAttribute[] = attributeRows.map((attribute: any) => {
    const counts = optionCounts.get(String(attribute.id));
    const dataType = inferAttributeDataType(attribute.name, attribute.data_type || attribute.dataType);
    return {
      id: String(attribute.id),
      name: attribute.name,
      active: attribute.active ?? true,
      dataType,
      decimalPlaces:
        isWeightCharacteristicName(attribute.name) || attribute.data_type === 'weight'
          ? 1
          : attribute.decimal_places === 1 ||
            attribute.decimal_places === 2 ||
            attribute.decimal_places === 3
            ? attribute.decimal_places
            : undefined,
      isGloballyRequired:
        !isCatalogNeverRequiredCharacteristicName(attribute.name) &&
        Boolean(attribute.is_globally_required ?? attribute.isGloballyRequired),
      isCustom: Boolean(attribute.is_custom ?? attribute.isCustom),
      unit: attribute.unit || '',
      configuration: normalizeCharacteristicFillConfiguration(
        dataType,
        attribute.configuration,
      ),
      ...(includeOptionValues ? {} : {
        optionCount: counts?.optionCount ?? 0,
        activeOptionCount: counts?.activeOptionCount ?? 0,
        optionsLoaded: false,
      }),
      options: includeOptionValues
        ? mapMobileAttributeOptions(valueRows, String(attribute.id))
        : [],
      categoryAttributes: categoriesResult.error
        ? undefined
        : (categoriesResult.data ?? [])
            .filter((link) => String(link.attribute_id) === String(attribute.id))
            .map((link) => ({
              categoryId: String(link.category_id),
              isRequired:
                !isCatalogNeverRequiredCharacteristicName(attribute.name) && Boolean(link.is_required),
            })),
    };
  });

  return mapped.sort((left, right) =>
    left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' })
  );
};

export const fetchMobileAttributes = async (): Promise<MobileAttribute[]> =>
  fetchMobileAttributesWithOptionMode(true);

export const fetchMobileAttributeSummaries = async (): Promise<MobileAttribute[]> =>
  fetchMobileAttributesWithOptionMode(false);

/** Searches only the fields the category picker displays, after the user has entered a query. */
export const searchMobileCategoryAttributes = async (
  searchTerm: string,
): Promise<Array<Pick<MobileAttribute, 'id' | 'name'>>> => {
  const normalizedSearch = searchTerm.trim();
  if (normalizedSearch.length < 2) return [];

  const regex = buildAccentInsensitiveWordsRegex(normalizedSearch);
  const result = await withCatalogAttributesLoadTimeout(
    fetchAllAttributeRows((firstRow, lastRow) =>
      supabase
        .from('attributes')
        .select('id, name')
        .filter('name', 'imatch', regex)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(firstRow, lastRow)
    ),
    'mobile:category-attributes:search',
  );
  if (result.error) throw result.error;

  return (result.data ?? [])
    .filter((attribute) => isCategoryAttributeSelectable(String(attribute.name)))
    .filter((attribute) => matchesSearchText(String(attribute.name), normalizedSearch))
    .map((attribute) => ({ id: String(attribute.id), name: String(attribute.name) }))
    .sort((left, right) => left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }));
};
