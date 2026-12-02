import {
  createFiscalItemSnapshot,
  hasFiscalItemSnapshot,
  type FiscalSnapshotItem,
} from '../../../shared-utils/orderItemFiscalSnapshot';
import { isRecord } from '../../../shared-utils/fiscalDocumentModel';
import { obj } from './values';

export function needsLegacyCatalogSource(item: FiscalSnapshotItem): boolean {
  const productId = item.productId || item.fiscalSnapshotProductId;
  return item.itemType !== 'service'
    && !hasFiscalItemSnapshot(item)
    && typeof productId === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId);
}

export function getLegacyItemCatalogSource(item: FiscalSnapshotItem, inputs: unknown) {
  if (!needsLegacyCatalogSource(item) || !isRecord(inputs) || !isRecord(inputs.legacyItemCatalog)) {
    return undefined;
  }
  const productId = String(item.productId || item.fiscalSnapshotProductId).toLowerCase();
  const variationId = item.variationId || item.fiscalSnapshotVariationId || '';
  const source = inputs.legacyItemCatalog[`${productId}:${variationId}`];
  return isRecord(source) ? source : undefined;
}

export function resolveLegacyItemFiscal(item: FiscalSnapshotItem, inputs: unknown) {
  const source = getLegacyItemCatalogSource(item, inputs);
  if (!source) return undefined;

  return obj(createFiscalItemSnapshot(
    item,
    { unit: source.unit, fiscal: source.fiscal },
    { fiscal: source.variationFiscal },
    { preserveExisting: true }
  ).fiscal);
}
