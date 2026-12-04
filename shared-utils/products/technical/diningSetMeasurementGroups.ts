import { isDiningSetCategoryName } from '../categories/productCategoryResolution';

export const DINING_SET_TABLE_MEASUREMENTS_TITLE = 'Medidas da mesa';
export const DINING_SET_CHAIR_MEASUREMENTS_TITLE = 'Medidas da cadeira';

export interface MeasurementDisplayGroup<TField> {
  title: string;
  fields: TField[];
}

const normalizeText = (value: string): string =>
  String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

const isDimensionGroupTitle = (title: string): boolean =>
  ['dimensoes', 'dimensoes e peso', 'medidas e peso'].includes(normalizeText(title));

export const getDiningSetMeasurementTopicTitle = (fieldName: string): string | null => {
  const normalized = normalizeText(fieldName);
  if (!/\b(?:altura|largura|profundidade|comprimento|espessura)\b/.test(normalized)) {
    return null;
  }
  if (/\b(?:mesa|tampo)\b/.test(normalized)) return DINING_SET_TABLE_MEASUREMENTS_TITLE;
  if (/\b(?:cadeira|assento)\b/.test(normalized)) return DINING_SET_CHAIR_MEASUREMENTS_TITLE;
  return null;
};

const getMeasurementRank = (fieldName: string): number => {
  const normalized = normalizeText(fieldName);
  if (/\baltura\b/.test(normalized)) return 1;
  if (/\blargura\b/.test(normalized)) return 2;
  if (/\b(?:profundidade|comprimento)\b/.test(normalized)) return 3;
  if (/\bespessura\b/.test(normalized)) return 4;
  return 99;
};

const sortMeasurements = <TField extends { name: string }>(fields: readonly TField[]): TField[] =>
  fields
    .map((field, index) => ({ field, index, rank: getMeasurementRank(field.name) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map(({ field }) => field);

/** Divide as medidas de um conjunto de jantar em tópicos específicos de mesa e cadeira. */
export const splitDiningSetMeasurementGroup = <TField extends { name: string }>(
  group: MeasurementDisplayGroup<TField>,
  categoryName: string,
): MeasurementDisplayGroup<TField>[] => {
  if (!isDiningSetCategoryName(categoryName) || !isDimensionGroupTitle(group.title)) {
    return [group];
  }

  const tableFields: TField[] = [];
  const chairFields: TField[] = [];
  const otherFields: TField[] = [];

  group.fields.forEach((field) => {
    const topic = getDiningSetMeasurementTopicTitle(field.name);
    if (topic === DINING_SET_TABLE_MEASUREMENTS_TITLE) tableFields.push(field);
    else if (topic === DINING_SET_CHAIR_MEASUREMENTS_TITLE) chairFields.push(field);
    else otherFields.push(field);
  });

  if (tableFields.length === 0 && chairFields.length === 0) return [group];

  return [
    ...(tableFields.length
      ? [{ title: DINING_SET_TABLE_MEASUREMENTS_TITLE, fields: sortMeasurements(tableFields) }]
      : []),
    ...(chairFields.length
      ? [{ title: DINING_SET_CHAIR_MEASUREMENTS_TITLE, fields: sortMeasurements(chairFields) }]
      : []),
    ...(otherFields.length ? [{ title: group.title, fields: otherFields }] : []),
  ];
};

export const isDiningSetMeasurementTopicTitle = (title: string): boolean =>
  title === DINING_SET_TABLE_MEASUREMENTS_TITLE ||
  title === DINING_SET_CHAIR_MEASUREMENTS_TITLE;
