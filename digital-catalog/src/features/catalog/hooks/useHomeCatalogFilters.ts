'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

import { supabase } from '@/lib/supabase/client';
import { catalogCategoriesQuery } from '@/lib/catalog-menu-queries';
import { resolveSlugsFromCategoryIds } from '@/lib/slug-utils';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { storefrontFilterChangeFormSchema } from '../../../../../shared-utils/catalogFormSchemas';
import {
  buildCatalogFilterBadges,
  buildCatalogPageTitle,
  buildCatalogSearchParams,
  INITIAL_CATALOG_FILTERS,
  parseCatalogFiltersFromSearchParams,
  type CatalogCategoryMeta,
  type CatalogFilters,
  type CatalogOpportunityMeta,
} from '../utils/catalogFilterState';

/**
 * Manages home catalog filter state, URL synchronization, metadata queries and mobile drawer state.
 */
export function useHomeCatalogFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const queryClient = useQueryClient();

  const { data: catalogMeta } = useQuery({
    queryKey: ['catalog-meta'],
    queryFn: async () => {
      const [catRes, oppRes] = await Promise.all([
        queryClient.fetchQuery(catalogCategoriesQuery),
        supabase
          .from('opportunities')
          .select(
            'id, name, slug, badge_color, border_color, border_style, badge_animation, title_color'
          )
          .eq('active', true),
      ]);
      return {
        categories: (catRes || []) as CatalogCategoryMeta[],
        opportunities: (oppRes.data || []) as CatalogOpportunityMeta[],
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const categories = useMemo(() => catalogMeta?.categories || [], [catalogMeta?.categories]);
  const opportunities = useMemo(() => catalogMeta?.opportunities || [], [catalogMeta?.opportunities]);
  const [sidebarOpenState, setSidebarOpenState] = useState(false);
  const [optimisticFilters, setOptimisticFilters] = useState<{
    searchKey: string;
    filters: CatalogFilters;
  } | null>(null);
  const { validateAndRun: validateFilterChange } = useZodForm(storefrontFilterChangeFormSchema, {});

  const urlFilters = useMemo(
    () => parseCatalogFiltersFromSearchParams(searchParams, categories, opportunities),
    [searchParams, categories, opportunities]
  );

  const filters =
    optimisticFilters?.searchKey === searchKey ? optimisticFilters.filters : urlFilters;

  const hasActiveFilters =
    filters.envs.length > 0 ||
    filters.cats.length > 0 ||
    Boolean(filters.search) ||
    filters.type !== 'all';

  const isSidebarOpen = hasActiveFilters && sidebarOpenState;
  const showHeroAndAdvantages = !hasActiveFilters;

  useEffect(() => {
    document.body.style.overflow = isSidebarOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    if (showHeroAndAdvantages || window.location.hash !== '#produtos') return;
    document.getElementById('produtos')?.scrollIntoView({ block: 'start' });
  }, [showHeroAndAdvantages, searchParams]);

  const handleFilterChange = useCallback(
    (nextInput: Partial<CatalogFilters>) =>
      validateFilterChange(
        nextInput,
        (newFilters) => {
          const { normalizedPatch, queryString } = buildCatalogSearchParams(
            searchKey,
            newFilters,
            categories,
            opportunities
          );
          const targetUrl = queryString ? `/?${queryString}` : '/';

          setOptimisticFilters({
            searchKey,
            filters: {
              ...filters,
              ...(normalizedPatch.envs !== undefined && { envs: normalizedPatch.envs }),
              ...(normalizedPatch.cats !== undefined && { cats: normalizedPatch.cats }),
              ...(normalizedPatch.search !== undefined && { search: normalizedPatch.search }),
              ...(normalizedPatch.type !== undefined && { type: normalizedPatch.type }),
              sortBy: 'newest',
              ...(normalizedPatch.minPrice !== undefined && { minPrice: normalizedPatch.minPrice }),
              ...(normalizedPatch.maxPrice !== undefined && { maxPrice: normalizedPatch.maxPrice }),
            },
          });

          router.push(targetUrl, { scroll: false });
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      ),
    [searchKey, filters, router, categories, opportunities, validateFilterChange]
  );

  const clearFilters = useCallback(() => {
    setOptimisticFilters({
      searchKey,
      filters: {
        ...INITIAL_CATALOG_FILTERS,
        envs: filters.envs,
        cats: filters.cats,
      },
    });
    const params = new URLSearchParams();
    const mutableCategories = [...categories];
    if (filters.envs.length > 0) {
      params.set('ambientes', resolveSlugsFromCategoryIds(filters.envs, mutableCategories).join(','));
    }
    if (filters.cats.length > 0) {
      params.set('categorias', resolveSlugsFromCategoryIds(filters.cats, mutableCategories).join(','));
    }
    router.push(params.toString() ? `/?${params.toString()}` : '/', { scroll: false });
  }, [searchKey, router, filters.envs, filters.cats, categories]);

  const filterBadges = useMemo(
    () =>
      buildCatalogFilterBadges(filters, () => {
        void handleFilterChange({ minPrice: 0, maxPrice: 10000 });
      }),
    [filters, handleFilterChange]
  );

  const pageTitle = useMemo(
    () => buildCatalogPageTitle(filters, categories, opportunities),
    [filters, categories, opportunities]
  );

  const toggleSidebar = useCallback(() => {
    setSidebarOpenState((prev) => !(hasActiveFilters && prev));
  }, [hasActiveFilters]);

  const closeSidebar = useCallback(() => {
    setSidebarOpenState(false);
  }, []);

  return {
    categories,
    filters,
    filterBadges,
    pageTitle,
    hasActiveFilters,
    showHeroAndAdvantages,
    isSidebarOpen,
    toggleSidebar,
    closeSidebar,
    handleFilterChange,
    clearFilters,
  };
}
