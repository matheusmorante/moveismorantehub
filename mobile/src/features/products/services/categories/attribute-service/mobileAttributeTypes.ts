import {
  normalizeCharacteristicText,
  type CharacteristicFillConfigurationPayload,
} from '../../../../../../../shared-utils/characteristicFormRules';

export interface MobileAttributeValue {
  id: string;
  value: string;
  attribute_id: string;
  sortOrder?: number;
  active?: boolean;
}

export type MobileAttributeDataType =
  | 'list'
  | 'integer'
  | 'decimal'
  | 'text'
  | 'text_short'
  | 'text_long'
  | 'radio'
  | 'multi_select'
  | 'boolean'
  | 'measure'
  | 'number'
  | 'weight'
  | 'percentage';

export interface MobileCategoryAttribute {
  categoryId: string;
  isRequired: boolean;
}

export interface MobileAttribute {
  id: string;
  name: string;
  active?: boolean;
  dataType?: MobileAttributeDataType;
  decimalPlaces?: 1 | 2 | 3;
  isGloballyRequired?: boolean;
  isCustom?: boolean;
  unit?: string;
  configuration?: CharacteristicFillConfigurationPayload;
  categoryAttributes?: MobileCategoryAttribute[];
  optionCount?: number;
  activeOptionCount?: number;
  optionsLoaded?: boolean;
  options: MobileAttributeValue[];
}

export type MobileAttributeDefinition = Omit<MobileAttribute, 'id' | 'options'> & {
  id?: string;
  options: Array<Pick<MobileAttributeValue, 'id' | 'value'> & { sortOrder?: number; active?: boolean }>;
};

export const ATTRIBUTE_FETCH_PAGE_SIZE = 1000;

export const isMissingColumn = (error: { code?: string; message?: string } | null, column: string) =>
  Boolean(error && error.message?.toLocaleLowerCase().includes(column.toLocaleLowerCase()));

export const assertUniqueCharacteristicOptions = (options: readonly { value: string }[]) => {
  const values = options.map((option) => normalizeCharacteristicText(option.value));
  if (new Set(values).size !== values.length) {
    throw new Error('As opções não podem ter nomes duplicados.');
  }
};

export const fetchAllAttributeRows = async (queryPage: (firstRow: number, lastRow: number) => any) => {
  const allRows: any[] = [];

  for (let firstRow = 0; ; firstRow += ATTRIBUTE_FETCH_PAGE_SIZE) {
    const { data, error } = await queryPage(
      firstRow,
      firstRow + ATTRIBUTE_FETCH_PAGE_SIZE - 1
    );
    if (error) return { data: null, error };

    const page = data ?? [];
    allRows.push(...page);
    if (page.length < ATTRIBUTE_FETCH_PAGE_SIZE) return { data: allRows, error: null };
  }
};
