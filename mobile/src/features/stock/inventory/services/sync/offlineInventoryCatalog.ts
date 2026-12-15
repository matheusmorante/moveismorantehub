import { connectivityService } from '../../../../../services/offline/connectivityService';
import {
  getLocalInventoryCatalogSnapshot,
  saveLocalInventoryCatalogSnapshot,
} from '../../../../../services/sqlite/inventoryCatalog';
import {
  type CatalogRow,
  type OfflineInventoryCatalog,
  type OfflineInventoryMatch,
  OFFLINE_INVENTORY_CATALOG_FORMAT_VERSION,
  emptyCatalog,
} from '../catalog/offlineInventoryCatalogTypes';
import {
  buildScopeProductsFromCatalog,
  resolveOfflineInventoryMatch,
} from '../catalog/offlineInventoryCatalogMatcher';
import {
  CATALOG_QUERY_TIMEOUT_MS,
  awaitCatalogQuery,
  fetchChangedRows,
  fetchDeletions,
  fetchInventoryResponsibleRows,
  normalizeInventoryResponsibleRow,
  resolveCurrentEmployeeIdFromRows,
} from '../catalog/offlineInventoryCatalogFetchers';
import { mergeOfflineInventoryCatalogState } from '../catalog/offlineInventoryCatalogMergers';
import {
  filterInventoryResponsibleCandidates,
  getInventoryResponsibleDisplayName,
} from '../../../../../../../shared-utils/inventoryResponsible';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';

export type { OfflineInventoryCatalog, OfflineInventoryMatch };
export { resolveOfflineInventoryMatch, normalizeInventoryResponsibleRow };

let syncInFlight: Promise<{ success: boolean; syncedAt: string | null }> | null = null;
let cachedCatalog: OfflineInventoryCatalog | null = null;
let lastSyncAttemptAt = 0;
type InventoryCatalogSyncResult = { success: boolean; syncedAt: string | null };

export const getOfflineInventoryCatalog = async (): Promise<OfflineInventoryCatalog> => {
  if (cachedCatalog) return cachedCatalog;
  const stored = await getLocalInventoryCatalogSnapshot<OfflineInventoryCatalog>();
  cachedCatalog = stored
    ? {
        ...emptyCatalog(),
        ...stored,
        employees: stored.employees || {},
        employeesSyncedAt: stored.employeesSyncedAt || null,
      }
    : emptyCatalog();
  return cachedCatalog;
};

const syncOfflineInventoryCatalogInternal = async (
  onResponsibleRowsLoaded?: (rows: CatalogRow[]) => void,
  onResponsibleRowsUnavailable?: () => void
): Promise<{ result: InventoryCatalogSyncResult; started: boolean }> => {
  if (syncInFlight) return { result: await syncInFlight, started: false };
  lastSyncAttemptAt = Date.now();
  syncInFlight = (async () => {
    try {
      const previous = await getOfflineInventoryCatalog();
      let deletions: CatalogRow[] | null;
      try {
        deletions = await awaitCatalogQuery(
          fetchDeletions(previous.deletionCursor || 0),
          'inventory:catalog:deletions'
        );
      } catch (error: any) {
        if (error?.code !== '42501') throw error;
        if (previous.syncedAt) throw error;
        deletions = null;
      }
      // Version 5 stores the composition marker so old offline catalogs can exclude composed products.
      const fullRefresh =
        deletions === null ||
        previous.formatVersion !== OFFLINE_INVENTORY_CATALOG_FORMAT_VERSION;
      const [products, variations, labels, suppliers, employeesResult] = await Promise.all([
        awaitCatalogQuery(
          fetchChangedRows(
            'products',
            'id, name, code, unit, active, deleted, deleted_at, is_draft, item_type, is_combo, product_kind, supplier_id, main_supplier_id, supplier_ids, technical_specs_is_test:technical_specs->>is_test, technical_specs_is_test_camel:technical_specs->>isTest, test_artifact_is_test:technical_specs->testArtifact->>is_test, test_artifact_is_test_camel:technical_specs->testArtifact->>isTest, updated_at',
            fullRefresh ? undefined : previous.cursors.products,
            ['item_type', 'product']
          ),
          'inventory:catalog:products'
        ),
        awaitCatalogQuery(
          fetchChangedRows(
            'product_variations',
            'id, product_id, name, sku, stock, active, status, merged_to_variation_id, updated_at',
            fullRefresh ? undefined : previous.cursors.variations
          ),
          'inventory:catalog:variations'
        ),
        awaitCatalogQuery(
          fetchChangedRows(
            'inventory_labels',
            'id, product_id, variation_id, sku, barcode, status, updated_at',
            fullRefresh ? undefined : previous.cursors.labels
          ),
          'inventory:catalog:labels'
        ),
        awaitCatalogQuery(
          fetchChangedRows(
            'people',
            'id, person_type, full_name, social_name, nickname, stock_origins, active, deleted, updated_at',
            fullRefresh ? undefined : previous.cursors.suppliers,
            ['person_type', 'suppliers']
          ),
          'inventory:catalog:suppliers'
        ),
        withTimeout(
          fetchInventoryResponsibleRows(),
          CATALOG_QUERY_TIMEOUT_MS,
          null,
          'inventory:responsibles'
        ),
      ]);
      if (employeesResult) {
        try {
          onResponsibleRowsLoaded?.(employeesResult);
        } catch {
          // Resolving the current employee is an optimization; it must not fail catalog refresh.
        }
      } else {
        try {
          onResponsibleRowsUnavailable?.();
        } catch {
          // Resolving the current employee is an optimization; it must not fail catalog refresh.
        }
      }
      const compact = mergeOfflineInventoryCatalogState({
        previous,
        fullRefresh,
        products,
        variations,
        labels,
        suppliers,
        deletions,
        employeesResult,
      });
      await saveLocalInventoryCatalogSnapshot(compact);
      cachedCatalog = compact;
      return { success: true, syncedAt: compact.syncedAt };
    } catch (error) {
      try {
        onResponsibleRowsUnavailable?.();
      } catch {
        // Keep fallback resolution from changing the catalog sync result.
      }
      console.warn(
        '[Inventory catalog] Sincronização offline indisponível; usando o índice salvo:',
        error
      );
      return { success: false, syncedAt: cachedCatalog?.syncedAt || null };
    } finally {
      syncInFlight = null;
    }
  })();
  return { result: await syncInFlight, started: true };
};

export const syncOfflineInventoryCatalog = async (): Promise<InventoryCatalogSyncResult> => {
  const { result } = await syncOfflineInventoryCatalogInternal();
  return result;
};

export const ensureOfflineInventoryCatalogSynced = async () => {
  const catalog = await getOfflineInventoryCatalog();
  if (catalog.syncedAt && Date.now() - lastSyncAttemptAt < 5 * 60 * 1000)
    return { success: false, syncedAt: catalog.syncedAt };
  if (
    !connectivityService.connected ||
    (typeof navigator !== 'undefined' && (navigator as any).onLine === false)
  )
    return { success: false, syncedAt: catalog.syncedAt };
  return syncOfflineInventoryCatalog();
};

export const ensureOfflineInventoryCatalogSyncedForCurrentEmployee = async (
  email?: string | null,
  resolveFallback?: () => Promise<string | null>
): Promise<
  InventoryCatalogSyncResult & {
    currentEmployeeId: string | null;
    responsibleRowsLoaded: boolean;
  }
> => {
  const catalog = await getOfflineInventoryCatalog();
  const normalizedEmail = email?.trim().toLowerCase();
  let fallbackPromise: Promise<string | null> | null = null;
  const startFallback = () => {
    if (!fallbackPromise) {
      fallbackPromise = resolveFallback
        ? Promise.resolve().then(resolveFallback).catch(() => null)
        : Promise.resolve(null);
    }
    return fallbackPromise;
  };
  const canStartFreshSync =
    !(catalog.syncedAt && Date.now() - lastSyncAttemptAt < 5 * 60 * 1000) &&
    connectivityService.connected &&
    !(typeof navigator !== 'undefined' && (navigator as any).onLine === false);

  if (!canStartFreshSync || !normalizedEmail) {
    const [result, currentEmployeeId] = await Promise.all([
      ensureOfflineInventoryCatalogSynced(),
      startFallback(),
    ]);
    return { ...result, currentEmployeeId, responsibleRowsLoaded: false };
  }

  if (syncInFlight) {
    const [result, currentEmployeeId] = await Promise.all([syncInFlight, startFallback()]);
    return { ...result, currentEmployeeId, responsibleRowsLoaded: false };
  }

  let currentEmployeeId: string | null = null;
  let responsibleRowsLoaded = false;
  const { result, started } = await syncOfflineInventoryCatalogInternal(
    (rows) => {
      const resolution = resolveCurrentEmployeeIdFromRows(rows, normalizedEmail);
      if (!resolution.available) {
        void startFallback();
        return;
      }
      responsibleRowsLoaded = true;
      currentEmployeeId = resolution.employeeId;
    },
    () => void startFallback()
  );

  if (!result.success || !started || !responsibleRowsLoaded) {
    return {
      ...result,
      currentEmployeeId: await startFallback(),
      responsibleRowsLoaded: false,
    };
  }

  return {
    ...result,
    currentEmployeeId,
    responsibleRowsLoaded: true,
  };
};

export const getOfflineInventoryScopeProducts = async (): Promise<Array<Record<string, any>>> =>
  buildScopeProductsFromCatalog(await getOfflineInventoryCatalog());

export const getOfflineInventoryResponsibleOptions = async () => {
  const catalog = await getOfflineInventoryCatalog();
  const employees = Object.values(catalog.employees || {}).map((employee) => ({
    id: String(employee.id || ''),
    type: String(employee.person_type || ''),
    person_type: String(employee.person_type || ''),
    full_name: String(employee.full_name || ''),
    social_name: String(employee.social_name || ''),
    nickname: String(employee.nickname || ''),
    position: String(employee.position || ''),
    role: String(employee.role || ''),
    roles: Array.isArray(employee.roles) ? employee.roles.map(String) : [],
    deleted: employee.deleted === true,
  }));
  return filterInventoryResponsibleCandidates(employees)
    .map((employee) => ({
      id: String(employee.id),
      type: employee.type,
      full_name: employee.full_name || '',
      social_name: employee.social_name || '',
      nickname: employee.nickname || '',
      position: employee.position || '',
      role: employee.role || employee.roles?.[0] || '',
    }))
    .sort((left, right) =>
      getInventoryResponsibleDisplayName(left).localeCompare(
        getInventoryResponsibleDisplayName(right),
        'pt-BR'
      )
    );
};

export const findOfflineInventoryMatch = async (
  rawCode: string
): Promise<OfflineInventoryMatch | null> =>
  resolveOfflineInventoryMatch(await getOfflineInventoryCatalog(), rawCode);

export const clearOfflineInventoryCatalogCache = () => {
  cachedCatalog = null;
  lastSyncAttemptAt = 0;
};
