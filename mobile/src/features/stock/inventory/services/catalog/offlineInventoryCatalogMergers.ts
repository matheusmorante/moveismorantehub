import {
  type CatalogRow,
  type OfflineInventoryCatalog,
  compactCatalogSnapshot,
  maxTimestamp,
} from './offlineInventoryCatalogTypes';
import {
  filterInventoryResponsibleCandidates,
  isEligibleInventoryResponsible,
} from '../../../../../../../shared-utils/inventoryResponsible';
import { isTestProduct } from '../../../../../../../shared-utils/isTestProduct';
import { normalizeInventoryResponsibleRow } from './offlineInventoryCatalogFetchers';

interface MergeOfflineInventoryCatalogParams {
  previous: OfflineInventoryCatalog;
  fullRefresh: boolean;
  products: CatalogRow[];
  variations: CatalogRow[];
  labels: CatalogRow[];
  suppliers: CatalogRow[];
  deletions: CatalogRow[] | null;
  employeesResult: CatalogRow[] | null;
}

export const mergeOfflineInventoryCatalogState = ({
  previous,
  fullRefresh,
  products,
  variations,
  labels,
  suppliers,
  deletions,
  employeesResult,
}: MergeOfflineInventoryCatalogParams): OfflineInventoryCatalog => {
  const fetchedEmployees = (employeesResult || []).map(normalizeInventoryResponsibleRow);
  const uniqueEligibleIds = new Set(
    filterInventoryResponsibleCandidates(fetchedEmployees).map((employee) => String(employee.id))
  );
  const employees = fetchedEmployees.filter(
    (employee) =>
      !isEligibleInventoryResponsible(employee) || uniqueEligibleIds.has(String(employee.id))
  );

  const next: OfflineInventoryCatalog = {
    products: fullRefresh ? {} : { ...previous.products },
    variations: fullRefresh ? {} : { ...previous.variations },
    labels: fullRefresh ? {} : { ...previous.labels },
    suppliers: fullRefresh ? {} : { ...previous.suppliers },
    employees: employeesResult
      ? Object.fromEntries(employees.map((employee) => [String(employee.id), employee]))
      : { ...(previous.employees || {}) },
    employeesSyncedAt: employeesResult ? new Date().toISOString() : previous.employeesSyncedAt || null,
    cursors: { ...previous.cursors },
    syncedAt: new Date().toISOString(),
  };

  for (const row of products) {
    const key = String(row.id);
    const isTestCatalogProduct = isTestProduct({
      ...row,
      is_test: row.technical_specs_is_test,
      isTest: row.technical_specs_is_test_camel,
      technical_specs: {
        testArtifact: {
          is_test: row.test_artifact_is_test,
          isTest: row.test_artifact_is_test_camel,
        },
      },
    });
    if (isTestCatalogProduct) {
      delete next.products[key];
      continue;
    }
    if (row.item_type === 'product') next.products[key] = row;
    else if (next.products[key]) next.products[key] = { ...next.products[key], deleted: true };
  }
  for (const row of variations) next.variations[String(row.id)] = row;
  for (const row of labels) next.labels[String(row.id)] = row;
  for (const row of suppliers) {
    const key = String(row.id);
    if (row.person_type === 'suppliers') next.suppliers[key] = row;
    else if (next.suppliers[key])
      next.suppliers[key] = { ...next.suppliers[key], deleted: true };
  }
  for (const row of deletions || []) {
    const key = String(row.entity_id);
    if (row.entity_type === 'product' && next.products[key])
      next.products[key] = { ...next.products[key], deleted: true, deleted_at: row.deleted_at };
    if (row.entity_type === 'variation' && next.variations[key])
      next.variations[key] = { ...next.variations[key], deleted: true };
    if (row.entity_type === 'label') delete next.labels[key];
    if (row.entity_type === 'supplier' && next.suppliers[key])
      next.suppliers[key] = { ...next.suppliers[key], deleted: true };
  }

  next.cursors.products = maxTimestamp(products, next.cursors.products);
  next.cursors.variations = maxTimestamp(variations, next.cursors.variations);
  next.cursors.labels = maxTimestamp(labels, next.cursors.labels);
  next.cursors.suppliers = maxTimestamp(suppliers, next.cursors.suppliers);
  next.deletionCursor = (deletions || []).reduce(
    (max, row) => Math.max(max, Number(row.sequence_id) || 0),
    previous.deletionCursor || 0
  );

  return compactCatalogSnapshot(next);
};
