import { supabase } from '@/pages/utils/supabaseConfig';
import { matchesSearchText } from '@/pages/utils/textUtils';
import { buildAccentInsensitiveWordsRegex } from '../../../../shared-utils/core/searchText';

export interface CategoryNode {
  id: string;
  name: string;
  parents?: string[];
  parentNames?: string[];
  isEnvironment?: boolean;
}

export type CategoryAutocompleteFilter = 'environments' | 'categories' | 'all';

interface IdNameRow {
  id: string;
  name: string;
}

interface EnvironmentCategoryRow {
  environment_id: string;
  category_id: string;
}

const MAX_SUGGESTIONS = 5;

/** Carrega rótulos de ambientes/categorias selecionados por ID com seleção enxuta. */
export const fetchSelectedCategoryNodesByIds = async (
  ids: string[]
): Promise<CategoryNode[]> => {
  if (ids.length === 0) return [];

  const [categoryResult, environmentResult] = await Promise.all([
    supabase.from('categories').select('id, name').in('id', ids),
    supabase.from('environments').select('id, name').in('id', ids),
  ]);

  if (categoryResult.error) throw categoryResult.error;
  if (environmentResult.error) throw environmentResult.error;

  const categories = (categoryResult.data || []) as IdNameRow[];
  const environments = (environmentResult.data || []) as IdNameRow[];

  return [
    ...categories.map((category) => ({
      id: category.id,
      name: category.name,
      isEnvironment: false,
    })),
    ...environments.map((environment) => ({
      id: environment.id,
      name: environment.name,
      isEnvironment: true,
    })),
  ];
};

/** Pesquisa ambientes e categorias com filtro server-side insensível a acentos e limite de 5 sugestões. */
export const searchCategoryAutocompleteNodes = async (
  rawQuery: string,
  filter: CategoryAutocompleteFilter = 'all'
): Promise<CategoryNode[]> => {
  const trimmedQuery = rawQuery.trim();
  if (trimmedQuery.length < 3) return [];

  const pattern = buildAccentInsensitiveWordsRegex(trimmedQuery);

  const [environmentResult, categoryResult] = await Promise.all([
    filter !== 'categories'
      ? supabase
          .from('environments')
          .select('id, name')
          .filter('name', 'imatch', pattern)
          .order('name')
          .limit(MAX_SUGGESTIONS)
      : Promise.resolve({ data: [] as IdNameRow[], error: null }),
    filter !== 'environments'
      ? supabase
          .from('categories')
          .select('id, name')
          .filter('name', 'imatch', pattern)
          .order('name')
          .limit(MAX_SUGGESTIONS)
      : Promise.resolve({ data: [] as IdNameRow[], error: null }),
  ]);

  if (environmentResult.error) throw environmentResult.error;
  if (categoryResult.error) throw categoryResult.error;

  const environments = (environmentResult.data || []) as IdNameRow[];
  const categories = (categoryResult.data || []) as IdNameRow[];

  let relations: EnvironmentCategoryRow[] = [];
  if (categories.length > 0) {
    const relationResult = await supabase
      .from('environment_categories')
      .select('environment_id, category_id')
      .in(
        'category_id',
        categories.map((category) => category.id)
      );
    if (relationResult.error) throw relationResult.error;
    relations = (relationResult.data || []) as EnvironmentCategoryRow[];
  }

  const parentIds = [...new Set(relations.map((relation) => relation.environment_id))].slice(
    0,
    MAX_SUGGESTIONS
  );
  const parentResult =
    parentIds.length > 0
      ? await supabase.from('environments').select('id, name').in('id', parentIds)
      : { data: [] as IdNameRow[], error: null };

  if (parentResult.error) throw parentResult.error;

  const parentNamesById = new Map(
    ((parentResult.data || []) as IdNameRow[]).map((parent) => [parent.id, parent.name])
  );
  const parentsByCategory = new Map<string, string[]>();
  for (const relation of relations) {
    const current = parentsByCategory.get(relation.category_id) || [];
    current.push(relation.environment_id);
    parentsByCategory.set(relation.category_id, current);
  }

  const nodes: CategoryNode[] = [
    ...environments.map((environment) => ({
      id: environment.id,
      name: environment.name,
      isEnvironment: true,
      parents: [],
    })),
    ...categories.map((category) => {
      const parents = parentsByCategory.get(category.id) || [];
      const parentNames = parents
        .map((parentId) => parentNamesById.get(parentId))
        .filter((name): name is string => Boolean(name));
      return {
        id: category.id,
        name: category.name,
        isEnvironment: false,
        parents,
        parentNames,
      };
    }),
  ];

  return nodes
    .filter((node) => matchesSearchText(node.name, trimmedQuery))
    .sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'))
    .slice(0, MAX_SUGGESTIONS);
};
