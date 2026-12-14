export function isNavigationRouteActive(to: string, pathname: string, search: string): boolean {
  const [targetPath, targetQuery] = to.split('?');
  const normalizedTarget = targetPath.replace(/\/+$/, '') || '/';
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  const pathMatches = normalizedPath === normalizedTarget || (
    normalizedTarget !== '/' && normalizedPath.startsWith(`${normalizedTarget}/`)
  );
  if (!pathMatches) return false;
  if (!targetQuery) return true;

  const expected = new URLSearchParams(targetQuery);
  const current = new URLSearchParams(search);
  return Array.from(expected.entries()).every(([key, value]) => current.get(key) === value);
}
