import { toTitleCase } from '../../../../../../../shared-utils/productText';
import { withCatalogAttributesLoadTimeout } from '../../../../../../../shared-utils/catalogAttributesLoadTimeout';
import { inferAttributeDataType, normalizeAttributeDataType } from '../../../../../../../shared-utils/attributeDataType';
import { normalizeCharacteristicFillConfiguration } from '../../../../../../../shared-utils/characteristicFormRules';
import { isCatalogNeverRequiredCharacteristicName } from '../../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { supabase } from '../../../../../services/supabaseClient';
import { isWeightCharacteristicName } from '../../../domain/productCharacteristics';
import { fetchMobileAttributeOptions } from './mobileAttributeQueryService';
import { invalidateMobileProductTechnicalFieldsCache } from '../mobileProductTechnicalService';
import {
  assertUniqueCharacteristicOptions,
  isMissingColumn,
  type MobileAttribute,
  type MobileAttributeDefinition,
  type MobileAttributeValue,
} from './mobileAttributeTypes';

/** Saves the complete characteristic definition in the same transaction used by ERP. */
export const saveMobileAttributeDefinition = async (
  definition: MobileAttributeDefinition
): Promise<string> => {
  const name = toTitleCase(definition.name.trim());
  if (!name) throw new Error('O nome da característica é obrigatório.');
  assertUniqueCharacteristicOptions(definition.options);

  const payload: Record<string, unknown> = {
    ...(definition.id ? { id: definition.id } : {}),
    name,
    active: definition.active ?? true,
    dataType: normalizeAttributeDataType(definition.dataType),
    unit:
      definition.dataType === 'weight'
        ? 'kg'
        : definition.dataType === 'percentage'
          ? '%'
          : definition.unit?.trim() || '',
    decimalPlaces:
      definition.dataType === 'decimal'
        ? (definition.decimalPlaces ?? 2)
        : definition.dataType === 'weight' || isWeightCharacteristicName(name)
          ? 1
          : undefined,
    isGloballyRequired:
      !isCatalogNeverRequiredCharacteristicName(name) && (definition.isGloballyRequired ?? false),
    isCustom: definition.isCustom ?? true,
    options: definition.options.map((option, index) => ({
      ...(option.id ? { id: option.id } : {}),
      value: toTitleCase(option.value.trim()),
      sortOrder: index,
    })),
  };
  if (definition.categoryAttributes) {
    payload.categoryAttributes = definition.categoryAttributes.map((link) => ({
      categoryId: link.categoryId,
      isRequired: !isCatalogNeverRequiredCharacteristicName(name) && link.isRequired,
    }));
  }

  if (definition.configuration !== undefined) {
    payload.configuration = normalizeCharacteristicFillConfiguration(
      definition.dataType,
      definition.configuration,
    ) ?? {};
  }

  const { data, error } = await supabase.rpc(
    definition.configuration !== undefined
      ? 'save_product_characteristic_definition_v2'
      : 'save_product_characteristic_definition',
    {
      p_definition: payload,
    }
  );
  if (error) throw error;
  if (typeof data !== 'string' || !data) {
    throw new Error('O banco não retornou o identificador da característica salva.');
  }
  invalidateMobileProductTechnicalFieldsCache();
  return data;
};

export const deleteMobileAttribute = async (id: string): Promise<'deactivated' | 'deleted'> => {
  const { data, error } = await supabase.rpc('delete_product_characteristic', {
    p_attribute_id: id,
  });
  if (error) throw error;
  invalidateMobileProductTechnicalFieldsCache();
  return data === 'deactivated' ? 'deactivated' : 'deleted';
};

const PERSISTED_ATTRIBUTE_VALUE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const saveMobileAttributeOptions = async (
  attribute: MobileAttribute,
  options: readonly MobileAttributeValue[],
): Promise<MobileAttributeValue[]> => {
  const dataType = normalizeAttributeDataType(attribute.dataType);
  if (dataType !== 'radio' && dataType !== 'multi_select') {
    throw new Error('Só é possível gerenciar opções em características de escolha única ou múltipla.');
  }
  assertUniqueCharacteristicOptions(options);

  const { data, error } = await supabase.rpc('save_characteristic_options', {
    p_attribute_id: attribute.id,
    p_options: options.map((option, sortOrder) => ({
      ...(PERSISTED_ATTRIBUTE_VALUE_ID.test(option.id) ? { id: option.id } : {}),
      value: PERSISTED_ATTRIBUTE_VALUE_ID.test(option.id)
        ? option.value
        : toTitleCase(option.value.trim()),
      active: option.active !== false,
      sortOrder,
    })),
  });
  if (error) throw error;
  if (!Array.isArray(data)) {
    throw new Error('O banco não confirmou as opções salvas. Atualize a lista antes de tentar novamente.');
  }

  const savedOptions: MobileAttributeValue[] = data.map((option: Record<string, unknown>, sortOrder) => {
    if (typeof option.id !== 'string' || typeof option.value !== 'string') {
      throw new Error('O banco retornou uma opção inválida.');
    }
    return {
      id: option.id,
      value: option.value,
      attribute_id: attribute.id,
      active: option.active !== false,
      sortOrder: typeof option.sortOrder === 'number' ? option.sortOrder : sortOrder,
    };
  });
  const normalizedSavedValues = new Set(
    savedOptions.map((option) => option.value.trim().toLocaleLowerCase('pt-BR'))
  );
  if (
    savedOptions.length !== options.length ||
    options.some((option) => !normalizedSavedValues.has(option.value.trim().toLocaleLowerCase('pt-BR')))
  ) {
    throw new Error('O banco não confirmou todas as opções. Atualize a lista antes de tentar novamente.');
  }
  invalidateMobileProductTechnicalFieldsCache();
  return savedOptions;
};

const fetchAttributeMetadataForOptions = async (attributeId: string): Promise<MobileAttribute> => {
  let columns = ['id', 'name', 'data_type'];
  const fetchWithColumns = (selectedColumns: string[]) => supabase
    .from('attributes')
    .select(selectedColumns.join(', '))
    .eq('id', attributeId)
    .maybeSingle();
  let result = await withCatalogAttributesLoadTimeout(
    fetchWithColumns(columns),
    'mobile:product-attributes:option-metadata',
  );
  if (isMissingColumn(result.error, 'data_type')) {
    columns = columns.filter((column) => column !== 'data_type');
    result = await withCatalogAttributesLoadTimeout(
      fetchWithColumns(columns),
      'mobile:product-attributes:option-metadata',
    );
  }
  if (result.error) throw result.error;
  if (!result.data) throw new Error('Característica não encontrada.');
  const row = result.data as unknown as {
    id: string | number;
    name: string;
    data_type?: Parameters<typeof inferAttributeDataType>[1];
  };
  return {
    id: String(row.id),
    name: String(row.name),
    dataType: inferAttributeDataType(row.name, row.data_type ?? undefined),
    options: [],
  };
};

export const addMobileAttributeValue = async (
  attributeId: string,
  value: string
): Promise<void> => {
  const trimmed = value.trim();
  if (!trimmed) return;
  const [attribute, options] = await Promise.all([
    fetchAttributeMetadataForOptions(attributeId),
    fetchMobileAttributeOptions(attributeId),
  ]);
  await saveMobileAttributeOptions(attribute, [
    ...options,
    { id: '', value: trimmed, attribute_id: attribute.id },
  ]);
};

export const deleteMobileAttributeValue = async (valId: string): Promise<void> => {
  const { data, error } = await supabase
    .from('attribute_values')
    .select('attribute_id')
    .eq('id', valId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.attribute_id) throw new Error('Opção da característica não encontrada.');
  const [attribute, options] = await Promise.all([
    fetchAttributeMetadataForOptions(String(data.attribute_id)),
    fetchMobileAttributeOptions(String(data.attribute_id)),
  ]);
  await saveMobileAttributeOptions(
    attribute,
    options.filter((option) => option.id !== valId),
  );
};
