const normalizeCharacteristicKey = (name: string): string =>
  String(name ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[\s/?¿]+/g, '');

const ALWAYS_ADDED_OPTIONAL_IDENTITY_KEYS = new Set([
  'marca',
  'modelo',
  'linha',
  'modelolinha',
  'linhamodelo',
  'modeloelinha',
  'modeloulinha',
]);

/** Marca and Modelo/Linha are optional, but start added for every category. */
export const isAlwaysAddedOptionalIdentityCharacteristicName = (name: string): boolean =>
  ALWAYS_ADDED_OPTIONAL_IDENTITY_KEYS.has(normalizeCharacteristicKey(name));

/** These characteristics are never required for Catalog publication; domain-specific ERP rules may still apply. */
export const isCatalogNeverRequiredCharacteristicName = (name: string): boolean => {
  const key = normalizeCharacteristicKey(name);
  return (
    ALWAYS_ADDED_OPTIONAL_IDENTITY_KEYS.has(key) ||
    /^peso(?:\([^)]*\))?$/.test(key) ||
    /^quantidade(?:de|das)porta(?:\(s\)|s)?$/.test(key) ||
    /^tipo(?:\(s\)|s)?(?:de|da|das)porta(?:\(s\)|s)?$/.test(key) ||
    key === 'materialdasportas'
  );
};
