import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { requestConfirmation } from '@/components/shared/confirmationService';
import {
  deleteCategory,
  deleteEnvironment,
  fetchCategoryEnvironmentData,
  fetchCategoryProductCounts,
  unlinkCategoryFromEnvironment,
} from '@/pages/utils/categoryService';
import type { CategoryNode, EnvironmentNode } from '../types/categoryEnvironment.types';

export function useCategoriesCatalogData() {
  const [environments, setEnvironments] = useState<EnvironmentNode[]>([]);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadData = useCallback(async (silent: boolean = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [catalog, prodCounts] = await Promise.all([
        fetchCategoryEnvironmentData('summary'),
        fetchCategoryProductCounts(),
      ]);
      const { environments: envs, categories: cats } = catalog;

      const categoriesWithCounts: CategoryNode[] = (cats || []).map((c) => ({
        ...c,
        productCount: prodCounts[c.id] || 0,
      }));

      const environmentsWithCounts: EnvironmentNode[] = (envs || []).map((e) => ({
        ...e,
        categoryCount: e.categories?.length || 0,
      }));

      setEnvironments(environmentsWithCounts);
      setCategories(categoriesWithCounts);
    } catch (err) {
      console.error('[useCategoriesAndEnvironments] Erro ao carregar dados:', err);
      toast.error('Erro ao carregar dados.');
    } finally {
      if (!silent) setLoading(false);
      else setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = useCallback(
    async (id: string, isEnv: boolean) => {
      const itemLabel = isEnv ? 'este ambiente' : 'esta categoria';
      if (
        !(await requestConfirmation({
          title: 'Excluir permanentemente?',
          message: `Deseja EXCLUIR permanentemente ${itemLabel} do sistema?`,
          confirmLabel: 'Excluir permanentemente',
          type: 'danger',
        }))
      ) {
        return;
      }

      try {
        if (isEnv) {
          await deleteEnvironment(id);
        } else {
          await deleteCategory(id);
        }
        toast.success(
          isEnv ? 'Ambiente excluído com sucesso!' : 'Categoria excluída com sucesso!'
        );
        await loadData(true);
      } catch (err) {
        console.error('[useCategoriesAndEnvironments] Erro ao excluir:', err);
        toast.error(err instanceof Error ? err.message : 'Erro ao excluir.');
      }
    },
    [loadData]
  );

  const handleUnlink = useCallback(
    async (envId: string, catId: string) => {
      try {
        await unlinkCategoryFromEnvironment(envId, catId);
        toast.success('Categoria desvinculada do ambiente com sucesso!');
        await loadData(true);
      } catch (err) {
        console.error('[useCategoriesAndEnvironments] Erro ao desvincular:', err);
        toast.error('Erro ao desvincular categoria do ambiente.');
      }
    },
    [loadData]
  );

  const totalEnvironments = environments.length;
  const totalCategories = categories.length;
  const totalOrphans = useMemo(() => {
    return categories.filter((c) => !c.parents || c.parents.length === 0).length;
  }, [categories]);
  const totalWithEnvironment = totalCategories - totalOrphans;

  return {
    environments,
    categories,
    loading,
    refreshing,
    loadData,
    handleDelete,
    handleUnlink,
    totalEnvironments,
    totalCategories,
    totalOrphans,
    totalWithEnvironment,
  };
}
