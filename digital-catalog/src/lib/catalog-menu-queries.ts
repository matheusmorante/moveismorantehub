import { supabase } from './supabase/client';
import { withAbortTimeout } from '../../../shared-utils/core/withAbortTimeout';

export const catalogCategoriesQuery = {
  queryKey: ['catalog-categories'], staleTime: 10 * 60 * 1000, gcTime: 30 * 60 * 1000,
  queryFn: async () => {
    const { data, error } = await withAbortTimeout(supabase.from('categories').select('id, name, slug, type').order('name'), 'catalogo:categorias', 15_000);
    if (error) throw error;
    return data || [];
  },
};
export const catalogRelationshipsQuery = {
  queryKey: ['catalog-category-relationships'], staleTime: 10 * 60 * 1000, gcTime: 30 * 60 * 1000,
  queryFn: async () => {
    const { data, error } = await withAbortTimeout(supabase.from('category_relationships').select('parent_id, child_id'), 'catalogo:relacoes-categorias', 15_000);
    if (error) throw error;
    return data || [];
  },
};
export const catalogOpportunitiesQuery = {
  queryKey: ['catalog-opportunities'], staleTime: 10 * 60 * 1000, gcTime: 30 * 60 * 1000,
  queryFn: async () => {
    const { data, error } = await withAbortTimeout(
      supabase
        .from('opportunities')
        .select('id, name, slug, active, badge_color, border_color, border_style, badge_animation, title_color'),
      'catalogo:oportunidades',
      15_000
    );
    if (error) throw error;
    return data || [];
  },
};
