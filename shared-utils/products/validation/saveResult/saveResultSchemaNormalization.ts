import { validateCatalogPublication } from '../../../catalogPublication/catalogPublicationValidation';
import type {
  CatalogCharacteristicCheckOptions,
  CatalogCharacteristicRequirement,
} from '../../../catalogPublication/types';
import type {
  SaveResultProductLike,
  SaveResultVariationCatalogReadiness,
  SaveResultVariationLike,
  SavedProductSchemaInput,
} from './saveResultTypes';
import { getSaveResultVariationKey } from './saveResultVariationSelectors';

export const extractCatalogReadinessMissingItems = (errorMessage?: string): string[] => {
  if (!errorMessage) return [];
  const bulletLines = errorMessage
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('•'))
    .map((line) => line.replace(/^•\s*/, '').trim())
    .filter(Boolean);
  if (bulletLines.length > 0) return bulletLines;
  const clean = errorMessage
    .replace('Não foi possível publicar no Catálogo Digital.', '')
    .replace('Não foi possível publicar esta variação no Catálogo Digital.', '')
    .trim();
  return clean ? [clean] : [];
};

export const evaluateSaveResultVariationCatalogReadiness = (
  product: SaveResultProductLike,
  variation: SaveResultVariationLike,
  categoryRequirements: readonly CatalogCharacteristicRequirement[] = [],
  options: CatalogCharacteristicCheckOptions = {}
): SaveResultVariationCatalogReadiness => {
  const validation = validateCatalogPublication(
    product,
    variation,
    true,
    categoryRequirements,
    options
  );
  return {
    isValid: validation.isValid,
    errorMessage: validation.errorMessage,
    missingItems: validation.isValid
      ? []
      : extractCatalogReadinessMissingItems(validation.errorMessage),
  };
};

const NUMERIC_OPTIONAL_SCHEMA_KEYS = [
  'promoPrice',
  'costPrice',
  'freightCost',
  'ipiPercent',
  'finalPurchasePrice',
  'minStock',
  'leadTime',
  'avgMonthlySales',
  'width',
  'height',
  'depth',
  'weight',
  'pkgWidth',
  'pkgHeight',
  'pkgDepth',
] as const;

const sanitizeOptionalNumericFields = (record: Record<string, any>): Record<string, any> => {
  const cleaned: Record<string, any> = { ...record };
  for (const key of NUMERIC_OPTIONAL_SCHEMA_KEYS) {
    const rawValue = cleaned[key];
    if (rawValue === null || rawValue === '' || rawValue === undefined) {
      delete cleaned[key];
      continue;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      delete cleaned[key];
      continue;
    }
    cleaned[key] = parsed;
  }
  return cleaned;
};

/**
 * Normaliza o registro salvo (ERP ou Mobile) antes de submetê-lo ao `savedProductFormSchema`
 * com React Hook Form + zodResolver.
 */
export const buildSavedProductSchemaInput = (
  product: SaveResultProductLike
): SavedProductSchemaInput => ({
  ...sanitizeOptionalNumericFields(product || {}),
  id: String(product?.id || '').trim(),
  name: String(product?.name || product?.title || '').trim(),
  unitPrice: Math.max(0, Number(product?.unitPrice ?? product?.price ?? 0) || 0),
  active: typeof product?.active === 'boolean' ? product.active : undefined,
  isDraft: typeof product?.isDraft === 'boolean' ? product.isDraft : undefined,
  status:
    product?.status === 'draft' || product?.status === 'published' || product?.status === 'hidden'
      ? product.status
      : undefined,
  variations: Array.isArray(product?.variations)
    ? product.variations.map((variation, index) => ({
        ...sanitizeOptionalNumericFields(variation || {}),
        id: String(variation?.id || getSaveResultVariationKey(variation, index)),
        sku: String(variation?.sku || ''),
        name: String(variation?.name || product?.name || `Variação ${index + 1}`),
        stock:
          variation?.stock === null || variation?.stock === undefined
            ? null
            : Math.max(0, Number(variation.stock) || 0),
        unitPrice: Math.max(
          0,
          Number(variation?.unitPrice ?? variation?.price ?? product?.unitPrice ?? 0) || 0
        ),
        active: variation?.active !== false,
        attributes: Array.isArray(variation?.attributes) ? variation.attributes : [],
        ...(Array.isArray(variation?.comboItems)
          ? {
              comboItems: variation.comboItems.map((item: any) => ({
                ...item,
                productId: String(item?.productId || ''),
                variationId: item?.variationId ? String(item.variationId) : undefined,
                quantity: Math.max(0, Number(item?.quantity) || 0),
                description: String(item?.description || ''),
                unitPrice: Math.max(0, Number(item?.unitPrice) || 0),
                stock: Math.max(0, Number(item?.stock) || 0),
              })),
            }
          : {}),
      }))
    : undefined,
});
