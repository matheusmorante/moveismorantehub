export interface InitialCatalogMenuMetadata {
  categories: Array<{ id: string; name: string; slug: string; type: string }>;
  relationships: Array<{ parent_id: string; child_id: string }>;
  opportunities: Array<{
    id: string;
    name: string;
    slug: string | null;
    active: boolean | null;
    badge_color: string | null;
    border_color: string | null;
    border_style: string | null;
    badge_animation: string | null;
    title_color: string | null;
  }>;
}

const MENU_METADATA_REVALIDATE_SECONDS = 300;
const MENU_METADATA_TIMEOUT_MS = 4_000;

async function fetchPublicTableRows<T>(
  supabaseUrl: string,
  supabaseAnonKey: string,
  path: string,
  params: Record<string, string>
): Promise<T[] | null> {
  const url = new URL(path, supabaseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      Accept: 'application/json',
    },
    next: { revalidate: MENU_METADATA_REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(MENU_METADATA_TIMEOUT_MS),
  });

  if (!response.ok) return null;
  const rows = (await response.json()) as unknown;
  return Array.isArray(rows) ? (rows as T[]) : null;
}

/**
 * Carrega categorias, relações de ambientes e oportunidades no servidor usando o Data Cache do Next.js
 * para hidratar o React Query no cliente sem disparar 3 requisições por visitante ao Supabase.
 */
export async function getCachedCatalogMenuMetadata(): Promise<InitialCatalogMenuMetadata | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return null;

  try {
    const [categories, relationships, opportunities] = await Promise.all([
      fetchPublicTableRows<InitialCatalogMenuMetadata['categories'][number]>(
        supabaseUrl,
        supabaseAnonKey,
        '/rest/v1/categories',
        { select: 'id,name,slug,type', order: 'name.asc' }
      ),
      fetchPublicTableRows<InitialCatalogMenuMetadata['relationships'][number]>(
        supabaseUrl,
        supabaseAnonKey,
        '/rest/v1/category_relationships',
        { select: 'parent_id,child_id' }
      ),
      fetchPublicTableRows<InitialCatalogMenuMetadata['opportunities'][number]>(
        supabaseUrl,
        supabaseAnonKey,
        '/rest/v1/opportunities',
        {
          select:
            'id,name,slug,active,badge_color,border_color,border_style,badge_animation,title_color',
        }
      ),
    ]);

    if (!categories || !relationships || !opportunities) return null;
    return { categories, relationships, opportunities };
  } catch {
    return null;
  }
}
