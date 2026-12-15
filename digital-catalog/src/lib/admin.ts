export const CATALOG_ADMIN_EMAIL = 'matheusmorante002@gmail.com';

/**
 * Checks whether the given user email belongs to the catalog administrator.
 */
export function isCatalogAdminUser(email?: string | null): boolean {
  return email === CATALOG_ADMIN_EMAIL;
}
