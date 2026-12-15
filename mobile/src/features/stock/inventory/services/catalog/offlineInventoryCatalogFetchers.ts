import { supabase } from '../../../../../services/supabaseClient';
import type { CatalogRow } from './offlineInventoryCatalogTypes';
import { filterInventoryResponsibleCandidates } from '../../../../../../../shared-utils/inventoryResponsible';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';

export const CATALOG_QUERY_TIMEOUT_MS = 10_000;

export async function awaitCatalogQuery<T>(promise: Promise<T>, label: string): Promise<T> {
  const result = await withTimeout(
    promise.then((value) => ({ value })),
    CATALOG_QUERY_TIMEOUT_MS,
    null as { value: T } | null,
    label
  );
  if (!result)
    throw new Error(`Consulta do catálogo offline excedeu ${CATALOG_QUERY_TIMEOUT_MS}ms.`);
  return result.value;
}

export const fetchChangedRows = async (
  table: string,
  columns: string,
  cursor?: string,
  bootstrapFilter?: [string, string]
): Promise<CatalogRow[]> => {
  const rows: CatalogRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let query = (supabase.from(table as any) as any)
      .select(columns)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true });
    if (cursor) query = query.gte('updated_at', cursor);
    else if (bootstrapFilter) query = query.eq(bootstrapFilter[0], bootstrapFilter[1]);
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
};

export const fetchDeletions = async (cursor = 0): Promise<CatalogRow[]> => {
  const rows: CatalogRow[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from('inventory_catalog_deletions')
      .select('sequence_id, entity_type, entity_id, deleted_at')
      .gt('sequence_id', cursor)
      .order('sequence_id', { ascending: true })
      .range(offset, offset + 499);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return rows;
};

export const fetchInventoryResponsibleRows = async (): Promise<CatalogRow[]> => {
  const rows: CatalogRow[] = [];
  const pageSize = 500;
  const columns =
    'id, person_type, full_name, social_name, nickname, email, position, address, deleted, updated_at';
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('people')
      .select(columns)
      .or('deleted.eq.false,deleted.is.null')
      .or('person_type.ilike.employees,and(position.not.is.null,position.neq.""))')
      .order('full_name', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
};

export const normalizeInventoryResponsibleRow = (employee: CatalogRow): CatalogRow => {
  let accessProfile = employee.address;
  if (typeof accessProfile === 'string') {
    try {
      accessProfile = JSON.parse(accessProfile);
    } catch {
      accessProfile = null;
    }
  }

  const profile =
    typeof accessProfile === 'object' && accessProfile !== null && !Array.isArray(accessProfile)
      ? accessProfile
      : {};
  const roles = Array.isArray(profile.roles)
    ? profile.roles.filter((role: unknown): role is string => typeof role === 'string')
    : undefined;
  const role =
    typeof profile.role === 'string' && profile.role.trim() ? profile.role : undefined;

  // `people.address` is TEXT in the operational schema. Parse only the access fields we need;
  // never copy the full address/contact payload into the offline inventory snapshot.
  const { address: _address, ...safeEmployee } = employee;
  return {
    ...safeEmployee,
    ...(role === undefined ? {} : { role }),
    ...(roles === undefined ? {} : { roles }),
  };
};

export const resolveCurrentEmployeeIdFromRows = (rows: CatalogRow[], email?: string | null) => {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail || /[%_\\]/.test(normalizedEmail) || /[^\x00-\x7F]/.test(normalizedEmail))
    return { available: false, employeeId: null };

  const matchingRows = rows.filter(
    (row) =>
      row.person_type === 'employees' &&
      row.deleted !== true &&
      typeof row.email === 'string' &&
      row.email.toLowerCase() === normalizedEmail
  );
  // Keep the original email query for duplicates: its server ordering and limit decide the winner.
  if (matchingRows.length > 1) return { available: false, employeeId: null };
  if (matchingRows.length === 0) return { available: true, employeeId: null };

  const currentEmployee = filterInventoryResponsibleCandidates(
    matchingRows.map(normalizeInventoryResponsibleRow)
  )[0];
  return {
    available: true,
    employeeId: currentEmployee?.id ? String(currentEmployee.id) : null,
  };
};
