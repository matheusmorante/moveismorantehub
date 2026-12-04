import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'react-toastify';
import { requestConfirmation } from '@/components/shared/confirmationService';
import { z } from 'zod';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { catalogNameFormSchema } from '../../../../../../../shared-utils/catalogFormSchemas';
import { categoryAttributeSelectionsSchema } from '../../../../../../../shared-utils/categoryAttributeSelection';
import {
  isAlwaysAddedOptionalIdentityCharacteristicName,
  isCatalogNeverRequiredCharacteristicName,
} from '../../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isDiningSetCategoryName } from '../../../../../../../shared-utils/productCategoryResolution';
import { isDedicatedChairCountCharacteristic } from '../../../../../../../shared-utils/productTechnicalFieldRules';
import {
  characteristicCategoryApplicationsSchema,
  type CharacteristicCategoryApplication,
} from '../../../../../../../shared-utils/categoryCharacteristicApplication';
import {
  fetchCategoryEnvironmentData,
  fetchCategoryProductCounts,
  createEnvironment,
  updateEnvironment,
  deleteEnvironment,
  createCategory,
  updateCategory,
  deleteCategory,
  unlinkCategoryFromEnvironment,
  fetchCategoryAttributes,
  fetchActiveCharacteristics,
  fetchCharacteristicCategoryApplications,
  type CategoryAttributeSelection,
  type ActiveCharacteristic,
} from '@/pages/utils/categoryService';
import {
  EnvironmentNode,
  CategoryNode,
  ModalType,
  EditingNode,
  ActiveViewType,
  CategoryFilterType,
} from '../types/categoryEnvironment.types';

const areIdsEqual = (left: readonly string[], right: readonly string[]) => {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((id, index) => id === sortedRight[index]);
};

export function useCategoriesAndEnvironments() {
  const [environments, setEnvironments] = useState<EnvironmentNode[]>([]);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Visualização e Filtros
  const [activeView, setActiveView] = useState<ActiveViewType>('ambiente');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterType>('todas');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Estados do Formulário / Modal
  const [showModal, setShowModal] = useState<ModalType | null>(null);
  const [editingNode, setEditingNode] = useState<EditingNode | null>(null);
  const [nameInput, setNameInput] = useState<string>('');
  const [selectedLinks, setSelectedLinks] = useState<string[]>([]);
  const [initialSelectedLinks, setInitialSelectedLinks] = useState<string[]>([]);
  const [selectedAttributes, setSelectedAttributes] = useState<CategoryAttributeSelection[]>([]);
  const [initialAttributeIds, setInitialAttributeIds] = useState<string[]>([]);
  const [isLoadingAttributes, setIsLoadingAttributes] = useState<boolean>(false);
  const [attributeLoadFailed, setAttributeLoadFailed] = useState<boolean>(false);
  const [activeCharacteristics, setActiveCharacteristics] = useState<ActiveCharacteristic[]>([]);
  const [selectedCharacteristicApplications, setSelectedCharacteristicApplications] = useState<CharacteristicCategoryApplication[]>([]);
  const [isLoadingCharacteristicApplications, setIsLoadingCharacteristicApplications] = useState<boolean>(false);
  const [characteristicApplicationsLoadFailed, setCharacteristicApplicationsLoadFailed] = useState<boolean>(false);
  const categorySchema = catalogNameFormSchema.extend({
    name: catalogNameFormSchema.shape.name.transform((value) => value.trim().toUpperCase()),
    linkedIds: z.array(z.string().min(1)),
    attributes: categoryAttributeSelectionsSchema,
    characteristicApplications: characteristicCategoryApplicationsSchema,
  }).superRefine((values, context) => {
    if (showModal !== 'categoria') return;
    const submittedIds = new Set(values.characteristicApplications.map((item) => item.attributeId));
    if (
      submittedIds.size !== activeCharacteristics.length ||
      activeCharacteristics.some((attribute) => !submittedIds.has(attribute.id))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['characteristicApplications'],
        message: 'Defina a aplicação de todas as características da categoria.',
      });
    }
  });
  const { validateAndRun: validateCategory } = useZodForm(categorySchema, {
    name: nameInput,
    linkedIds: selectedLinks,
    attributes: selectedAttributes.map((attribute) => ({ ...attribute })),
    characteristicApplications: selectedCharacteristicApplications.map((application) => ({ ...application })),
  });

  const loadCharacteristicApplications = useCallback(async (categoryId?: string, categoryName = '') => {
    setIsLoadingCharacteristicApplications(true);
    setCharacteristicApplicationsLoadFailed(false);
    setActiveCharacteristics([]);
    setSelectedCharacteristicApplications([]);
    try {
      const [characteristics, savedApplications] = await Promise.all([
        fetchActiveCharacteristics(),
        categoryId ? fetchCharacteristicCategoryApplications(categoryId) : Promise.resolve([]),
      ]);
      const applicationsByAttributeId = new Map(
        savedApplications.map((application) => [application.attributeId, application])
      );
      setActiveCharacteristics(characteristics);
      setSelectedCharacteristicApplications(characteristics.map((attribute) => ({
        attributeId: attribute.id,
        name: attribute.name,
        application: isAlwaysAddedOptionalIdentityCharacteristicName(attribute.name)
          ? 'optional'
          : isDedicatedChairCountCharacteristic(attribute.name)
          ? isDiningSetCategoryName(categoryName)
            ? applicationsByAttributeId.get(attribute.id)?.application === 'unavailable'
              ? 'optional'
              : applicationsByAttributeId.get(attribute.id)?.application ?? 'optional'
            : 'unavailable'
          : isCatalogNeverRequiredCharacteristicName(attribute.name)
            ? 'optional'
            : applicationsByAttributeId.get(attribute.id)?.application ?? 'optional',
        showByDefault: isAlwaysAddedOptionalIdentityCharacteristicName(attribute.name) ||
          applicationsByAttributeId.get(attribute.id)?.showByDefault === true,
      })));
    } catch (error) {
      console.error('[useCategoriesAndEnvironments] Erro ao carregar aplicações das características:', error);
      setCharacteristicApplicationsLoadFailed(true);
      toast.error('Não foi possível carregar as aplicações das características desta categoria.');
    } finally {
      setIsLoadingCharacteristicApplications(false);
    }
  }, []);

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

  const closeForm = useCallback(() => {
    setShowModal(null);
    setEditingNode(null);
    setNameInput('');
    setSelectedLinks([]);
    setInitialSelectedLinks([]);
    setSelectedAttributes([]);
    setInitialAttributeIds([]);
    setIsLoadingAttributes(false);
    setAttributeLoadFailed(false);
    setActiveCharacteristics([]);
    setSelectedCharacteristicApplications([]);
    setIsLoadingCharacteristicApplications(false);
    setCharacteristicApplicationsLoadFailed(false);
  }, []);

  const handleSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      return validateCategory({
        name: nameInput,
        linkedIds: selectedLinks,
        attributes: selectedAttributes.map((attribute) => ({ ...attribute })),
        characteristicApplications: selectedCharacteristicApplications.map((application) => ({ ...application })),
      }, async (values) => {
      const name = values.name;
      const isDiningSetCategory = isDiningSetCategoryName(name);
      const characteristicApplications = values.characteristicApplications.map((application) => ({
        ...application,
        application: isDedicatedChairCountCharacteristic(application.name)
          ? isDiningSetCategory
            ? application.application === 'unavailable' ? 'optional' as const : application.application
            : 'unavailable' as const
          : isCatalogNeverRequiredCharacteristicName(application.name)
            ? 'optional' as const
            : application.application,
        showByDefault: isAlwaysAddedOptionalIdentityCharacteristicName(application.name) ||
          application.showByDefault === true,
      }));
      if (!name) {
        toast.error('O nome não pode estar vazio.');
        return;
      }

      const isEnv = showModal === 'ambiente';
      if (!isEnv && (
        isLoadingAttributes ||
        attributeLoadFailed ||
        isLoadingCharacteristicApplications ||
        characteristicApplicationsLoadFailed
      )) {
        toast.error('Aguarde o carregamento das características antes de salvar.');
        return;
      }

      const duplicate = isEnv
        ? environments.find((e) => e.name.trim().toUpperCase() === name && e.id !== editingNode?.id)
        : categories.find((c) => c.name.trim().toUpperCase() === name && c.id !== editingNode?.id);

      if (duplicate) {
        toast.error(`Já existe um ${isEnv ? 'Ambiente' : 'Categoria'} com o nome "${name}".`);
        return;
      }

      setIsSubmitting(true);
      try {
        if (editingNode?.id) {
          const linksUnchanged = areIdsEqual(values.linkedIds, initialSelectedLinks);
          const environmentIds = linksUnchanged ? undefined : values.linkedIds;
          if (isEnv) {
            await updateEnvironment(editingNode.id, name, environmentIds);
          } else {
            await updateCategory(
              editingNode.id,
              name,
              environmentIds,
              values.attributes,
              undefined,
              characteristicApplications
            );
          }
          toast.success(isEnv ? 'Ambiente atualizado!' : 'Categoria atualizada!');
        } else {
          if (isEnv) {
            await createEnvironment(name, values.linkedIds);
          } else {
            await createCategory(name, values.linkedIds, values.attributes, {
              meta_title: `${name} | Móveis Morante`,
            }, characteristicApplications);
          }
          toast.success(isEnv ? 'Ambiente criado!' : 'Categoria criada!');
        }
        closeForm();
        await loadData(true);
      } catch (err) {
        console.error('[useCategoriesAndEnvironments] Erro ao salvar:', err);
        toast.error('Erro ao salvar.');
      } finally {
        setIsSubmitting(false);
      }
      }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));
    },
    [
      nameInput,
      showModal,
      environments,
      categories,
      editingNode,
      selectedLinks,
      initialSelectedLinks,
      selectedAttributes,
      selectedCharacteristicApplications,
      isLoadingAttributes,
      attributeLoadFailed,
      isLoadingCharacteristicApplications,
      characteristicApplicationsLoadFailed,
      closeForm,
      loadData,
      validateCategory,
    ]
  );

  const handleDelete = useCallback(
    async (id: string, isEnv: boolean) => {
      const itemLabel = isEnv ? 'este ambiente' : 'esta categoria';
      if (!await requestConfirmation({
        title: 'Excluir permanentemente?',
        message: `Deseja EXCLUIR permanentemente ${itemLabel} do sistema?`,
        confirmLabel: 'Excluir permanentemente',
        type: 'danger',
      })) {
        return;
      }

      try {
        if (isEnv) {
          await deleteEnvironment(id);
        } else {
          await deleteCategory(id);
        }
        toast.success(isEnv ? 'Ambiente excluído com sucesso!' : 'Categoria excluída com sucesso!');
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

  const openEditEnvironment = useCallback((env: EnvironmentNode) => {
    setEditingNode({ id: env.id, type: 'ambiente' });
    setNameInput(env.name);
    setSelectedLinks(env.categories || []);
    setInitialSelectedLinks(env.categories || []);
    setShowModal('ambiente');
  }, []);

  const openEditCategory = useCallback(async (cat: CategoryNode) => {
    setEditingNode({ id: cat.id, type: 'categoria' });
    setNameInput(cat.name);
    setSelectedLinks(cat.parents || []);
    setInitialSelectedLinks(cat.parents || []);
    setSelectedAttributes([]); // reseta enquanto carrega
    setInitialAttributeIds([]);
    setAttributeLoadFailed(false);
    setIsLoadingAttributes(true);
    setShowModal('categoria');
    void loadCharacteristicApplications(cat.id, cat.name);

    try {
      const attrs = await fetchCategoryAttributes(cat.id);
      setSelectedAttributes(attrs);
      setInitialAttributeIds(attrs.map((attr) => attr.id));
    } catch (err) {
      console.error('Erro ao buscar características:', err);
      setAttributeLoadFailed(true);
      toast.error('Não foi possível carregar as características obrigatórias desta categoria.');
    } finally {
      setIsLoadingAttributes(false);
    }
  }, [loadCharacteristicApplications]);

  const openNewEnvironment = useCallback(() => {
    setEditingNode(null);
    setNameInput('');
    setSelectedLinks([]);
    setInitialSelectedLinks([]);
    setSelectedAttributes([]);
    setSelectedCharacteristicApplications([]);
    setShowModal('ambiente');
  }, []);

  const openNewCategory = useCallback((preSelectedEnvId?: string) => {
    setEditingNode(null);
    setNameInput('');
    setSelectedLinks(preSelectedEnvId ? [preSelectedEnvId] : []);
    setInitialSelectedLinks(preSelectedEnvId ? [preSelectedEnvId] : []);
    setSelectedAttributes([]);
    setInitialAttributeIds([]);
    setAttributeLoadFailed(false);
    setIsLoadingAttributes(false);
    setShowModal('categoria');
    void loadCharacteristicApplications();
  }, [loadCharacteristicApplications]);

  const toggleLink = useCallback((id: string) => {
    setSelectedLinks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  // Atalho para mudar a aba para Categorias e filtrar por Órfãs
  const handleViewOrphans = useCallback(() => {
    setActiveView('categoria');
    setCategoryFilter('sem_ambiente');
  }, []);

  // Métricas calculadas
  const totalEnvironments = environments.length;
  const totalCategories = categories.length;
  const totalOrphans = useMemo(() => {
    return categories.filter((c) => !c.parents || c.parents.length === 0).length;
  }, [categories]);
  const totalWithEnvironment = totalCategories - totalOrphans;
  const hasAddedRequiredAttributes = selectedAttributes.some(
    (attr) => !initialAttributeIds.includes(attr.id)
  );

  return {
    environments,
    categories,
    loading,
    refreshing,
    isSubmitting,
    showModal,
    editingNode,
    nameInput,
    setNameInput,
    selectedLinks,
    selectedAttributes,
    setSelectedAttributes,
    selectedCharacteristicApplications,
    setSelectedCharacteristicApplications,
    isLoadingCharacteristicApplications,
    characteristicApplicationsLoadFailed,
    isLoadingAttributes,
    attributeLoadFailed,
    hasAddedRequiredAttributes,
    closeForm,
    handleSave,
    handleDelete,
    handleUnlink,
    openEditEnvironment,
    openEditCategory,
    openNewEnvironment,
    openNewCategory,
    toggleLink,
    // Visualização, Filtros e Métricas
    activeView,
    setActiveView,
    categoryFilter,
    setCategoryFilter,
    searchTerm,
    setSearchTerm,
    handleViewOrphans,
    totalEnvironments,
    totalCategories,
    totalOrphans,
    totalWithEnvironment,
  };
}
